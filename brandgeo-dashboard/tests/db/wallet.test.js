/**
 * wallet.test.js - the wallet's money functions on a real Postgres: locks,
 * transactions, row level security and grants, which no in-memory fake models.
 *
 * Not part of the normal suite (it lives in tests/db/). Needs Docker and the
 * Supabase Postgres image, and only ever talks to this local container:
 *
 *   docker run -d --rm --name wallet-test-pg -e POSTGRES_PASSWORD=local_test_only \
 *     public.ecr.aws/supabase/postgres:17.12.0.006
 *   node tests/db/wallet.test.js
 *   docker stop wallet-test-pg
 *
 * Each run builds its own database and drops it at the end.
 */
const assert = require('assert')
const fs = require('fs')
const path = require('path')
const { spawn } = require('child_process')
const { randomUUID } = require('crypto')

const CONTAINER = 'wallet-test-pg'
const DB = `wallet_${Date.now()}`
const ROOT = path.join(__dirname, '..', '..', '..')

/** One psql session. Resolves { out, err, code }; several at once are several connections. */
function psql(sql, { db = DB, user = 'postgres' } = {}) {
  return new Promise((resolve) => {
    const p = spawn('docker', ['exec', '-i', '-e', 'PGPASSWORD=local_test_only', CONTAINER, 'psql', '-h', '127.0.0.1', '-U', user, '-d', db, '-AtqX', '-v', 'ON_ERROR_STOP=1'])
    let out = '', err = ''
    p.stdout.on('data', (d) => { out += d }); p.stderr.on('data', (d) => { err += d })
    p.on('close', (code) => resolve({ out: out.trim(), err: err.trim(), code }))
    p.stdin.end(sql)
  })
}
async function q(sql, opts) {
  const r = await psql(sql, opts)
  if (r.code !== 0) throw new Error(r.err)
  return r.out
}
const json = async (sql) => JSON.parse(await q(sql))
const lit = (v) => (v === null ? 'null' : `'${String(v).replace(/'/g, "''")}'`)

// Every check builds its own accounts, so they run four at a time.
const pending = []
let passed = 0
const check = (name, fn) => { pending.push({ name, fn }) }
async function runChecks() {
  const queue = pending.splice(0)
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let c; (c = queue.shift());) {
      try { await c.fn() } catch (e) { e.message = `${c.name}: ${e.message}`; queue.length = 0; throw e }
      passed++; console.log(`ok ${passed} - ${c.name}`)
    }
  }))
}

const ADMIN = randomUUID()
/** A direct account with one brand, one login and prompts; returns ids. */
async function account({ plan = 'free', prompts = 5, cents = 0, open = true } = {}) {
  const user = randomUUID()
  const id = Number(await q(`insert into clients (name, plan) values ('brand', ${lit(plan)}) returning id`))
  const acc = Number(await q(`select account_id from clients where id = ${id}`))
  await q(`insert into auth.users (id, email) values ('${user}', '${user}@example.com');
    insert into user_profiles (id, client_id, role) values ('${user}', ${id}, 'viewer');
    insert into prompts (client_id, text, position) select ${id}, 'question number ' || g, g from generate_series(1, ${prompts}) g;`)
  if (open) await q(`select wallet_open(${acc}, '${ADMIN}')`)
  if (cents) await q(`select wallet_adjust(${acc}, ${cents}, 'test credit', '${ADMIN}', '${randomUUID()}')`)
  const promptIds = (await q(`select id from prompts where client_id = ${id} order by position`)).split('\n').map(Number)
  return { id, acc, user, promptIds }
}
async function jobsOf(a, engines, n = a.promptIds.length) {
  return json(`select jsonb_agg(jsonb_build_object('prompt_id', id, 'prompt_text', text, 'engines', ${lit(JSON.stringify(engines))}::jsonb, 'client_config', '{}'::jsonb) order by position)
    from prompts where client_id = ${a.id} and position <= ${n}`)
}
const runSql = (a, jobs, cents, key = randomUUID()) =>
  `select wallet_enqueue_run(${a.id}, 'manual', '${a.user}', '${key}', ${cents}, ${lit(JSON.stringify(jobs))}::jsonb)`
