/**
 * activation_emails.test.js - roadmap item 6, the four functions files:
 * activation-emails.js (daily sender), invite-renew.js ("Email me a new link"),
 * email-unsubscribe.js, and the unsubscribe link in _email.js.
 *
 * In-memory Supabase and a stubbed fetch: no network, nothing is sent. Who is due
 * which email is decided in SQL and tested in tests/db/activation.test.js.
 * Fixtures use @example.com addresses and invented names only.
 * Run: node tests/activation_emails.test.js
 */
const assert = require('assert')
const path = require('path')
const { installAuthMock, post, parse } = require('./helpers/affiliate_test_env')
const { createFakeSupabase } = require('./helpers/fake_supabase_mem')

installAuthMock({ tokens: {} })
process.env.RESEND_API_KEY = 'test-resend-key'
process.env.CRON_SECRET = 'c'.repeat(32)

const FN = path.join(__dirname, '..', 'netlify', 'functions')
const { _run: run, _compose: compose, _parseFrom: parseFrom } = require(path.join(FN, 'activation-emails.js'))
const renew = require(path.join(FN, 'invite-renew.js')).handle
const { handle: unsubscribe, newUnsubscribe } = require(path.join(FN, 'email-unsubscribe.js'))
const { renderShell, sendBrandedEmail } = require(path.join(FN, '_email.js'))
const { generateInviteToken, hashInviteToken, deliverInvite } = require(path.join(FN, '_invite_link.js'))

const captured = []
for (const k of ['log', 'error', 'warn']) console[k] = (...a) => captured.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '))
const say = (t) => process.stdout.write(t + '\n')
const tests = []
const test = (name, fn) => tests.push({ name, fn })

const NOW = new Date('2026-12-20T08:10:00.000Z')
const now = () => NOW
const uid = (n) => `11111111-0000-4000-8000-00000000000${n}`
const mail = (n) => `person.${n}@example.com`
const LINKS = 'client_invite_links'

/** Person 1's first link, which ran out three days before NOW unless extra says otherwise. */
const earlier = (db, extra = {}) => db.seed(LINKS, [{ user_id: uid(1), client_id: 10, token_hash: hashInviteToken(generateInviteToken()), source: 'resend-invite', created_at: '2026-12-10T09:00:00.000Z', expires_at: '2026-12-17T09:00:00.000Z', ...extra }])

/** People 1..4: 1 invited and waiting, 2 and 3 share client 11, 4 has no brand. */
function fresh(due = []) {
  process.env.ACTIVATION_EMAILS_FROM = '2026-12-20'
  delete process.env.INVITE_REDEEM_DISABLED
  const db = createFakeSupabase({ now, inviteResendsPending: true, stampCreatedAt: true })
  db.seed('clients', [{ id: 10, name: 'Acme Widgets Test' }, { id: 11, name: 'Borealis Bakery Test' }])
  db.seed('user_profiles', [{ id: uid(1), client_id: 10, role: 'viewer' }, { id: uid(2), client_id: 11, role: 'viewer' }, { id: uid(3), client_id: 11, role: 'viewer' }])
  for (const n of [1, 2, 3, 4]) {
    const seen = n === 1 ? null : '2026-12-10T09:00:00.000Z'
    db.usersById.set(uid(n), { id: uid(n), email: mail(n), created_at: '2026-12-01T09:00:00.000Z', invited_at: n === 1 ? '2026-12-01T09:00:00.000Z' : null, confirmation_token: n === 1 ? 'before' : '', email_confirmed_at: seen, last_sign_in_at: seen })
  }
  db.due = due
  db.claims = []
  db.claimAnswer = null
  const rpc = db.rpc
  db.rpc = async (name, a) => {
    if (db.rpcFaults && db.rpcFaults[name]) return { data: null, error: db.rpcFaults[name] }
    if (name === 'activation_due') { db.dueArgs = a; return { data: db.due, error: null } }
    if (name === 'activation_claim') {
      db.claims.push(a)
      if (db.claimAnswer !== null) return { data: db.claimAnswer || null, error: null }
      const id = 100 + db.claims.length
      db.seed('activation_emails', [{ id, user_id: a.p_user, client_id: a.p_client, kind: a.p_kind, status: 'claimed' }])
      return { data: id, error: null }
    }
    if (name === 'affiliate_rate_check' && db.limited && a.p_key.includes(db.limited)) return { data: false, error: null }
    return rpc(name, a)
  }
  return db
}
const row = (n, kind, extra = {}) => ({ user_id: uid(n), client_id: n === 1 ? 10 : 11, client_name: n === 1 ? 'Acme Widgets Test' : 'Borealis Bakery Test', kind, variant: null, answers: 0, named: 0, ...extra })
const cron = (body = {}, key = process.env.CRON_SECRET) => ({ httpMethod: 'POST', headers: { 'x-cron-key': key }, body: JSON.stringify(body) })
async function go(db, { body, answer = { ok: true }, ...deps } = {}) {
  const sent = []
  const send = async (m) => { sent.push(m); return typeof answer === 'function' ? answer(m, sent.length) : answer }
  const res = await run(cron(body), { db, send, now, ...deps })
  return { status: res.statusCode, body: JSON.parse(res.body), sent }
}
const job = (db) => db.rows('job_runs').slice(-1)[0]
const mails = (db) => db.rows('activation_emails')

