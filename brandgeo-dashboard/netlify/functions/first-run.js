/**
 * first-run.js - gives a new self-serve account its first score.
 *
 * provision-account.js creates the client and nothing else, so a new customer
 * used to land on an empty Overview and had to write prompts before seeing
 * anything. The Overview now calls this once for an account with no results:
 * it picks FIRST_RUN_PROMPTS buyer questions for the client's own site, saves
 * them as normal prompts and starts the first collection.
 *
 * POST { client_id } -> 200 { status, run_id?, total_jobs?, picked? }
 *   started      collection queued; run_id and total_jobs set. picked is set when
 *                this call wrote the questions: 'site' from the customer's own
 *                site, 'guess' when the site could not be read
 *   running      a collection is already in progress; follow run_id
 *   in_progress  another request is choosing the questions right now
 *   not_eligible nothing to do: the account has its own prompts or results, the
 *                caller is an admin, or it is a research workspace
 *   unavailable  could not do it now; the page falls back to "Add a prompt"
 *
 * Spend is bounded by: one claim per client (clients.first_run_at, a compare
 * and swap, so two tabs cannot both seed), a retry at most every RETRY_AFTER_MS
 * after a failure, checkCollectionLimits before any paid call, and one
 * gpt-4o-mini call per attempt at most. The run goes through the normal queue on the plan's engines.
 * It is recorded as 'scheduled', so it does not use up the customer's own
 * manual check (checkCollectionCooldown counts manual runs only).
 *
 * The client's website is customer input. It is read through safeFetch, which
 * refuses private addresses on every redirect hop.
 */
const { randomUUID } = require('crypto')
const { createClient } = require('@supabase/supabase-js')
const { requireAuth, assertClientAccess, parseClientId, checkCollectionLimits } = require('./_auth')
const { enqueueClientCollection, triggerWorker, COUNTRY_NAMES } = require('./_enqueue')
const { fetchHomepageSignalAbortable, generateClientPrompts, sanitizeRecoveredBrandName } = require('./_prospect_prompts')
const { validatePrompts, deriveBrand } = require('./_explee_rules')
const { languageOf } = require('./_prompt_language')
const { isPlausibleDomain, normalizeDomain } = require('./_prospect_guard')
const { safeFetch } = require('./_logo_detect')
const { walletAccess } = require('./_wallet')

const FIRST_RUN_PROMPTS = 5
const MIN_PROMPTS = 3            // fewer usable questions than this is not a score
const CLAIM_MS = 40 * 1000       // longer than the 26 s function limit
const RETRY_AFTER_MS = 10 * 60 * 1000
const WORK_BUDGET_MS = 18 * 1000 // homepage plus question writing
const HOMEPAGE_MS = 5 * 1000      // the whole read: DNS, redirects and body
const MAX_ALIASES = 10

// These pages say what the platform does, not what the customer does.
const PLATFORM_HOSTS = [
  'linkedin.com', 'instagram.com', 'facebook.com', 'x.com', 'twitter.com', 'tiktok.com', 'youtube.com',
  'threads.net', 'threads.com', 'pinterest.com', 'linktr.ee', 'github.com', 'behance.net', 'dribbble.com', 'about.me',
  't.me', 'wa.me', 'bsky.app', 'google.com',
  'gmail.com', 'googlemail.com', 'outlook.com', 'hotmail.com', 'live.com', 'yahoo.com', 'icloud.com', 'proton.me',
  'protonmail.com', 'gmx.com', 'gmx.net', 'aol.com', 'mail.com',
]
// name.wordpress.com is a customer's site; wordpress.com itself is not.
const BUILDER_HOSTS = new Set(['wordpress.com', 'blogspot.com', 'wixsite.com', 'medium.com', 'substack.com', 'carrd.co', 'notion.site', 'webflow.io', 'myshopify.com'])
const isPlatformHost = (d) => BUILDER_HOSTS.has(d) || PLATFORM_HOSTS.some((h) => d === h || d.endsWith(`.${h}`))

// The country of a site on a national domain, so its questions are about buyers
// there (_prompt_language.js picks the language). Two-letter endings sold as generic names
// (.io, .ai, .co) are not in this list.
const GENERIC_CC = new Set(['io', 'ai', 'co', 'me', 'tv', 'ly', 'gg', 'fm', 'so', 'to', 'sh', 'ws', 'cc', 'am', 'ag', 'gl', 'is'])
function countryOf(domain) {
  const tld = domain.split('.').pop()
  if (tld.length !== 2 || GENERIC_CC.has(tld)) return null
  return COUNTRY_NAMES[tld === 'uk' ? 'GB' : tld.toUpperCase()] || null
}

const bare = (s) => String(s || '').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

