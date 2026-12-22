/**
 * activation.test.js - db/supabase-activation-emails-2026-12-19.sql on a real
 * Postgres: who is due which email, the one-time claim, and who may call it.
 * Needs the wallet-test-pg container (see wallet.test.js).
 * Run: node tests/db/activation.test.js
 */
const assert = require('assert')
const fs = require('fs')
const path = require('path')
const { randomUUID, randomBytes } = require('crypto')
const { ROOT, ADMIN, psql, q, json, lit, check, runChecks, account, setup, teardown, count } = require('./harness')

const FILE = path.join(ROOT, 'db', 'supabase-activation-emails-2026-12-19.sql')
const FROM = '2026-11-01'
const ago = (t) => `now() - interval '${t}'`
const hash = () => randomBytes(32).toString('hex')

const due = async (user, from = FROM) => (await json(
  `select coalesce(jsonb_agg(to_jsonb(d) - 'user_id'), '[]') from activation_due('${from}') d where d.user_id = '${user}'`))
const kindOf = async (user, from) => { const r = await due(user, from); assert.ok(r.length <= 1, 'one email at most'); return r[0] ? [r[0].kind, r[0].variant].filter(Boolean).join(':') : null }
const claim = async (user, kind, client = null, variant = null, h = hash()) =>
  (await q(`select activation_claim('${user}', ${lit(kind)}, ${client ?? 'null'}, ${lit(variant)}, '${h}')`)) || null

/** A login with no profile. */
async function bare(cols = {}) {
  const id = randomUUID()
  await q(`insert into auth.users (id, email, created_at) values ('${id}', '${id}@example.com', now())`)
  await setUser(id, cols)
  return id
}
const setUser = (id, cols) => Object.keys(cols).length
  ? q(`update auth.users set ${Object.entries(cols).map(([k, v]) => `${k} = ${v}`).join(', ')} where id = '${id}'`) : null
/** A login with a brand. seen: how long ago the last sign-in was, null for never. */
async function person({ seen = null, prompts = 1, invited = null } = {}) {
  const a = await account({ open: false, prompts: 1 })
  if (!prompts) await q(`update prompts set is_active = false where client_id = ${a.id}`)
  await setUser(a.user, { created_at: ago('60 days'), ...(seen ? { last_sign_in_at: ago(seen), email_confirmed_at: ago('50 days') } : {}) })
  if (invited) await invite(a, invited)
  return a
}
/** A 7 day link. reason: why it was closed, null while open. */
const invite = (a, when, reason = null) => q(`insert into client_invite_links (user_id, client_id, source, created_at, expires_at, revoked_at, revoked_reason)
  values ('${a.user}', ${a.id}, 'resend-invite', ${ago(when)}, ${ago(when)} + interval '7 days', ${reason ? 'now()' : 'null'}, ${lit(reason)})`)
const answers = (a, n, when, { named = 0, status = 'ok' } = {}) => q(`insert into ai_results (prompt_id, client_id, llm, status, checked_at, brand_mentioned)
  select ${a.promptIds[0]}, ${a.id}, 'chatgpt', '${status}', (${ago(when)}) at time zone 'utc', g <= ${named} from generate_series(1, ${n}) g`)

async function prepare() {
  await setup({ topups: false })
  await q(`alter table auth.users add column last_sign_in_at timestamptz, add column email_confirmed_at timestamptz,
      add column invited_at timestamptz, add column created_at timestamptz default now(), add column deleted_at timestamptz;
    create table auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade, updated_at timestamptz);
    grant all on auth.sessions to postgres;`, { user: 'supabase_admin' })
  await q(`create table if not exists public.client_invite_links (id bigserial primary key, user_id uuid not null, client_id integer not null,
      source text not null constraint client_invite_links_source_check check (source in ('onboard-client','explee-import','resend-invite','agency-admin')),
      created_at timestamptz not null default now(), accepted_at timestamptz,
      expires_at timestamptz not null default now() + interval '7 days', revoked_at timestamptz, revoked_reason text);
    create table if not exists public.affiliates (id bigserial primary key, email text, user_id uuid);`)
  const sql = fs.readFileSync(FILE, 'utf8')
  await q(sql)
  await q(sql)   // a second run changes nothing and does not fail
  await q(`update auth.users set email = 'boss@ourcompany.test', created_at = ${ago('90 days')}, last_sign_in_at = ${ago('30 days')} where id = '${ADMIN}';
    insert into user_profiles (id, role) values ('${ADMIN}', 'admin') on conflict (id) do update set role = 'admin'`)
}

