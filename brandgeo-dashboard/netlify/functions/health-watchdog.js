/**
 * health-watchdog.js - once a day: did the AI engines answer, and did the Search
 * Console sync run? One plain email to the founder when something is wrong, and
 * again every day until it is fixed. A good day sends nothing.
 *
 * It adds to the hourly ops digest (ops.watchdog_findings), which only speaks
 * when an engine is fully down or half broken. In December 2026 that digest
 * named the engines on 24 days and nobody acted, because it did not say what
 * was wrong or what to do. This one names the cause and the step to take.
 *
 * Called by pg_cron with x-cron-key (db/supabase-health-watchdog-2026-12-23.sql).
 *
 * OFF until HEALTH_WATCHDOG_TO holds the address. Until then, and with
 * POST { "dry_run": true }, it answers with the email it would send, and sends
 * nothing. Writes one job_runs row per real run: counts and codes, no address.
 */
const { createClient } = require('@supabase/supabase-js')
const { requireCronAuth } = require('./_cron_auth')
const { recordJobRun } = require('./_gsc_sync')
const { sendBrandedEmail, APP_URL } = require('./_email')

const JOB = 'health-watchdog'
const DAY_MS = 24 * 3600 * 1000
const MIN_RATE = 95          // percent of checks answered in 24 hours
const MIN_CHECKS = 10        // with fewer, one slow answer would raise an alarm
const BAD_RUNS = 4           // "more than 3 runs in a row" without one answer
const RUN_WINDOW_DAYS = 14
const OVERDUE_MS = 3 * 3600 * 1000
const SYNC_MAX_AGE_MS = 26 * 3600 * 1000

const ENGINES = {
  chatgpt: ['ChatGPT', 'OpenAI', 'platform.openai.com, Billing'],
  claude: ['Claude', 'Anthropic', 'console.anthropic.com, Billing'],
  gemini: ['Gemini', 'Google AI Studio', 'aistudio.google.com, Billing'],
  perplexity: ['Perplexity', 'OpenRouter', 'openrouter.ai, Credits'],
  grok: ['Grok', 'OpenRouter', 'openrouter.ai, Credits'],
  google_ai: ['Google AI Mode', 'SerpApi', 'serpapi.com, Plan'],
  ai_overview: ['Google AI Overviews', 'SerpApi', 'serpapi.com, Plan'],
}

const STEP = {
  quota_exceeded: (p, where) => `The prepaid balance at ${p} is empty or its limit is reached. Top up at ${where}.`,
  auth_error: (p) => `${p} refuses our key. Check that the key still exists and is saved in Netlify.`,
  rate_limited: (p) => `${p} says we ask too fast. The checks are asked again by themselves. If this lasts, raise the limit at ${p}.`,
  timeout: (p) => `${p} answers too slowly. The checks are asked again by themselves.`,
  server_error: (p) => `${p} has a fault on its side. The checks are asked again by themselves.`,
  network_error: (p) => `${p} could not be reached. The checks are asked again by themselves.`,
}
const stepFor = (engine, code) => {
  const [, provider, where] = ENGINES[engine] || [engine, engine, engine]
  return STEP[code] ? STEP[code](provider, where) : `${provider} gave no usable answer (${code || 'no code'}). Ask Claude to look at it.`
}
const nameOf = (engine) => (ENGINES[engine] || [engine])[0]

/** The most frequent value of a list. */
function mostFrequent(list) {
  const n = new Map()
  for (const v of list) n.set(v, (n.get(v) || 0) + 1)
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
}

async function must(query, what) {
  const { data, error, count } = await query
  if (error) throw new Error(`${what}_read_failed`)
  return { data: data || [], count: count ?? 0 }
}

/** One engine: its last 24 hours and whether its newest runs all went unanswered. */
async function readEngine(db, engine, now) {
  const since = new Date(now - DAY_MS).toISOString()
  const count = (status) => {
    let q = db.from('ai_results').select('id', { count: 'exact', head: true }).eq('llm', engine).gte('checked_at', since)
    if (status) q = q.eq('status', status)
    return must(q, 'results')
  }
  const [all, ok, recent] = await Promise.all([
    count(null), count('ok'),
    must(db.from('ai_results').select('run_id, status, error_code, checked_at').eq('llm', engine)
      .gte('checked_at', new Date(now - RUN_WINDOW_DAYS * DAY_MS).toISOString())
      .order('checked_at', { ascending: false }).limit(1000), 'results'),
  ])
  const runs = new Map()
  for (const r of recent.data) {
    if (r.run_id === null || r.run_id === undefined) continue
    const run = runs.get(r.run_id) || { answered: false }
    if (r.status === 'ok') run.answered = true
    runs.set(r.run_id, run)
  }
  let badRuns = 0
  for (const run of runs.values()) { if (run.answered) break; badRuns++ }
  return {
    engine, asked: all.count, answered: ok.count, badRuns,
    code: mostFrequent(recent.data.filter((r) => r.status === 'error').slice(0, 50).map((r) => r.error_code)),
  }
}

/** The daily Search Console sync: the trigger and the worker both ran and passed. */
async function readSync(db, now) {
  const { data: all } = await must(db.from('gsc_connections').select('status').neq('status', 'revoked').limit(1000), 'connections')
  if (all.some((c) => c.status === 'error')) return { code: 'connection_error' }
  if (all.length === 0) return null
  for (const job of ['gsc-sync', 'gsc-sync-worker']) {
    const { data } = await must(db.from('job_runs').select('ok, ran_at, detail').eq('job', job).order('ran_at', { ascending: false }).limit(1), 'job_runs')
    const last = data[0]
    if (!last || now - Date.parse(last.ran_at) > SYNC_MAX_AGE_MS) return { code: `${job}_silent` }
    if (!last.ok || last.detail?.error || Object.keys(last.detail?.errors || {}).length) return { code: `${job}_failed` }
  }
  return null
}