/** True when the name, or its leading whole words, spell the domain's own label. */
function spellsDomain(name, domain) {
  const root = bare(domain.split('.')[0])
  const short = root.replace(/^(get|go|try|use|my|the|join)/, '')
  const targets = [root, short].filter((t) => t.length >= 3)
  let joined = ''
  for (const w of String(name || '').split(/[^\p{L}\p{N}\p{M}]+/u)) {
    joined += bare(w)
    if (targets.includes(joined)) return true
  }
  return false
}

const GENERIC_WORDS = new Set(['blog', 'shop', 'store', 'online', 'website', 'web', 'site', 'home', 'homepage', 'page', 'welcome', 'official', 'my', 'our', 'the', 'new', 'untitled', 'company', 'business', 'portfolio', 'magazin'])

/**
 * ownNames(...) -> names safe to store as the customer's own. A wrong one counts
 * another company's mentions in their score. A name from the model is kept only
 * when it spells the domain; one the site declares may differ from the domain,
 * but then it needs two words and more than generic ones.
 */
function ownNames({ domain, modelName, siteName }) {
  const declared = sanitizeRecoveredBrandName(siteName)
  const words = String(declared || '').toLowerCase().split(/\s+/).filter(Boolean)
  const declaredOk = !!declared && (spellsDomain(declared, domain) || (words.length > 1 && words.some((w) => !GENERIC_WORDS.has(w))))
  return [declaredOk ? declared : null, spellsDomain(modelName, domain) ? String(modelName).trim() : null].filter(Boolean)
}

/** created_at has no time zone in production; it is UTC. */
const utcMs = (v) => Date.parse(/(Z|[+-]\d\d(:?\d\d)?)$/i.test(String(v)) ? String(v) : `${v}Z`)

/** Questions the free check already asked for this site, oldest audit that has some. */
async function auditPrompts(db, domain) {
  try {
    const { data, error } = await db.from('prospect_audits')
      .select('id, generated_prompts, brand_name').eq('domain', domain)
      .order('id', { ascending: true }).limit(10)
    const row = error ? null : (data || []).find((r) => Array.isArray(r.generated_prompts) && r.generated_prompts.length > 0)
    if (!row) return { texts: [], brandName: null }
    return { texts: row.generated_prompts.map((p) => p && p.text), brandName: row.brand_name || null }
  } catch { return { texts: [], brandName: null } }
}

/**
 * choosePrompts(...) -> { prompts, names, picked }
 * The free check's questions come first, so the first score answers the ones
 * the visitor already saw; the rest are written from the homepage.
 */
async function choosePrompts({ db, client, domain, deps }) {
  const started = deps.now()
  const left = () => WORK_BUDGET_MS - (deps.now() - started)
  const known = [client.name, ...(client.brand_aliases || []), domain.split('.')[0]].filter(Boolean)

  const audit = await auditPrompts(db, domain)
  let brand = deriveBrand({ brandDomain: domain, companyName: null, llmBrandName: audit.brandName, ogSiteName: null })
  let v = validatePrompts(audit.texts, { brandTerms: [...known, ...brand.aliases], count: FIRST_RUN_PROMPTS })
  if (v.ok) return { prompts: v.prompts, names: ownNames({ domain, modelName: audit.brandName }), picked: 'site' }

  const homepage = await within(deps.readHomepage(domain, HOMEPAGE_MS), Math.min(HOMEPAGE_MS, left()))
  const ms = Math.min(12000, left())
  const gen = ms > 2000
    ? await deps.writePrompts(domain, { count: FIRST_RUN_PROMPTS, countryName: countryOf(domain), language: languageOf(domain), companyName: client.name, homepage, timeoutMs: ms })
    : { error: 'no_time' }
  const llmName = (gen && gen.brandName) || audit.brandName || null
  const site = homepage && homepage.ogSiteName
  brand = deriveBrand({ brandDomain: domain, companyName: null, llmBrandName: llmName, ogSiteName: site })
  if (gen.error) console.warn(`[first-run] question writing failed client=${client.id}: ${gen.error}`)
  v = validatePrompts([...audit.texts, ...(Array.isArray(gen.prompts) ? gen.prompts : [])],
    { brandTerms: [...known, ...brand.aliases], count: FIRST_RUN_PROMPTS })
  return {
    prompts: v.prompts,
    names: ownNames({ domain, modelName: llmName, siteName: site }),
    picked: homepage && homepage.signal ? 'site' : 'guess',
  }
}

/** An account on free credit spends it on the two engines most buyers use. */
const WALLET_FIRST_ENGINES = ['chatgpt', 'gemini']
const walletRun = (client) => (client.plan === 'wallet_trial'
  ? { wallet: { requestKey: randomUUID(), expectedCents: null }, activeEngines: WALLET_FIRST_ENGINES } : {})