test('off: no date set, nothing read or sent; a wrong date is reported', async () => {
  const db = fresh([row(1, 'invite_reminder')])
  process.env.ACTIVATION_EMAILS_FROM = ''
  let r = await go(db)
  assert.deepStrictEqual([r.body, r.sent.length, db.dueArgs], [{ off: true }, 0, undefined])
  assert.strictEqual(job(db).ok, true)
  process.env.ACTIVATION_EMAILS_FROM = '2026-02-31'
  r = await go(db)
  assert.deepStrictEqual([r.status, r.sent.length, job(db).ok, job(db).detail.error], [500, 0, false, 'bad_from_date'])
  for (const bad of ['', 'true', '2026-13-01', '20-12-2026', null]) assert.strictEqual(parseFrom(bad), null)
  assert.strictEqual(parseFrom('2026-12-20'), '2026-12-20T00:00:00.000Z')
})
test('only the cron key opens it', async () => {
  const db = fresh([row(1, 'invite_reminder')])
  const res = await run(cron({}, 'wrong'), { db, send: () => assert.fail('sent') })
  assert.ok([401, 403].includes(res.statusCode))
  assert.strictEqual(db.calls.length, 0)
})
test('dry run: ids and kinds only, works while off, writes nothing', async () => {
  const db = fresh([row(1, 'invite_reminder')])
  process.env.ACTIVATION_EMAILS_FROM = ''
  const r = await go(db, { body: { dry_run: true, from: '2026-11-01' } })
  assert.strictEqual(r.body.due.length, 1)
  assert.deepStrictEqual(Object.keys(r.body.due[0]).sort(), ['answers', 'client_id', 'kind', 'named', 'user_id', 'variant'])
  assert.deepStrictEqual([r.sent.length, db.claims.length, db.rows('job_runs').length, db.dueArgs.p_from], [0, 0, 0, '2026-11-01T00:00:00.000Z'])
  assert.strictEqual((await go(db, { body: { dry_run: true } })).status, 400)
  const live = fresh([])
  await go(live, { body: { from: '2020-01-01' } })
  assert.strictEqual(live.dueArgs.p_from, '2026-12-20T00:00:00.000Z', 'a real run ignores the body date')
})
test('reminder: a new 7 day link replaces the old one, in an optional email', async () => {
  const db = fresh([row(1, 'invite_reminder')])
  earlier(db)
  const r = await go(db)
  assert.strictEqual(r.body.sent, 1, captured.slice(-5).join('\n'))
  const [m] = r.sent
  assert.strictEqual(m.to, mail(1)); assert.strictEqual(m.kind, 'marketing')
  assert.match(m.unsubscribeUrl, /email-unsubscribe\?t=[\w-]{43}$/)
  const links = db.rows(LINKS)
  assert.deepStrictEqual(links.map((l) => [l.source, l.revoked_reason || null]), [['resend-invite', 'superseded'], ['activation-email', null]])
  const token = m.cta.url.match(/[A-Za-z0-9_-]{43}/)[0]
  assert.strictEqual(hashInviteToken(token), links[1].token_hash)
  assert.deepStrictEqual([mails(db)[0].status, mails(db)[0].sent_at], ['sent', NOW.toISOString()])
  assert.strictEqual(db.rows('client_notifications').length, 0)
  assert.deepStrictEqual([job(db).ok, job(db).detail.sent], [true, 1])
})
test('reminder refused by the mail service: the unsent link is closed, the email can be retried', async () => {
  const db = fresh([row(1, 'invite_reminder')])
  earlier(db)
  const r = await go(db, { answer: { ok: false, status: 422, error: `bad address ${mail(1)}` } })
  assert.deepStrictEqual([r.body.failed, mails(db)[0].status, mails(db)[0].error], [1, 'failed', 'http_422'])
  assert.deepStrictEqual(db.rows(LINKS).map((l) => l.revoked_reason), ['superseded', 'send_failed'])
  assert.deepStrictEqual([job(db).ok, job(db).detail.error], [false, 'send_problem'])
})
test('reminder: a link that works is never closed, and that is not a send problem', async () => {
  const db = fresh([row(1, 'invite_reminder')])
  earlier(db, { created_at: '2026-12-20T08:00:00.000Z', expires_at: '2026-12-27T08:00:00.000Z' })
  const r = await go(db)
  assert.deepStrictEqual([r.sent.length, r.body.skipped, r.body.failed, job(db).ok], [0, 1, 0, true])
  assert.deepStrictEqual(db.rows(LINKS).map((l) => l.revoked_at || null), [null])
  assert.deepStrictEqual([mails(db)[0].status, mails(db)[0].error], ['failed', 'invite_busy'])
})
test('invite links switched off: reminders wait, the other emails go', async () => {
  const db = fresh([row(1, 'invite_reminder'), row(2, 'inactive_week', { answers: 4, named: 1 })])
  process.env.INVITE_REDEEM_DISABLED = '1'
  const r = await go(db)
  assert.deepStrictEqual([r.body.sent, r.body.skipped, r.sent[0].to], [1, 1, mail(2)])
  assert.deepStrictEqual(db.claims.map((c) => c.p_kind), ['inactive_week'])
})
test('a run that died: its emails are closed as unknown and reported once', async () => {
  const db = fresh([])
  db.seed('activation_emails', [
    { id: 1, user_id: uid(2), kind: 'inactive_week', status: 'claimed', claimed_at: '2026-12-20T06:00:00.000Z' },
    { id: 2, user_id: uid(3), kind: 'inactive_week', status: 'claimed', claimed_at: '2026-12-20T08:09:00.000Z' }])
  let r = await go(db)
  assert.deepStrictEqual(mails(db).map((m) => [m.status, m.error || null]), [['unknown', 'interrupted'], ['claimed', null]])
  assert.deepStrictEqual([r.body.unknown, job(db).ok, job(db).detail.error], [1, false, 'send_problem'])
  r = await go(db)
  assert.deepStrictEqual([r.body.unknown, job(db).ok], [0, true])
})
test('no clear answer (5xx, network, timeout): unknown, never retried, the link stays open', async () => {
  for (const [answer, code] of [[{ ok: false, status: 502 }, 'http_502'], [{ ok: false, error: 'x' }, 'network'], [() => { throw new Error(mail(1)) }, 'network'], [() => new Promise(() => {}), 'timeout']]) {
    const db = fresh([row(1, 'invite_reminder')])
    const r = await go(db, { answer, sendTimeoutMs: 30 })
    assert.deepStrictEqual([r.body.unknown, mails(db)[0].status, mails(db)[0].error], [1, 'unknown', code])
    assert.ok(!db.rows(LINKS)[0].revoked_at)
  }
})
test('signed in since the list was made: no reminder; already claimed or opted out: no email', async () => {
  let db = fresh([row(1, 'invite_reminder')])
  db.usersById.get(uid(1)).last_sign_in_at = NOW.toISOString()
  db.usersById.get(uid(1)).email_confirmed_at = NOW.toISOString()
  let r = await go(db)
  assert.deepStrictEqual([r.body.skipped, r.sent.length, db.claims.length, db.rows(LINKS).length], [1, 0, 0, 0])
  db = fresh([row(1, 'invite_reminder')]); db.claimAnswer = 0
  r = await go(db)
  assert.deepStrictEqual([r.body.skipped, r.sent.length, db.rows(LINKS).length], [1, 0, 0])
})
test('results: the numbers in the words, and one dashboard note per client', async () => {
  const db = fresh([row(2, 'results_ready', { answers: 1240, named: 3 }), row(3, 'results_ready', { answers: 1240, named: 3 })])
  const r = await go(db)
  assert.strictEqual(r.body.sent, 2)
  assert.match(r.sent[0].paragraphs[0], /1,240 answers .* 3 of them name Borealis Bakery Test\./)
  const notes = db.rows('client_notifications')
  assert.strictEqual(notes.length, 1)
  assert.deepStrictEqual([notes[0].client_id, notes[0].kind, notes[0].meta.email], [11, 'activation', 'results_ready'])
})
test('one broken person does not stop the others; a refused key stops the run', async () => {
  let db = fresh([row(2, 'results_ready', { answers: 5 }), row(4, 'setup_unfinished', { variant: 'no_brand', client_id: null })])
  const real = db.auth.admin.getUserById
  db.auth.admin.getUserById = async (id) => { if (id === uid(2)) throw new Error('down'); return real.call(db.auth.admin, id) }
  let r = await go(db)
  assert.deepStrictEqual([r.body.sent, r.body.skipped, r.sent[0].to], [1, 1, mail(4)])
  db = fresh([row(2, 'results_ready', { answers: 5 }), row(3, 'results_ready', { answers: 5 })])
  r = await go(db, { answer: { ok: false, status: 401 } })
  assert.deepStrictEqual([r.sent.length, r.body.failed], [1, 1])
})
test('the run stops on time and after 15 people', async () => {
  let db = fresh(Array.from({ length: 20 }, () => row(2, 'inactive_week', { answers: 2 })))
  assert.strictEqual((await go(db)).sent.length, 15)
  db = fresh([row(2, 'inactive_week', { answers: 2 }), row(3, 'inactive_week', { answers: 2 })])
  let t = -10000
  assert.strictEqual((await go(db, { elapsed: () => (t += 13000) })).sent.length, 1)
})
test('the list cannot be read: a failed run, nothing sent', async () => {
  const db = fresh([]); db.rpcFaults = { activation_due: { code: '42883', message: 'missing' } }
  const r = await go(db)
  assert.deepStrictEqual([r.status, job(db).ok, job(db).detail.error], [500, false, 'due_read_failed'])
})
test('every email renders, with correct small numbers and no dashes', async () => {
  const cases = [['invite_reminder'], ['setup_unfinished', 'unconfirmed'], ['setup_unfinished', 'no_brand'], ['setup_unfinished', 'no_questions']]
    .map(([kind, variant]) => row(2, kind, { variant }))
  for (const kind of ['results_ready', 'inactive_week']) for (const [answers, named] of [[1, 0], [1, 1], [2, 1], [2, 2], [9, 0], [1500, 4]]) cases.push(row(2, kind, { answers, named }))
  const texts = []
  for (const c of cases) {
    const w = compose(c, 'https://app.example.com/invite#t')
    const html = renderShell({ ...w.mail, kind: 'marketing', unsubscribeUrl: 'https://app.example.com/u?t=1&x=2' })
    const all = [w.mail.subject, w.mail.heading, ...w.mail.paragraphs, w.mail.cta.label, w.mail.footerNote || '', w.card ? w.card.title + w.card.body : ''].join(' ')
    assert.ok(!/[\u2013\u2014]|undefined|null|NaN/.test(all), all)
    assert.ok(html.includes('href="https://app.example.com/u?t=1&amp;x=2"') && !html.includes('undefined') && !html.includes('mailto:unsub'))
    assert.ok(w.mail.cta.url.startsWith('https://'))
    texts.push(all)
  }
  const has = (t) => assert.ok(texts.some((x) => x.includes(t)), t)
  ;['collected 1 answer from', 'It does not name Borealis', 'It names Borealis', '1 of them names Borealis', 'All of them name Borealis', 'None of them names Borealis', '4 of them name Borealis', '1 new answer about'].forEach(has)
  assert.strictEqual(compose(row(2, 'other')), null)
  const odd = compose(row(2, 'invite_reminder', { client_name: 'A\r\nBcc: x <b>' }), 'https://x')
  assert.ok(!/[\r\n]/.test(odd.mail.subject)); assert.ok(!renderShell(odd.mail).includes('<b>'))
})
test('_email: one-click header only with an https address; the old mailto stays', async () => {
  const bodies = []
  const realFetch = global.fetch
  global.fetch = async (u, o) => { bodies.push(JSON.parse(o.body)); return { ok: bodies.length < 4, status: 429, json: async () => ({ message: 'slow down' }), text: async () => '{}' } }
  try {
    const base = { to: mail(1), subject: 's', heading: 'h', paragraphs: ['p'] }
    await sendBrandedEmail({ ...base, kind: 'marketing', unsubscribeUrl: 'https://app.example.com/u?t=1' })
    await sendBrandedEmail({ ...base, kind: 'marketing' })
    await sendBrandedEmail(base)
    const refused = await sendBrandedEmail(base)
    assert.deepStrictEqual([refused.ok, refused.status], [false, 429])
  } finally { global.fetch = realFetch }
  assert.deepStrictEqual(bodies[0].headers, { 'List-Unsubscribe': '<https://app.example.com/u?t=1>', 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' })
  assert.match(bodies[1].headers['List-Unsubscribe'], /^<mailto:/); assert.ok(!bodies[1].headers['List-Unsubscribe-Post'])
  assert.ok(bodies[1].html.includes('mailto:')); assert.strictEqual(bodies[2].headers, undefined)
})

// invite-renew
function link(db, extra = {}) {
  const token = generateInviteToken()
  db.seed(LINKS, [{ user_id: uid(1), client_id: 10, token_hash: hashInviteToken(token), source: 'resend-invite', created_at: '2026-12-01T09:00:00.000Z', expires_at: '2026-12-08T09:00:00.000Z', ...extra }])
  return token
}
async function press(db, token, opts = {}) {
  const calls = []
  const deliver = async (_, a) => { calls.push(a); return opts.result || { ok: true, channel: 'brandgeo' } }
  const r = parse(await renew(post(JSON.stringify({ token }), opts), { supabase: db, now, deliver }))
  return { status: r.status, body: r.body, calls }
}
test('renew: an expired or replaced link sends a new one to the stored address', async () => {
  for (const extra of [{}, { revoked_at: '2026-12-02T09:00:00.000Z', revoked_reason: 'superseded', expires_at: '2026-12-30T09:00:00.000Z' }]) {
    const db = fresh()
    const r = await press(db, link(db, extra))
    assert.deepStrictEqual([r.status, r.body], [200, { ok: true, sent: true }])
    const a = r.calls[0]
    assert.deepStrictEqual([a.user.email, a.clientId, a.source, a.delivery, a.actor, a.role], [mail(1), 10, 'invite-renew', 'email', null, 'viewer'])
  }
})
test('renew: withdrawn access stays withdrawn, also through an older link', async () => {
  for (const [last, status, calls] of [['revoked', 404, 0], ['send_failed', 200, 1], ['superseded', 200, 1]]) {
    const db = fresh()
    const token = link(db)
    link(db, { created_at: '2026-12-09T09:00:00.000Z', expires_at: '2026-12-16T09:00:00.000Z', revoked_at: '2026-12-10T09:00:00.000Z', revoked_reason: last })
    const r = await press(db, token)
    assert.deepStrictEqual([r.status, r.calls.length], [status, calls], last)
  }
})
test('renew: when the new email is refused, the link that worked is open again', async () => {
  for (const restoreOnFailure of [true, false]) {
    const db = fresh()
    link(db); db.rows(LINKS)[0].revoked_at = '2026-12-09T09:00:00.000Z'; db.rows(LINKS)[0].revoked_reason = 'superseded'
    link(db, { created_at: '2026-12-19T09:00:00.000Z', expires_at: '2026-12-26T09:00:00.000Z' })
    await deliverInvite(db, { user: db.usersById.get(uid(1)), clientId: 10, clientName: 'Acme Widgets Test', role: 'viewer', source: 'invite-renew', actor: null, delivery: 'email', rotate: false, restoreOnFailure, now, sendEmail: async () => ({ ok: false, error: 'refused' }) })
    const l = db.rows(LINKS)
    assert.deepStrictEqual(l.map((x) => x.revoked_reason || null), ['superseded', restoreOnFailure ? null : 'superseded', 'send_failed'])
    assert.strictEqual(!l[1].revoked_at, restoreOnFailure)
  }
  const db = fresh()
  assert.strictEqual((await press(db, link(db))).calls[0].restoreOnFailure, true)
})
// Two links: an old replaced one and the one that still works.
const twoLinks = () => {
  const db = fresh()
  link(db); Object.assign(db.rows(LINKS)[0], { revoked_at: '2026-12-09T09:00:00.000Z', revoked_reason: 'superseded' })
  link(db, { created_at: '2026-12-19T09:00:00.000Z', expires_at: '2026-12-26T09:00:00.000Z' })
  return db
}
const renewArgs = (db) => ({ user: db.usersById.get(uid(1)), clientId: 10, clientName: 'Acme Widgets Test', role: 'viewer', source: 'invite-renew', actor: null, delivery: 'email', rotate: false, restoreOnFailure: true, now })
test('renew: with our own channel off and Supabase refusing, the working link stays open', async () => {
  const key = process.env.RESEND_API_KEY
  delete process.env.RESEND_API_KEY
  try {
    for (const refused of [true, false]) {
      const db = twoLinks()
      db.auth.admin.inviteUserByEmail = async () => refused ? { data: null, error: { status: 429, message: 'rate limit' } } : { data: { user: {} }, error: null }
      const r = await deliverInvite(db, renewArgs(db))
      assert.strictEqual(r.ok, !refused)
      assert.strictEqual(!db.rows(LINKS)[1].revoked_at, refused)
    }
  } finally { if (key === undefined) delete process.env.RESEND_API_KEY; else process.env.RESEND_API_KEY = key }
})
test('renew: access withdrawn while the email is being sent stays withdrawn', async () => {
  const key = process.env.RESEND_API_KEY, realFetch = global.fetch
  process.env.RESEND_API_KEY = 'test'
  try {
    const db = twoLinks()
    db.auth.admin.inviteUserByEmail = async () => ({ data: null, error: { status: 500, message: 'x' } })
    let sends = 0
    global.fetch = async () => {
      sends++
      Object.assign(db.rows(LINKS)[2], { revoked_at: '2026-12-20T08:00:00.000Z', revoked_reason: 'revoked' })
      return { ok: false, status: 422, text: async () => 'no', json: async () => ({}) }
    }
    await deliverInvite(db, renewArgs(db))
    assert.strictEqual(sends, 1)
    assert.deepStrictEqual(db.rows(LINKS).map((x) => x.revoked_reason), ['superseded', 'superseded', 'revoked'])
  } finally { global.fetch = realFetch; if (key === undefined) delete process.env.RESEND_API_KEY; else process.env.RESEND_API_KEY = key }
})
test('renew: a link that still works sends nothing', async () => {
  const db = fresh()
  const r = await press(db, link(db, { expires_at: '2026-12-25T09:00:00.000Z' }))
  assert.deepStrictEqual([r.body, r.calls.length], [{ ok: true, sent: false }, 0])
})
test('renew: closed, used, unknown, banned, moved and admin logins get no email', async () => {
  const cases = [
    [{ revoked_at: '2026-12-02T09:00:00.000Z', revoked_reason: 'revoked' }, null, 404, 'invalid'],
    [{ revoked_at: '2026-12-02T09:00:00.000Z', revoked_reason: 'send_failed' }, null, 404, 'invalid'],
    [{ accepted_at: '2026-12-02T09:00:00.000Z' }, null, 410, 'used'],
    [{}, (db) => { db.usersById.get(uid(1)).banned_until = '2999-01-01T00:00:00Z' }, 404, 'invalid'],
    [{}, (db) => { db.usersById.delete(uid(1)) }, 404, 'invalid'],
    [{}, (db) => { db.rows('user_profiles')[0].client_id = 11 }, 404, 'invalid', true],
    [{}, (db) => { Object.assign(db.usersById.get(uid(1)), { last_sign_in_at: '2026-12-05T00:00:00Z', email_confirmed_at: '2026-12-05T00:00:00Z' }) }, 410, 'used'],
    [{}, (db) => { db.limited = 'ip' }, 429, 'rate_limited'],
    [{}, (db) => { db.limited = 'user' }, 429, 'rate_limited'],
    [{}, () => { process.env.INVITE_REDEEM_DISABLED = '1' }, 503, 'unavailable'],
    [{}, (db) => { db.rpcFaults = { affiliate_rate_check: { code: 'X', message: 'down' } } }, 503, 'unavailable'],
  ]
  for (const [extra, change, status, code, moved] of cases) {
    const db = fresh()
    const token = link(db, moved ? { client_id: 11 } : extra)
    if (change && !moved) change(db)
    const r = await press(db, token)
    assert.deepStrictEqual([r.status, r.body.code, r.calls.length], [status, code, 0], `${code} ${JSON.stringify(extra)}`)
  }
  const db = fresh()
  assert.strictEqual((await press(db, generateInviteToken())).status, 404)
  assert.strictEqual((await press(db, 'short')).status, 400)
  assert.strictEqual((await press(db, link(db), { origin: 'https://evil.example' })).status, 403)
})
test('renew: delivery answers map to their codes, and no answer shows an address', async () => {
  for (const [code, status, out] of [['already_accepted', 410, 'used'], ['email_rate_limited', 429, 'rate_limited'], ['busy', 503, 'unavailable']]) {
    const db = fresh()
    const r = await press(db, link(db), { result: { ok: false, code, message: mail(1) } })
    assert.deepStrictEqual([r.status, r.body], [status, { ok: false, code: out }])
  }
})

// email-unsubscribe
test('unsubscribe: opening changes nothing, the button and one-click both stop it', async () => {
  const db = fresh()
  const u = newUnsubscribe()
  const t = new URL(u.url).searchParams.get('t')
  db.seed('email_unsubscribe_tokens', [{ token_hash: u.hash, user_id: uid(1) }])
  const ask = (method, token) => unsubscribe({ httpMethod: method, headers: {}, queryStringParameters: { t: token }, body: 'List-Unsubscribe=One-Click' }, { supabase: db })
  let r = await ask('GET', t)
  assert.strictEqual(r.statusCode, 200); assert.match(r.body, /<form/i); assert.strictEqual(db.rows('email_optouts').length, 0)
  r = await ask('POST', t)
  assert.strictEqual(r.statusCode, 200); assert.strictEqual(db.rows('email_optouts')[0].user_id, uid(1))
  const unknown = await ask('POST', new URL(newUnsubscribe().url).searchParams.get('t'))
  assert.deepStrictEqual([unknown.statusCode, unknown.body], [200, r.body], 'the answer does not tell them apart')
  assert.strictEqual((await ask('POST', '<script>')).statusCode, 400)
  assert.strictEqual((await ask('PUT', t)).statusCode, 405)
})

;(async () => {
  for (const t of tests) {
    try { await t.fn(); say(`ok - ${t.name}`) } catch (e) { say(`FAILED - ${t.name}\n${e.stack}\n${captured.slice(-6).join('\n')}`); process.exit(1) }
  }
  const leaks = captured.filter((l) => /@example\.com|[?#=][A-Za-z0-9_-]{43}|test-resend-key/.test(l))
  if (leaks.length) { say(`FAILED - the log holds an address or a token:\n${leaks.join('\n')}`); process.exit(1) }
  say(`\nactivation_emails: ${tests.length + 1} checks passed`)
})()