/** Checks that should have run by now and did not, or none at all for three days. */
async function readQueue(db, now) {
  const at = (ms) => new Date(now - ms).toISOString()
  const [overdue, recent] = await Promise.all([
    must(db.from('collection_jobs').select('id', { count: 'exact', head: true }).eq('status', 'pending').lt('scheduled_for', at(OVERDUE_MS)), 'jobs'),
    must(db.from('ai_results').select('id', { count: 'exact', head: true }).gte('checked_at', at(3 * DAY_MS)), 'results'),
  ])
  return { overdue: overdue.count, recent: recent.count }
}

/** -> { problems: [{ key, text }], rate, asked } */
function judge(engines, sync, queue = { overdue: 0, recent: 1 }) {
  const asked = engines.reduce((n, e) => n + e.asked, 0)
  const answered = engines.reduce((n, e) => n + e.answered, 0)
  // Rounded down: 94.9 percent is not 95.
  const rate = asked === 0 ? null : Math.floor((1000 * answered) / asked) / 10
  const problems = []
  for (const e of engines) {
    const stopped = e.badRuns >= BAD_RUNS
    const low = e.asked >= MIN_CHECKS && (100 * e.answered) / e.asked < MIN_RATE
    if (!stopped && !low) continue
    const what = low
      ? `${nameOf(e.engine)} answered ${e.answered} of ${e.asked} checks in the last 24 hours.`
      : `${nameOf(e.engine)} has not answered in its last ${e.badRuns} runs.`
    problems.push({ key: `${stopped ? 'stopped' : 'low'}:${e.engine}`, text: `${what} ${stepFor(e.engine, e.code)}` })
  }
  if (asked >= MIN_CHECKS && rate < MIN_RATE && problems.length === 0) {
    problems.push({ key: 'low:all', text: `${answered} of ${asked} checks were answered in the last 24 hours. No single engine explains it.` })
  }
  if (queue.overdue > 0) problems.push({ key: 'queue:overdue', text: `${queue.overdue} planned check(s) should have run more than 3 hours ago and did not. Ask Claude to look at the queue.` })
  else if (queue.recent === 0) problems.push({ key: 'queue:silent', text: 'No check has run for 3 days. Ask Claude to look at the schedule.' })
  if (sync) {
    const what = sync.code === 'connection_error' ? 'At least one Search Console connection lost its access.'
      : `The daily Search Console sync ${sync.code.endsWith('silent') ? 'did not run' : 'failed'}.`
    problems.push({ key: `gsc:${sync.code}`, text: `${what} The Google AI page shows older figures until it works again. Ask Claude to look at it.` })
  }
  return { problems, rate, asked }
}

function compose({ problems, rate, asked }) {
  return {
    subject: problems.length === 1 ? 'BrandGEO: 1 thing needs you today' : `BrandGEO: ${problems.length} things need you today`,
    heading: 'Daily check of the engines',
    paragraphs: [
      rate === null ? 'No checks ran in the last 24 hours.' : `${rate}% of ${asked} checks were answered in the last 24 hours. The goal is ${MIN_RATE}%.`,
    ],
    bullets: problems.map((p) => p.text),
    cta: { label: 'Open Platform activity', url: `${APP_URL}/platform-activity` },
    footerNote: 'You get this email once a day until the problem is gone.',
  }
}

async function run(event, deps = {}) {
  const gate = requireCronAuth(event)
  if (gate) return gate.response
  const reply = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  let body
  try { body = JSON.parse(event.body || '{}') || {} } catch { return reply(400, { error: 'bad_json' }) }

  const db = deps.db || createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY)
  const send = deps.send || sendBrandedEmail
  const now = deps.now ? deps.now() : Date.now()
  const to = (process.env.HEALTH_WATCHDOG_TO || '').trim()
  const asked = body.dry_run === true

  let result
  try {
    const [engines, sync, queue] = await Promise.all([
      Promise.all(Object.keys(ENGINES).map((e) => readEngine(db, e, now))), readSync(db, now), readQueue(db, now),
    ])
    result = judge(engines, sync, queue)
  } catch (e) {
    console.error(`[${JOB}] ${e.message}`)
    if (!asked) await recordJobRun(db, JOB, false, { error: 'read_failed' })
    return reply(500, { error: 'read_failed' })
  }

  const email = result.problems.length ? compose(result) : null
  const summary = { rate: result.rate, checks: result.asked, problems: result.problems.map((p) => p.key) }
  if (asked || !to) {
    if (!asked) await recordJobRun(db, JOB, true, { ...summary, dry_run: true })
    return reply(200, { dry_run: true, ...summary, email })
  }
  const sent = email ? await send({ ...email, to }) : null
  const failed = !!email && !(sent && sent.ok)
  if (failed) console.error(`[${JOB}] email not sent (${(sent && sent.status) || 'n/a'})`)
  // The hourly digest reads this row, so a lost email is reported there.
  await recordJobRun(db, JOB, !failed, { ...summary, sent: !!email && !failed, ...(failed ? { error: 'send_failed' } : {}) })
  return reply(200, { ...summary, sent: !!email && !failed })
}

exports.handler = (event) => run(event)
exports._run = run
exports._test = { judge, compose, readEngine, readSync, readQueue }