const balance = async (acc) => Number(await q(`select balance_cents from wallets where account_id = ${acc}`))
const answer = (run, prompt, llm, { status = 'ok', text = 'fine', cost = 0.05 } = {}) =>
  `insert into ai_results (run_id, prompt_id, llm, status, response_text, cost_eur) values (${run}, ${prompt}, '${llm}', '${status}', ${lit(text)}, ${cost});`
const finish = (run, status = 'done') => `update collection_jobs set status = '${status}', finished_at = now() where run_id = ${run};`
const settleAll = (run) => `select coalesce(sum(wallet_settle_job(id)), 0) from collection_jobs where run_id = ${run}`
const asUser = (user, sql) => `set role authenticated; select set_config('request.jwt.claims', '{"sub":"${user}","role":"authenticated"}', false); ${sql}`

async function main() {
  await q(`create database ${DB} template template0`, { db: 'postgres', user: 'supabase_admin' })
  // A new database has no auth schema and none of the project's default grants.
  await q(`create schema auth; grant usage on schema auth to anon, authenticated, service_role, postgres;
    grant all on schema public to postgres; grant usage on schema public to anon, authenticated, service_role;
    create table auth.users (id uuid primary key, email text, banned_until timestamptz); grant all on auth.users to postgres;
    create function auth.uid() returns uuid language sql stable as $$ select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid $$;
    alter default privileges for role postgres in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges for role postgres in schema public grant execute on functions to anon, authenticated, service_role;
    alter default privileges for role postgres in schema public grant all on sequences to anon, authenticated, service_role;`, { user: 'supabase_admin' })
  await q(fs.readFileSync(path.join(__dirname, 'base.sql'), 'utf8'))
  await q(fs.readFileSync(path.join(ROOT, 'db', 'supabase-agency-accounts-2026-11-16.sql'), 'utf8'))
  await q(fs.readFileSync(path.join(ROOT, 'db', 'supabase-wallet-2026-12-18.sql'), 'utf8'))
  await q(`insert into auth.users (id, email) values ('${ADMIN}', 'admin@example.com')`)

  check('opening a wallet moves a free brand and leaves every other plan alone', async () => {
    const free = await account()
    assert.strictEqual(await q(`select plan || ' ' || refresh_cadence from clients where id = ${free.id}`), 'wallet_trial manual')
    const paid = await account({ plan: 'growth' })
    assert.strictEqual(await q(`select plan from clients where id = ${paid.id}`), 'growth')
    const r = await json(runSql(paid, await jobsOf(paid, ['gemini']), 145))
    assert.deepStrictEqual(r, { ok: false, reason: 'not_wallet_plan' })
    assert.strictEqual(await q(`select from_plan || '>' || to_plan from client_events where client_id = ${free.id}`), 'free>wallet_trial')
  })

  check('a run takes the shown price, writes its jobs and one ledger line', async () => {
    const a = await account({ cents: 1000 })
    const r = await json(runSql(a, await jobsOf(a, ['chatgpt', 'gemini']), 290))
    assert.deepStrictEqual([r.ok, r.checks, r.cents, r.balance_cents, r.total_jobs], [true, 10, 290, 710, 5])
    assert.strictEqual(await q(`select count(*) || ' ' || sum(charged_cents) from collection_jobs where run_id = ${r.run_id}`), '5 290')
    assert.strictEqual(await q(`select string_agg(kind || ':' || amount_cents || ':' || balance_after, ' ' order by id) from wallet_transactions where account_id = ${a.acc}`), 'adjustment:1000:1000 checks:-290:710')
  })

  check('a refusal writes nothing: wrong price, too little money, changed question, long question, no wallet, frozen', async () => {
    const a = await account({ cents: 100 })
    const jobs = await jobsOf(a, ['gemini'])
    assert.deepStrictEqual(await json(runSql(a, jobs, 140)), { ok: false, reason: 'price_changed', checks: 5, cents: 145, balance_cents: 100 })
    assert.strictEqual((await json(runSql(a, jobs, 145))).reason, 'insufficient_balance')
    assert.strictEqual((await json(runSql(a, [{ ...jobs[0], prompt_text: 'other text' }], 29))).reason, 'prompts_changed')
    const b = await account({ cents: 100 })
    assert.strictEqual((await json(runSql(a, await jobsOf(b, ['gemini'], 1), 29))).reason, 'prompts_changed', 'another brand\'s question')
    await q(`update prompts set text = repeat('x ', 300) where id = ${a.promptIds[0]}`)
    assert.strictEqual((await json(runSql(a, await jobsOf(a, ['gemini'], 1), 29))).reason, 'prompt_too_long')
    await q(`update wallets set frozen_at = now() where account_id = ${b.acc}`)
    assert.strictEqual((await json(runSql(b, await jobsOf(b, ['gemini'], 1), 29))).reason, 'wallet_frozen')
    const c = await account({ open: false })
    await q(`update clients set plan = 'wallet_trial' where id = ${c.id}`)
    assert.strictEqual((await json(runSql(c, await jobsOf(c, ['gemini'], 1), 29))).reason, 'wallet_missing')
    assert.ok((await psql(runSql(b, [{ ...(await jobsOf(b, ['gemini'], 1))[0], engines: ['gemini', 'gemini'] }], 58))).code === 0, 'frozen answers first')
    assert.strictEqual(await q(`select count(*) from collection_runs where client_id in (${a.id}, ${b.id}, ${c.id})`), '0')
    assert.strictEqual(await balance(a.acc), 100)
  })

  check('ten runs at the same moment with money for three: three run', async () => {
    const a = await account({ cents: 3 * 145 + 20 })
    const jobs = await jobsOf(a, ['gemini'])
    const rs = await Promise.all(Array.from({ length: 10 }, () => json(runSql(a, jobs, 145))))
    assert.strictEqual(rs.filter((r) => r.ok).length, 3)
    assert.ok(rs.filter((r) => !r.ok).every((r) => r.reason === 'insufficient_balance'))
    assert.strictEqual(await balance(a.acc), 20)
  })

  check('the same request sent six times at once is one run and one charge', async () => {
    const a = await account({ cents: 5000 })
    const jobs = await jobsOf(a, ['gemini'])
    const key = randomUUID()
    const rs = await Promise.all(Array.from({ length: 6 }, () => json(runSql(a, jobs, 145, key))))
    assert.strictEqual(new Set(rs.map((r) => r.run_id)).size, 1)
    assert.strictEqual(rs.filter((r) => r.replayed).length, 5)
    assert.strictEqual(await balance(a.acc), 4855)
    const b = await account({ cents: 5000 })
    assert.strictEqual((await json(runSql(b, await jobsOf(b, ['gemini']), 145, key))).reason, 'request_key_mismatch')
  })

  check('unanswered checks come back once, whoever settles and however often', async () => {
    const a = await account({ cents: 1000, prompts: 2 })
    const r = await json(runSql(a, await jobsOf(a, ['gemini', 'ai_overview', 'grok']), 174))
    const [p1, p2] = a.promptIds
    assert.strictEqual(await q(settleAll(r.run_id)), '0', 'a job still open is not settled')
    await q(answer(r.run_id, p1, 'gemini') + answer(r.run_id, p1, 'ai_overview', { text: '[no_ai_overview] No AI Overview block' })
      + answer(r.run_id, p1, 'grok', { status: 'error', text: 'timeout' }) + answer(r.run_id, p2, 'gemini') + answer(r.run_id, p2, 'grok'))
    await q(finish(r.run_id))
    await Promise.all([...Array(5).fill(settleAll(r.run_id)), 'select wallet_sweep()', 'select wallet_sweep()'].map((s) => q(s)))
    assert.strictEqual(await balance(a.acc), 1000 - 174 + 3 * 29)
    assert.strictEqual(await q(`select count(*) || ' ' || sum(checks) from wallet_transactions where account_id = ${a.acc} and kind = 'unanswered'`), '2 3')
  })

  check('a worker that dies: the failed job is given back in full by the sweep', async () => {
    const a = await account({ cents: 145 })
    const r = await json(runSql(a, await jobsOf(a, ['gemini']), 145))
    await q(finish(r.run_id, 'failed'))
    const s = await json('select wallet_sweep()')
    assert.strictEqual(s.balances_wrong, 0)
    assert.strictEqual(await balance(a.acc), 145)
  })

  check('settling and charging the same wallet at once does not deadlock', async () => {
    const a = await account({ cents: 100000, prompts: 10 })
    const jobs = await jobsOf(a, ['gemini'])
    const runs = []
    for (let i = 0; i < 3; i++) runs.push((await json(runSql(a, jobs, 290))).run_id)
    for (const r of runs) await q(finish(r, 'failed'))
    const jobIds = (await q(`select id from collection_jobs where run_id in (${runs.join(',')})`)).split('\n')
    const rs = await Promise.all([...jobIds.slice(0, 12).map((id) => psql(`select wallet_settle_job(${id})`)), ...Array.from({ length: 6 }, () => psql(runSql(a, jobs, 290)))])
    assert.deepStrictEqual(rs.filter((r) => r.code !== 0).map((r) => r.err), [])
    await q('select wallet_sweep()')
    assert.strictEqual(await q(`select balance_cents = (select sum(amount_cents) from wallet_transactions t where t.account_id = w.account_id) from wallets w where account_id = ${a.acc}`), 't')
  })

  check('forced failures stop at the cost ceiling; normal use does not', async () => {
    const a = await account({ cents: 2000, prompts: 5 })
    const jobs = await jobsOf(a, ['grok'])
    let runs = 0
    for (; runs < 40; runs++) {
      const r = await json(runSql(a, jobs, 145))
      if (!r.ok) { assert.strictEqual(r.reason, 'cost_ceiling'); break }
      await q(a.promptIds.map((p) => answer(r.run_id, p, 'grok', { status: 'error', text: 'timeout', cost: 0.17 })).join('') + finish(r.run_id) + settleAll(r.run_id))
    }
    assert.strictEqual(runs, 4, '4 runs of 5 at EUR 0.17 is EUR 3.40')
    assert.strictEqual(await balance(a.acc), 2000)
    const b = await account({ cents: 20000, prompts: 5 })
    const dear = await jobsOf(b, ['grok'])
    for (let i = 0; i < 12; i++) {
      const r = await json(runSql(b, dear, 145))
      assert.strictEqual(r.ok, true, `run ${i + 1}`)
      await q(b.promptIds.map((p) => answer(r.run_id, p, 'grok', { cost: 0.17 })).join('') + finish(r.run_id) + settleAll(r.run_id))
    }
  })

  check('a brand with money joins an agency: the money arrives, and a late give-back follows it', async () => {
    const agency = await account({ cents: 50 })
    await q(`select convert_to_agency(${agency.acc}, array['${agency.user}']::uuid[], '${ADMIN}')`)
    const b = await account({ cents: 1000 })
    const r = await json(runSql(b, await jobsOf(b, ['gemini']), 145))
    await q(`select wallet_post(${b.acc}, 'topup', 1500, 'topup:test-${b.acc}')`)
    await q(`select account_attach_brand(${agency.acc}, ${b.id}, array['${b.user}']::uuid[], '${ADMIN}')`)
    assert.strictEqual(await balance(b.acc), 0)
    assert.strictEqual(await balance(agency.acc), 50 + 1000 - 145 + 1500)
    assert.strictEqual(await q(`select string_agg(plan, ',' order by id) from clients where account_id = ${agency.acc}`), 'wallet,wallet', 'paid money opens the features for the whole account')
    await q(finish(r.run_id, 'failed') + settleAll(r.run_id))
    assert.strictEqual(await balance(agency.acc), 50 + 1000 + 1500)
    await q(`select account_detach_brand(${agency.acc}, ${b.id}, '${ADMIN}')`)
    assert.strictEqual(await q(`select c.plan || ' ' || w.balance_cents from clients c join wallets w using (account_id) where c.id = ${b.id}`), 'wallet_trial 0', 'the money stays with the agency')
    assert.strictEqual(await balance(agency.acc), 2550)
  })

  check('attach still works and still cleans up for a brand with no wallet', async () => {
    const agency = await account({ plan: 'growth', open: false })
    await q(`select convert_to_agency(${agency.acc}, array['${agency.user}']::uuid[], '${ADMIN}')`)
    const b = await account({ plan: 'growth', open: false })
    await q(`select account_attach_brand(${agency.acc}, ${b.id}, array['${b.user}']::uuid[], '${ADMIN}')`)
    assert.strictEqual(await q(`select count(*) from accounts where id = ${b.acc}`), '0')
    assert.strictEqual(await q(`select count(*) from wallets where account_id = ${agency.acc}`), '0')
  })

  check('deleting a brand keeps an account that has a wallet, and removes one that has none', async () => {
    const a = await account({ cents: 10 }); const b = await account({ open: false })
    for (const x of [a, b]) await q(`delete from user_profiles where client_id = ${x.id}; delete from clients where id = ${x.id}`)
    assert.strictEqual(await q(`select string_agg(id::text, ',') from accounts where id in (${a.acc}, ${b.acc})`), String(a.acc))
  })

  check('paid money opens the features, a full refund closes them, a correction never opens them', async () => {
    const a = await account({ cents: 5000 })
    const plan = () => q(`select wallet_plan_for(${a.acc})`)
    assert.strictEqual(await plan(), 'wallet_trial')
    await q(`select wallet_post(${a.acc}, 'topup', 1500, 'topup:x-${a.acc}')`)
    assert.strictEqual(await plan(), 'wallet')
    assert.strictEqual(await q(`select wallet_post(${a.acc}, 'topup', 1500, 'topup:x-${a.acc}') is null`), 't', 'the same payment twice counts once')
    await q(`select wallet_post(${a.acc}, 'topup_refund', -1500, 'refund:x-${a.acc}')`)
    assert.strictEqual(await plan(), 'wallet_trial')
  })

  check('the ledger cannot be edited, not even by the server', async () => {
    for (const sql of ['update wallet_transactions set amount_cents = 1', 'delete from wallet_transactions', 'truncate wallet_transactions']) {
      assert.match((await psql(`set role service_role; ${sql}`)).err, /wallet_ledger_append_only|permission denied/, sql)
      assert.match((await psql(sql)).err, /wallet_ledger_append_only/, sql)
    }
  })

  check('browser roles can call no wallet function and write no wallet table', async () => {
    assert.strictEqual(await q(`select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'wallet\\_%'
      and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))`), '0')
    assert.ok(Number(await q(`select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'wallet\\_%' and has_function_privilege('service_role', p.oid, 'execute')`)) === 10)
    assert.strictEqual(await q(`select has_function_privilege('authenticated', 'public.account_attach_brand(integer,integer,uuid[],uuid)', 'execute')`), 'f', 'the patched functions keep their own limits')
    const a = await account({ cents: 500 })
    for (const role of ['anon', 'authenticated']) {
      for (const sql of [`select wallet_adjust(${a.acc}, 100, 'free money', '${a.user}', '${randomUUID()}')`, `select wallet_post(${a.acc}, 'topup', 100, 'k')`,
        `update wallets set balance_cents = 99999`, `insert into wallets (account_id) values (1)`, `truncate wallets cascade`]) {
        assert.match((await psql(`set role ${role}; ${sql}`)).err, /permission denied/, `${role}: ${sql}`)
      }
    }
    assert.match((await psql('set role anon; select * from wallets')).err, /permission denied/)
  })

  check('a member sees only their own wallet; an agency guest sees none', async () => {
    const a = await account({ cents: 500 }); const b = await account({ cents: 700 })
    const seen = async (u) => (await q(asUser(u, 'select string_agg(balance_cents::text, \',\') from wallets; select count(*) from wallet_transactions;'))).split('\n').slice(1)
    assert.deepStrictEqual(await seen(a.user), ['500', '1'])
    const guest = randomUUID()
    await q(`insert into auth.users (id, email) values ('${guest}', '${guest}@example.com')`)
    const c = await account({ cents: 0 })
    await q(`select convert_to_agency(${b.acc}, array['${b.user}']::uuid[], '${ADMIN}'); delete from user_profiles where id = '${c.user}'; delete from user_clients where user_id = '${c.user}'; delete from account_members where user_id = '${c.user}';
      select account_attach_brand(${b.acc}, ${c.id}, '{}'::uuid[], '${ADMIN}'); select account_create_guest_profile(${c.id}, '${guest}', '${ADMIN}')`)
    assert.deepStrictEqual(await seen(guest), ['', '0'])
    assert.deepStrictEqual(await seen(b.user), ['700', '1'])
  })

  await runChecks()
  check('every balance equals its ledger', async () => {
    const s = await json('select wallet_sweep()')
    assert.strictEqual(s.balances_wrong, 0)
    assert.strictEqual(await q(`select ok from job_runs order by id desc limit 1`), 't')
  })

  await runChecks()
  console.log(`\n${passed} checks passed`)
}

main().catch((e) => { console.error('FAIL', e.message || e); process.exitCode = 1 })
  .finally(() => psql(`drop database if exists ${DB} with (force)`, { db: 'postgres', user: 'supabase_admin' }))
