/**
 * _engine_errors.js - what went wrong with an engine call, and whether asking
 * again can help. Pure, no I/O except the wait between two attempts.
 *
 * Every caller in _collect.js returns { errorCode, detail } where detail holds
 * "HTTP <status> <provider message>". describeFailure() turns that into one
 * record, so an empty prepaid balance (needs a person), a rate limit (wait a
 * moment) and a provider outage (wait longer) are no longer the same thing.
 *
 * Two layers use it:
 *   callWithRetries  seconds: up to 3 attempts inside one job, worker only
 *   planRetry        hours: a follow-up job for the engines still unanswered
 */

/** reason -> the ai_results.error_code it is stored as. */
const CODE_OF = {
  quota: 'quota_exceeded',
  auth: 'auth_error',
  rate_limit: 'rate_limited',
  server: 'server_error',
  network: 'network_error',
  timeout: 'timeout',
  parse: 'parse_error',
  empty: 'empty_response',
  capture: 'api_error',
  other: 'api_error',
}

/** Worth asking again within seconds. A timeout is not: it may have been billed. */
const RETRY_NOW = new Set(['rate_limit', 'server', 'network', 'parse'])

/**
 * Hours until each follow-up, per reason. A reason that is missing here is final
 * for this run: a wrong key or a refused request answers the same every time.
 * An empty balance is asked again for about four days, because it ends when
 * somebody tops up, and a refused call costs nothing.
 */
const FOLLOW_UP_HOURS = {
  rate_limit: [1.5, 6],
  server: [1.5, 6],
  network: [1.5, 6],
  parse: [1.5, 6],
  timeout: [1.5, 6],
  quota: [6, 24, 72],
  capture: [1.5],   // SerpApi says "resubmit"; each try uses a search credit
}

const RATE_WORDS = /per.?(minute|second|hour|min\b|day)|rate.?limit|too many requests|throughput|\b[rt]pm\b/i
const BALANCE_WORDS = /credit|quota|billing|balance|run out of searches|insufficient/i

/** describeFailure({ errorCode, detail }) -> { reason, code, http_status } */
function describeFailure({ errorCode, detail } = {}) {
  // Without links: Google's "quota" message links to a page called rate-limits.
  const text = String(detail || '').replace(/https?:\/\/\S+/gi, ' ')
  const m = /\bHTTP (\d{3})\b/.exec(text)
  const http = m ? Number(m[1]) : null
  const done = (reason) => ({ reason, code: CODE_OF[reason], http_status: http })

  if (errorCode === 'timeout') return done('timeout')
  if (errorCode === 'empty_response' || errorCode === 'no_response') return done('empty')
  if (errorCode === 'parse_error' || /non-JSON|Unexpected (token|end)|is not valid JSON/i.test(text)) return done(http >= 500 ? 'server' : 'parse')
  if (/hasn't been saved|resubmit your search/i.test(text)) return done('capture')
  // OpenRouter also says 402 while many calls are open at once. That passes in seconds.
  if (http === 402) return done(/in-flight/i.test(text) ? 'rate_limit' : 'quota')
  if (http === 429) {
    // OpenAI and Google answer 429 both for "slow down" and for "no money left".
    if (RATE_WORDS.test(text)) return done('rate_limit')
    return done(BALANCE_WORDS.test(text) ? 'quota' : 'rate_limit')
  }
  if (errorCode === 'quota_exceeded') return done('quota')
  if (errorCode === 'auth_error' || http === 401 || http === 403) return done('auth')
  if (http >= 500) return done('server')
  if (errorCode === 'network_error') return done('network')
  // fetch() that never got an answer: "threw fetch failed", ECONNRESET and so on.
  if (http === null && /fetch failed|ECONN|ENOTFOUND|EAI_AGAIN|socket|network|terminated/i.test(text)) return done('network')
  return done('other')
}

/** A provider that refused the call did not run it, so it costs nothing. */
const refusedUnbilled = (failure) => failure.http_status !== null && failure.http_status >= 400

const MAX_ATTEMPTS = 3
const BASE_DELAY_MS = 2000
const MAX_DELAY_MS = 10000
const MIN_ATTEMPT_MS = 8000   // less than this is not a fair attempt
// All attempts of one engine together. The worker takes no new jobs after 13
// minutes and is stopped at 15, so one job must stay under two.
const TOTAL_MS = 95000

/** 2 s, then 8 s, each up to 25% longer so parallel jobs do not return together. */
function backoffMs(attempt, random = Math.random) {
  return Math.round(Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 4 ** (attempt - 1)) * (1 + random() * 0.25))
}

/**
 * callWithRetries(attemptFn, opts) -> the last result, plus `attempts`.
 * attemptFn(timeoutMs) resolves to { text, errorCode, detail, ... } and never rejects.
 */
async function callWithRetries(attemptFn, {
  timeoutMs, maxAttempts = MAX_ATTEMPTS, totalMs = TOTAL_MS,
  now = Date.now, random = Math.random, sleep = (ms) => new Promise((r) => { setTimeout(r, ms) }),
} = {}) {
  const started = now()
  let result
  for (let attempt = 1; ; attempt++) {
    const left = totalMs - (now() - started)
    result = await attemptFn(attempt === 1 ? timeoutMs : Math.min(timeoutMs, left))
    if (!result.errorCode || attempt >= maxAttempts || !RETRY_NOW.has(describeFailure(result).reason)) return { ...result, attempts: attempt }
    const wait = backoffMs(attempt, random)
    if (totalMs - (now() - started) - wait < MIN_ATTEMPT_MS) return { ...result, attempts: attempt }
    await sleep(wait)
  }
}

/**
 * planRetry(failures, round) -> null | { engines, delayMs }
 * failures: [{ engine, reason }] of one job; round: follow-ups already done.
 * One follow-up per job: it waits as long as its most patient engine asks for.
 */
function planRetry(failures, round = 0) {
  const again = failures.filter((f) => (FOLLOW_UP_HOURS[f.reason] || []).length > round)
  if (again.length === 0) return null
  const hours = Math.max(...again.map((f) => FOLLOW_UP_HOURS[f.reason][round]))
  return { engines: again.map((f) => f.engine), delayMs: hours * 3600000 }
}

module.exports = { describeFailure, refusedUnbilled, callWithRetries, planRetry, backoffMs, FOLLOW_UP_HOURS, RETRY_NOW, TOTAL_MS }