/** The promise's value, or null when it fails or outlives ms. */
async function within(promise, ms) {
  let timer
  const late = new Promise((resolve) => { timer = setTimeout(() => resolve(null), Math.max(0, ms)) })
  try { return await Promise.race([promise, late]) } catch { return null } finally { clearTimeout(timer) }
}

async function latestRun(db, clientId) {
  const { data, error } = await db.from('collection_runs').select('id, total_jobs')
    .eq('client_id', clientId).order('id', { ascending: false }).limit(1)
  if (error) return { error }
  return { run: (data && data[0]) || null }
}

async function run(event, deps) {
  const auth = await requireAuth(event)
  if (auth.response) return auth.response
  const reply = (statusCode, obj) => ({ statusCode, headers: auth.headers, body: JSON.stringify(obj) })
  if (event.httpMethod !== 'POST') return reply(405, { error: 'Method not allowed' })

  let body
  try { body = JSON.parse(event.body || '{}') } catch { return reply(400, { error: 'Invalid JSON' }) }
  const clientId = body && typeof body === 'object' ? parseClientId(body.client_id) : null
  if (clientId === null) return reply(400, { error: 'Invalid client_id' })
  const access = await assertClientAccess(auth, clientId)
  if (!access.ok) return access.response
  // An admin looking at an empty account must not fill it in.
  if (auth.profile.role === 'admin') return reply(200, { status: 'not_eligible' })

  const db = deps.db()
  const unavailable = (why) => { console.warn(`[first-run] client=${clientId} unavailable: ${why}`); return reply(200, { status: 'unavailable' }) }

  const { data: client, error: cErr } = await db.from('clients')
    .select('id, name, plan, category, brand_website, brand_aliases, first_run_at').eq('id', clientId).maybeSingle()
  if (cErr) return unavailable('client read failed')
  // A topped-up wallet is paid money: never spent without a confirm.
  if (!client || client.category === 'research' || client.plan === 'wallet') return reply(200, { status: 'not_eligible' })
  // An agency's guest can open the brand but may not spend the agency's credit.
  if (client.plan === 'wallet_trial' && !(await walletAccess(db, auth, clientId)).ok) return reply(200, { status: 'not_eligible' })

  const last = await latestRun(db, clientId)
  if (last.error) return unavailable('run read failed')
  if (last.run) {
    const { data: open, error } = await db.from('collection_jobs').select('id')
      .eq('run_id', last.run.id).in('status', ['pending', 'running']).limit(1)
    if (error) return unavailable('job read failed')
    return open && open.length
      ? reply(200, { status: 'running', run_id: last.run.id, total_jobs: last.run.total_jobs })
      : reply(200, { status: 'not_eligible' })
  }

  // Archived prompts count too: someone who removed theirs chose to.
  const { data: own, error: pErr } = await db.from('prompts').select('id, created_at').eq('client_id', clientId).limit(FIRST_RUN_PROMPTS + 1)
  if (pErr) return unavailable('prompt read failed')
  const hasPrompts = (own || []).length > 0
  // Prompts the customer wrote are theirs to start. Only a set this function
  // saved itself, which carries the claim's exact time, may be queued by a retry.
  if (hasPrompts) {
    const claimed = client.first_run_at ? Date.parse(client.first_run_at) : NaN
    if (!own.every((p) => utcMs(p.created_at) === claimed)) return reply(200, { status: 'not_eligible' })
  }

  const domain = normalizeDomain(client.brand_website || '')
  if (!hasPrompts && (!isPlausibleDomain(domain) || isPlatformHost(domain))) return reply(200, { status: 'not_eligible' })

  const age = client.first_run_at ? deps.now() - Date.parse(client.first_run_at) : null
  if (age !== null && age < CLAIM_MS) return reply(200, { status: 'in_progress' })
  if (age !== null && age < RETRY_AFTER_MS) return unavailable('waiting before a retry')

  const limits = await checkCollectionLimits(db, clientId)
  if (limits.blocked) return unavailable(`limit ${limits.reason}`)

  const claimedAt = new Date(deps.now()).toISOString()
  let claim = db.from('clients').update({ first_run_at: claimedAt }).eq('id', clientId)
  claim = client.first_run_at ? claim.eq('first_run_at', client.first_run_at) : claim.is('first_run_at', null)
  const { data: won, error: wErr } = await claim.select('id')
  if (wErr) return unavailable('claim failed')
  if (!won || won.length === 0) return reply(200, { status: 'in_progress' })
  // Ends the claim early, so nobody is told work is going on when it is not.
  const setClaim = async (value) => {
    const { error } = await db.from('clients').update({ first_run_at: value }).eq('id', clientId).eq('first_run_at', claimedAt)
    if (error) console.warn(`[first-run] claim update failed client=${clientId}: ${String(error.message).slice(0, 160)}`)
  }
  const giveUp = async (why) => { await setClaim(new Date(Date.parse(claimedAt) - CLAIM_MS).toISOString()); return unavailable(why) }

  // hasPrompts here means an earlier attempt saved the questions and then
  // failed to queue them: only the queue step is left.
  let picked
  if (!hasPrompts) {
    let chosen
    try { chosen = await choosePrompts({ db, client, domain, deps }) } catch (e) { return giveUp(`choosing threw: ${e && e.message}`) }
    if (chosen.prompts.length < MIN_PROMPTS) return giveUp(`${chosen.prompts.length} usable questions`)

    // The customer may have added a prompt while the questions were written.
    const { data: since, error: sErr } = await db.from('prompts').select('id').eq('client_id', clientId).limit(1)
    if (sErr) return giveUp('prompt re-read failed')
    if ((since || []).length > 0) { await setClaim(null); return reply(200, { status: 'not_eligible' }) }

    const { error: iErr } = await db.from('prompts').insert(chosen.prompts.map((text, i) => (
      { client_id: clientId, text, category: 'general', is_active: true, position: i + 1, created_at: claimedAt })))
    if (iErr) return giveUp(`prompt insert failed: ${String(iErr.message).slice(0, 160)}`)

    picked = chosen.picked

    // The site's own spelling of its name, so a real mention is not missed.
    // Read again: the customer may have edited the list meanwhile.
    const { data: fresh } = chosen.names.length ? await db.from('clients').select('brand_aliases').eq('id', clientId).maybeSingle() : { data: null }
    const have = ((fresh && fresh.brand_aliases) || []).map(String)
    const lower = new Set(have.map((a) => a.toLowerCase()))
    const extra = chosen.names.filter((a, i) => !lower.has(a.toLowerCase()) && chosen.names.findIndex((b) => b.toLowerCase() === a.toLowerCase()) === i)
    if (fresh && extra.length > 0) {
      const { error: aErr } = await db.from('clients').update({ brand_aliases: [...have, ...extra].slice(0, MAX_ALIASES) }).eq('id', clientId)
      if (aErr) console.warn(`[first-run] alias update failed client=${clientId}: ${String(aErr.message).slice(0, 160)}`)
    }
  }

  const queued = await deps.enqueue(db, { clientId, force: false, trigger: 'scheduled', createdBy: auth.user.id, ...walletRun(client) })
  if (queued.skipped) {
    // The claim must keep matching the saved questions, or no retry would know
    // them. Queueing again costs nothing, so a retry may come at the next visit.
    if (hasPrompts) await setClaim(client.first_run_at)
    return unavailable(`queue: ${queued.reason}`)
  }
  await deps.kick()
  console.log(`[first-run] client=${clientId} run=${queued.runId} jobs=${queued.totalJobs}`)
  return reply(200, { status: 'started', run_id: queued.runId, total_jobs: queued.totalJobs, ...(picked ? { picked } : {}) })
}

