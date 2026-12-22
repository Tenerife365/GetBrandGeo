/**
 * wallet_expiry.test.js - credit that runs out after 12 months, on a real
 * Postgres and through the real wallet-expiry.js. The mail service is a stub.
 * Start wallet-test-pg as in wallet.test.js, then
 *   node tests/db/wallet_expiry.test.js
 */
const assert = require('assert')
const { randomUUID } = require('crypto')
process.env.CRON_SECRET = 'local_test_only'
const { ADMIN, psql, q, json, check, runChecks, account, setup, teardown, count } = require('./harness')
const { startRest, stopRest } = require('./rest')
const { _run, _compose } = require('../../netlify/functions/wallet-expiry')

const id = () => randomUUID().slice(0, 12)
const TODAY = `(now() at time zone 'UTC')::date`
const topup = (a, t, paid, bonus = 0) => q(`select wallet_credit_topup(${a.acc}, 'cs_${t}', 'pi_${t}', 'in_${t}', 'p', ${paid}, ${bonus}, 0, '${a.user}')`)
const use = (a, cents) => q(`select wallet_post(${a.acc}, 'checks', -${cents}, 'run:test:${randomUUID()}')`)
const giveBack = (a, cents) => q(`select wallet_post(${a.acc}, 'unanswered', ${cents}, 'unanswered:test:${randomUUID()}')`)
// The ledger refuses updates, so only a superuser with triggers off can age it.
const age = (a, t, interval) => q(`set session_replication_role = replica; update wallet_transactions set created_at = now() - interval '${interval}' where account_id = ${a.acc} and stripe_ref = 'pi_${t}'`, { user: 'supabase_admin' })
const lots = (a) => q(`select coalesce(string_agg(left_cents || (case when noticed then '!' else '' end), ' ' order by transaction_id), '-') from wallet_lots(${a.acc})`)
const due = (a) => q(`select coalesce(string_agg(left_cents || ':' || (expires_on - ${TODAY}), ' ' order by expires_on), '-') from wallet_expiry_due() where account_id = ${a.acc}`)
const notice = (a) => q(`select sum(wallet_expiry_noticed(transaction_ids, expires_on)) from wallet_expiry_due() where account_id = ${a.acc}`)
const pass = (a) => q(`update wallet_expiry_notices n set expires_on = ${TODAY} - 1 from wallet_transactions t where t.id = n.transaction_id and t.account_id = ${a.acc}`)
const expire = () => json('select wallet_expire()')
const balance = async (a) => Number(await q(`select balance_cents from wallets where account_id = ${a.acc}`))
const ledger = async (a) => Number(await q(`select sum(amount_cents) from wallet_transactions where account_id = ${a.acc}`))
const asUser = (user, sql) => `set role authenticated; select set_config('request.jwt.claims', '{"sub":"${user}","role":"authenticated"}', false); ${sql}`