check('reminder: never signed in and the newest link has run out', async () => {
  const [early, dueNow, renewed, used, before] = await Promise.all([
    person({ invited: '6 days' }), person({ invited: '8 days' }), person({ invited: '10 days' }), person({ invited: '9 days' }), person({ invited: '9 days' })])
  await invite(renewed, '1 day')
  await q(`update client_invite_links set accepted_at = now() where user_id = '${used.user}'`)
  assert.strictEqual(await kindOf(early.user), null)
  assert.strictEqual(await kindOf(dueNow.user), 'invite_reminder')
  assert.strictEqual(await kindOf(renewed.user), null)
  assert.strictEqual(await kindOf(used.user), null)
  const soon = (await q(`select (now() - interval '5 days')::date`))
  assert.strictEqual(await kindOf(before.user, soon), null, 'before the switch date')
})
check('reminder: a link that reached nobody does not count, a withdrawn one means no email', async () => {
  const [unsent, withdrawn, replaced] = await Promise.all([person({ invited: '9 days' }), person({ invited: '12 days' }), person({ invited: '9 days' })])
  await invite(unsent, '1 day', 'send_failed')
  await invite(withdrawn, '10 days', 'revoked')
  await q(`update client_invite_links set revoked_at = now(), revoked_reason = 'superseded' where user_id = '${replaced.user}'`)
  assert.strictEqual(await kindOf(unsent.user), 'invite_reminder')
  assert.strictEqual(await kindOf(withdrawn.user), null)
  assert.strictEqual(await kindOf(replaced.user), 'invite_reminder')
})
check('unfinished: unconfirmed, no brand, no questions, each inside its window', async () => {
  const [fresh, unconfirmed, old, noBrand, member] = await Promise.all([
    bare({ created_at: ago('3 hours') }), bare({ created_at: ago('2 days') }), bare({ created_at: ago('31 days') }),
    bare({ last_sign_in_at: ago('2 days'), email_confirmed_at: ago('2 days') }), bare({ last_sign_in_at: ago('2 days'), email_confirmed_at: ago('2 days') })])
  const b = await person({ seen: '2 days', prompts: 0 })
  const ready = await person({ seen: '2 days' })
  await q(`insert into user_clients (user_id, client_id) values ('${member}', ${b.id})`)
  const [addedByUs, linked] = await Promise.all([bare({ created_at: ago('2 days') }), bare({ created_at: ago('2 days') })])
  await q(`insert into user_clients (user_id, client_id) values ('${addedByUs}', ${b.id})`)
  await invite({ user: linked, id: b.id }, '2 days')
  assert.strictEqual(await kindOf(addedByUs), null, 'added by somebody, did not sign up')
  assert.strictEqual(await kindOf(linked), null, 'invited, did not sign up')
  assert.strictEqual(await kindOf(fresh), null)
  assert.strictEqual(await kindOf(unconfirmed), 'setup_unfinished:unconfirmed')
  assert.strictEqual(await kindOf(old), null)
  assert.strictEqual(await kindOf(noBrand), 'setup_unfinished:no_brand')
  assert.strictEqual(await kindOf(member), null)
  assert.strictEqual(await kindOf(b.user), 'setup_unfinished:no_questions')
  assert.strictEqual(await kindOf(ready.user), null)
})
check('results: the first good answers came after the last visit, counted right', async () => {
  const [a, seenThem, failedOnly] = await Promise.all([person({ seen: '2 days' }), person({ seen: '1 hour' }), person({ seen: '2 days' })])
  await answers(a, 7, '1 day', { named: 3 }); await answers(a, 2, '1 day', { status: 'error' })
  await answers(seenThem, 5, '1 day'); await answers(failedOnly, 3, '1 day', { status: 'error' })
  const [r] = await due(a.user)
  assert.deepStrictEqual([r.kind, r.answers, r.named, r.client_id], ['results_ready', 7, 3, a.id])
  assert.strictEqual(await kindOf(seenThem.user), null)
  assert.strictEqual(await kindOf(failedOnly.user), null)
})
check('inactive: 7 days away with new answers; an open session counts as a visit', async () => {
  const [away, quiet, open] = await Promise.all([person({ seen: '9 days' }), person({ seen: '9 days' }), person({ seen: '9 days' })])
  for (const p of [away, quiet, open]) await answers(p, 4, '12 days', { named: 4 })
  await answers(away, 2, '3 days', { named: 1 }); await answers(open, 2, '3 days')
  await q(`insert into auth.sessions (user_id, updated_at) values ('${open.user}', ${ago('1 day')})`)
  const [r] = await due(away.user)
  assert.deepStrictEqual([r.kind, r.answers, r.named], ['inactive_week', 2, 1])
  assert.strictEqual(await kindOf(quiet.user), null)
  assert.strictEqual(await kindOf(open.user), null)
})
check('last seen: an open dashboard counts as a visit, one write a minute, only for the caller', async () => {
  const [here, away] = await Promise.all([person({ seen: '9 days' }), person({ seen: '9 days' })])
  for (const p of [here, away]) await answers(p, 2, '3 days')
  const touch = (id) => q(`set role authenticated; select set_config('request.jwt.claims', '{"sub":"${id}"}', false); select touch_last_seen()`)
  const at = () => q(`select seen_at from user_last_seen where user_id = '${here.user}'`)
  await touch(here.user)
  const first = await at()
  assert.ok(first)
  await touch(here.user)
  assert.strictEqual(await at(), first, 'not twice in a minute')
  await q(`update user_last_seen set seen_at = ${ago('2 minutes')} where user_id = '${here.user}'`)
  await touch(here.user)
  assert.strictEqual(await q(`select seen_at > now() - interval '1 minute' from user_last_seen where user_id = '${here.user}'`), 't')
  await touch(randomUUID())
  assert.strictEqual(await q('select count(*) from user_last_seen'), '1')
  assert.strictEqual(await kindOf(here.user), null)
  assert.strictEqual(await kindOf(away.user), 'results_ready')
  // Answers that land while the page is open are within the two minutes between two marks.
  const watching = await person({ seen: '9 days' })
  await answers(watching, 2, '1 hour')
  await q(`insert into user_last_seen values ('${watching.user}', ${ago('61 minutes')})`)
  assert.strictEqual(await kindOf(watching.user), null)
  await q(`update user_last_seen set seen_at = ${ago('70 minutes')} where user_id = '${watching.user}'`)
  assert.strictEqual(await kindOf(watching.user), 'results_ready')
})
check('never: admins and their domain, our domain, banned, deleted, opted out, affiliates, test clients, agency clients', async () => {
  const p = await Promise.all(Array.from({ length: 9 }, () => person({ invited: '8 days' })))
  await setUser(p[0].user, { email: `'x@OurCompany.test'` })
  await setUser(p[1].user, { email: `'x@getbrandgeo.com'` })
  await setUser(p[2].user, { banned_until: `now() + interval '9 days'` })
  await setUser(p[3].user, { deleted_at: 'now()' })
  await q(`insert into email_optouts (user_id, reason) values ('${p[4].user}', 'admin')`)
  await q(`insert into affiliates (email) select upper(email) from auth.users where id = '${p[5].user}'`)
  await q(`update clients set category = 'test' where id = ${p[6].id}`)
  await q(`update accounts set kind = 'agency' where id = ${p[7].acc}`)
  for (const i of [0, 1, 2, 3, 4, 5, 6, 7]) assert.strictEqual(await kindOf(p[i].user), null, `case ${i}`)
  assert.strictEqual(await kindOf(p[8].user), 'invite_reminder')
  assert.strictEqual(await kindOf(ADMIN), null)
  assert.strictEqual(await q(`select count(*) from activation_due(null)`), '0')
})
check('once per person and kind, and 3 days between two emails', async () => {
  const a = await person({ seen: '9 days' })
  await answers(a, 2, '3 days')
  assert.strictEqual(await kindOf(a.user), 'results_ready')
  const id = await claim(a.user, 'results_ready', a.id)
  assert.ok(id)
  assert.strictEqual(await claim(a.user, 'results_ready', a.id), null)
  await q(`update activation_emails set status = 'sent', sent_at = now() where id = ${id}`)
  assert.strictEqual(await kindOf(a.user), null, 'the next email waits')
  await q(`update activation_emails set claimed_at = ${ago('4 days')} where id = ${id}`)
  assert.strictEqual(await kindOf(a.user), 'inactive_week')
  assert.strictEqual(await claim(a.user, 'results_ready', a.id), null, 'never twice')
})
check('a refused email is tried 3 times, a day apart; an unclear one never again', async () => {
  const [a, b] = await Promise.all([person({ invited: '8 days' }), person({ invited: '8 days' })])
  const id = await claim(a.user, 'invite_reminder', a.id)
  for (const n of [1, 2, 3]) {
    await q(`update activation_emails set status = 'failed' where id = ${id}`)
    assert.strictEqual(await claim(a.user, 'invite_reminder', a.id), null, 'not the same day')
    assert.strictEqual(await kindOf(a.user), null)
    await q(`update activation_emails set claimed_at = ${ago('21 hours')} where id = ${id}`)
    assert.strictEqual(await kindOf(a.user), n < 3 ? 'invite_reminder' : null)
    assert.strictEqual(await claim(a.user, 'invite_reminder', a.id), n < 3 ? id : null)
  }
  const u = await claim(b.user, 'invite_reminder', b.id)
  await q(`update activation_emails set status = 'unknown', claimed_at = ${ago('9 days')} where id = ${u}`)
  assert.strictEqual(await kindOf(b.user), null)
  assert.strictEqual(await claim(b.user, 'invite_reminder', b.id), null)
})
check('two runs at the same moment: one claim wins', async () => {
  const a = await person({ invited: '8 days' })
  const got = await Promise.all(Array.from({ length: 6 }, () => claim(a.user, 'invite_reminder', a.id)))
  assert.strictEqual(got.filter(Boolean).length, 1)
  assert.strictEqual(await q(`select count(*) from email_unsubscribe_tokens where user_id = '${a.user}'`), '1')
})
check('an opt-out between the list and the claim stops the email', async () => {
  const a = await person({ invited: '8 days' })
  await q(`insert into email_optouts (user_id) values ('${a.user}')`)
  assert.strictEqual(await claim(a.user, 'invite_reminder', a.id), null)
})
check('rights: the browser roles reach nothing, the server only what it needs', async () => {
  const as = async (role, sql) => (await psql(`set role ${role}; ${sql}`)).code === 0
  for (const role of ['anon', 'authenticated']) {
    for (const t of ['user_last_seen', 'activation_emails', 'email_optouts', 'email_unsubscribe_tokens']) assert.strictEqual(await as(role, `select 1 from ${t}`), false, `${role} ${t}`)
    assert.strictEqual(await as(role, `select * from activation_due('${FROM}')`), false)
    assert.strictEqual(await as(role, `select activation_claim('${randomUUID()}', 'inactive_week', null, null, '${hash()}')`), false)
  }
  assert.deepStrictEqual([await as('anon', 'select touch_last_seen()'), await as('authenticated', 'select touch_last_seen()')], [false, true])
  assert.strictEqual(await as('service_role', `select * from activation_due('${FROM}')`), true)
  assert.strictEqual(await as('service_role', `select * from activation_emails; select * from email_optouts; select * from email_unsubscribe_tokens`), true)
  assert.strictEqual(await as('service_role', `delete from email_optouts`), false)
  assert.strictEqual(await as('service_role', `insert into activation_emails (user_id, kind) values ('${ADMIN}', 'inactive_week')`), false)
})
check('the two new invite sources are allowed, others are not', async () => {
  const a = await person()
  for (const s of ['invite-renew', 'activation-email']) await q(`insert into client_invite_links (user_id, client_id, source) values ('${a.user}', ${a.id}, '${s}')`)
  await assert.rejects(q(`insert into client_invite_links (user_id, client_id, source) values ('${a.user}', ${a.id}, 'other')`), /source_check/)
})

;(async () => {
  try { await prepare(); await runChecks(); console.log(`\nactivation: ${count()} checks passed`) }
  catch (e) { console.error(e.message || e); process.exitCode = 1 }
  finally { await teardown() }
})()