// fetchHomepageSignalAbortable asks for https, then http; safeFetch answers
// only https and never throws, so a refusal reads as "not ok".
// A site that forwards to a profile page is not read, and one that forwards to
// another domain may describe the business but not name it.
async function safeHomepage(domain, ms, fetchPage = safeFetch) {
  let landed = domain
  const homepage = await fetchHomepageSignalAbortable(domain, {
    fetchImpl: async (url) => {
      if (!url.startsWith('https://') || ms <= 0) return { ok: false, text: async () => '' }
      const r = await fetchPage(url, { timeoutMs: ms, maxBytes: 500000, truncate: true, accept: 'text/html' })
      landed = normalizeDomain(r.url || url)
      return { ok: !!r.ok && !isPlatformHost(landed), text: async () => (r.buf ? r.buf.toString('utf8') : '') }
    },
  })
  const same = landed === domain || landed.endsWith(`.${domain}`) || landed.split('.')[0] === domain.split('.')[0]
  return homepage && !same ? { ...homepage, ogSiteName: null } : homepage
}
const writePrompts = (domain, { timeoutMs, ...opts }) => generateClientPrompts(domain, {
  ...opts, fetchImpl: (url, init) => fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) }),
})

const LIVE = {
  db: () => createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY),
  now: () => Date.now(),
  readHomepage: safeHomepage,
  writePrompts,
  enqueue: enqueueClientCollection,
  kick: triggerWorker,
}

exports.handler = (event) => run(event, LIVE)
exports._run = (event, deps = {}) => run(event, { ...LIVE, ...deps })
exports._test = { countryOf, isPlatformHost, ownNames, safeHomepage, HOMEPAGE_MS, CLAIM_MS, RETRY_AFTER_MS, FIRST_RUN_PROMPTS }