async function main() {
  await setup()
  const rest = await startRest(3)

  check('the oldest credit is used first, and a give-back returns to it', async () => {
    const a = await account(); const t = id(), u = id()
    await topup(a, t, 5000, 500); await topup(a, u, 1500)
    assert.strictEqual(await lots(a), '5000 500 1500')
    await use(a, 5200); assert.strictEqual(await lots(a), '300 1500')
    await giveBack(a, 400); assert.strictEqual(await lots(a), '200 500 1500')
    await use(a, 2200); assert.strictEqual(await lots(a), '-')
  })

  check('a refund makes its own payment smaller, not the oldest one', async () => {
    const a = await account(); const t = id(), u = id()
    await topup(a, t, 1500); await topup(a, u, 5000, 500)
    await q(`select wallet_refund_topup('pi_${u}', 1, 1)`)
    assert.strictEqual(await lots(a), '1500')
    const debt = await account(); const v = id()
    await topup(debt, v, 1500); await use(debt, 1000); await q(`select wallet_refund_topup('pi_${v}', 1, 1)`)
    assert.strictEqual(await balance(debt), -1000); assert.strictEqual(await lots(debt), '-')
  })

  check('the notice is due 45 days before, once, and never shorter than 30 days', async () => {
    const a = await account(); const t = id()
    await topup(a, t, 1500)
    await age(a, t, '12 months'); await age(a, t, '10 months'); assert.strictEqual(await due(a), '-')
    await age(a, t, '11 months'); assert.match(await due(a), /^1500:(3[01]|32)$/)
    await age(a, t, '14 months'); assert.strictEqual(await due(a), '1500:31', 'a late notice moves the date')
    const tx = await q(`select id from wallet_transactions where stripe_ref = 'pi_${t}'`)
    assert.match((await psql(`select wallet_expiry_noticed(array[${tx}]::bigint[], ${TODAY} + 29)`)).err, /notice_too_late/)
    assert.strictEqual(await notice(a), '1'); assert.strictEqual(await due(a), '-')
    assert.strictEqual(await q(`select wallet_expiry_noticed(array[${tx}]::bigint[], ${TODAY} + 90)`), '0', 'the first date stands')
  })

  check('nothing expires without a notice or before its last day has passed', async () => {
    const a = await account(); const t = id()
    await topup(a, t, 1500); await age(a, t, '3 years')
    await expire(); assert.strictEqual(await balance(a), 1500)
    await notice(a); await expire(); assert.strictEqual(await balance(a), 1500)
    await q(`update wallet_expiry_notices n set expires_on = ${TODAY} from wallet_transactions t where t.id = n.transaction_id and t.account_id = ${a.acc}`)
    await expire(); assert.strictEqual(await balance(a), 1500, 'the last day itself still counts')
  })

  check('only the old part expires, once, however often and at once it is asked', async () => {
    const a = await account(); const t = id(), u = id()
    await topup(a, t, 5000, 500); await topup(a, u, 1500); await age(a, t, '12 months'); await use(a, 1000)
    await notice(a); await pass(a)
    await Promise.all(Array.from({ length: 6 }, expire))
    assert.strictEqual(await balance(a), 1500); assert.strictEqual(await ledger(a), 1500); assert.strictEqual(await lots(a), '1500')
    assert.strictEqual(await q(`select string_agg(amount_cents::text, ' ') from wallet_transactions where account_id = ${a.acc} and kind = 'expired'`), '-4500')
    assert.strictEqual(await q(`select plan from clients where id = ${a.id}`), 'wallet', 'what was paid still opens the features')
    await giveBack(a, 58); assert.strictEqual(await balance(a), 1558)
    await expire(); assert.strictEqual(await balance(a), 1500, 'an answer given back late has the old date')
  })

  check('spending while it expires never takes more than there is', async () => {
    for (let i = 0; i < 8; i++) {
      const a = await account({ prompts: 1 }); const t = id()
      await topup(a, t, 29); await age(a, t, '12 months'); await notice(a); await pass(a)
      const run = `select wallet_enqueue_run(${a.id}, 'manual', '${a.user}', '${randomUUID()}', 29, '[{"prompt_id": ${a.promptIds[0]}, "prompt_text": "question number 1", "engines": ["gemini"]}]')`
      await Promise.all([expire(), json(run)])
      assert.strictEqual(await balance(a), 0); assert.strictEqual(await ledger(a), 0)
    }
  })

  check('a newer credit waits for an older one that has no notice', async () => {
    const a = await account(); const t = id(), u = id()
    await topup(a, t, 1500); await topup(a, u, 5000); await age(a, t, '12 months'); await age(a, u, '12 months')
    await q(`insert into wallet_expiry_notices select id, ${TODAY} - 1, 5000 from wallet_transactions where stripe_ref = 'pi_${u}'`)
    await expire(); assert.strictEqual(await balance(a), 6500)
  })

  check('a stopped wallet is neither told nor expired; a moved balance starts again at the agency', async () => {
    const a = await account(); const t = id()
    await topup(a, t, 1500); await age(a, t, '12 months'); await notice(a); await pass(a)
    await q(`select wallet_dispute('pi_${t}', 'open')`); await expire(); assert.strictEqual(await balance(a), 1500)
    const agency = await account(); await q(`select convert_to_agency(${agency.acc}, array['${agency.user}']::uuid[], '${ADMIN}')`)
    const b = await account(); const u = id()
    await topup(b, u, 1500); await age(b, u, '12 months'); await notice(b); await pass(b)
    await q(`select account_attach_brand(${agency.acc}, ${b.id}, array['${b.user}']::uuid[], '${ADMIN}')`)
    await expire(); assert.strictEqual(await balance(agency), 1500); assert.strictEqual(await due(agency), '-')
  })

  check('a member reads the next date, nobody else does, and the browser can write nothing', async () => {
    const a = await account(), other = await account(); const t = id()
    await topup(a, t, 1500, 100)
    const read = `select left_cents || ' ' || (expires_on = (${TODAY} + interval '12 months')::date) from credit_next_expiry(${a.acc})`
    assert.match(await q(asUser(a.user, read)), /1600 true$/)
    assert.doesNotMatch(await q(asUser(other.user, read)), /1600/)
    assert.match((await psql(`set role anon; ${read}`)).err, /permission denied/)
    for (const sql of ['select wallet_expire()', 'select * from wallet_expiry_due()', `select * from wallet_lots(${a.acc})`, 'select * from wallet_expiry_notices']) {
      assert.match((await psql(asUser(a.user, sql))).err, /permission denied/, sql)
    }
  })

  // wallet_expire() works on every account, so these run one at a time.
  await runChecks(1)

  // The next ones count accounts, so they start from a clean list.
  await q('select wallet_expiry_noticed(transaction_ids, expires_on) from wallet_expiry_due()')
  const people = new Map()
  const db = { from: (...x) => rest.from(...x), rpc: (...x) => rest.rpc(...x), auth: { admin: { getUserById: async (u) => ({ data: { user: people.get(u) || null }, error: null }) } } }
  const event = (body = {}) => ({ httpMethod: 'POST', headers: { 'x-cron-key': 'local_test_only' }, body: JSON.stringify(body) })
  const go = async (send, body) => { const r = await _run(event(body), { db, send, sendTimeoutMs: 200 }); return { code: r.statusCode, ...JSON.parse(r.body) } }
  const jobOk = () => q(`select ok from job_runs where job = 'wallet-expiry' order by id desc limit 1`)

  check('wallet-expiry: dry run, mail down, sent once, then expired', async () => {
    const a = await account(); const t = id(); people.set(a.user, { id: a.user, email: 'owner@example.com' })
    await topup(a, t, 5000, 500); await age(a, t, '11 months')
    const mails = []; const good = async (m) => { mails.push(m); return { ok: true } }
    assert.strictEqual((await _run({ httpMethod: 'POST', headers: {}, body: '{}' }, { db, send: good })).statusCode, 401)
    const dry = await go(good, { dry_run: true }); assert.deepStrictEqual([dry.due.length, Number(dry.due[0].left_cents), mails.length], [1, 5500, 0])
    for (const bad of [async () => ({ ok: false }), async () => { throw new Error('x') }, () => new Promise(() => {})]) {
      assert.strictEqual((await go(bad)).not_sent, 1); assert.strictEqual(await jobOk(), 'f')
    }
    assert.strictEqual((await go(good)).told, 1); assert.strictEqual(await jobOk(), 't')
    assert.strictEqual((await go(good)).told, 0)
    assert.strictEqual(mails.length, 1); assert.strictEqual(mails[0].to, 'owner@example.com'); assert.match(mails[0].subject, /^€55\.00 of your BrandGEO credit expires on \d+ \w+ \d{4}$/)
    await pass(a); const r = await go(good); assert.deepStrictEqual([r.expired_accounts, r.expired_cents], [1, 5500]); assert.strictEqual(await balance(a), 0)
  })

  check('wallet-expiry: an account without a reachable owner keeps its credit and is reported', async () => {
    const a = await account(); const t = id(); people.set(a.user, { id: a.user, email: 'gone@example.com', banned_until: '2999-01-01T00:00:00Z' })
    await topup(a, t, 1500); await age(a, t, '2 years')
    const r = await go(async () => ({ ok: true })); assert.deepStrictEqual([r.no_owner, r.told], [1, 0]); assert.strictEqual(await jobOk(), 'f')
    assert.strictEqual(await balance(a), 1500)
  })

  check('the email: one date in the subject, several as a list, no dashes', async () => {
    const two = _compose([{ expires_on: '2027-12-22', left_cents: 1500 }, { expires_on: '2028-01-03', left_cents: '550' }])
    assert.deepStrictEqual(two.bullets, ['€15.00 until 22 December 2027', '€5.50 until 3 January 2028']); assert.match(two.subject, /^€20\.50 /)
    assert.doesNotMatch(JSON.stringify([two, _compose([{ expires_on: '2027-12-22', left_cents: 1500 }])]), /[\u2013\u2014]/)
  })

  await runChecks(1)
  console.log(`\n${count()} passed`)
}
main().catch((e) => { console.error(e); process.exitCode = 1 }).finally(async () => { stopRest(); await teardown() })
