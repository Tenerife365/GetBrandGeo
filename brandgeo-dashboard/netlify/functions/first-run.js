/**
 * first-run.js - gives a new self-serve account its first score.
 *
 * provision-account.js creates the client and nothing else, so a new customer
 * used to land on an empty Overview and had to write prompts before seeing
 * anything. The Overview now calls this once for an account with no results:
 * it writes buyer questions for the client's own site and shows them. Nothing
 * is asked before the customer has confirmed or edited them (2026-12-23).
 *
 * Until then the questions are saved as inactive prompts of category DRAFT: the
 * first FIRST_RUN_PROMPTS are the proposal, the rest are spares to swap in. A
 * reload shows the same ones without a second paid call.
 *
 * POST { client_id }                          write or show the questions
 * POST { client_id, questions: string[] }     the customer's final wording, in
 *                                             the order shown: activate and run
 * POST { client_id, website, brand_name? }    a paid checkout creates a client
 *                                             without a website. Also corrects a
 *                                             wrong one, until something is tracked
 * POST { client_id, no_website: true }        the customer has none
 *
 * -> 200 { status, run_id?, total_jobs?, questions?, spares?, picked? }
 *   confirm      questions and spares wait for the customer. picked is set when
 *                this call wrote them: 'site' from the customer's own site,
 *                'guess' when the site could not be read. A prepaid account
 *                also gets engines, checks and cents of the run
 *   started      collection queued; run_id and total_jobs set
 *   saved        the website step is done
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
const { walletAccess, readWallet } = require('./_wallet')

const FIRST_RUN_PROMPTS = 5
const SUGGESTIONS = 8            // the questions plus the spares
const DRAFT = 'suggested'        // proposed, not confirmed
const OLD_DRAFT = 'suggested_old' // written for a website that was corrected
const MAX_OLD_DRAFTS = 3 * SUGGESTIONS
const QUESTION_MIN = 8
const QUESTION_MAX = 300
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

const confirmReply = (texts) => ({ status: 'confirm', questions: texts.slice(0, FIRST_RUN_PROMPTS), spares: texts.slice(FIRST_RUN_PROMPTS) })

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
  let v = validatePrompts(audit.texts, { brandTerms: [...known, ...brand.aliases], count: SUGGESTIONS })
  if (v.prompts.length >= FIRST_RUN_PROMPTS) return { prompts: v.prompts, names: ownNames({ domain, modelName: audit.brandName }), picked: 'site' }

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
    { brandTerms: [...known, ...brand.aliases], count: SUGGESTIONS })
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

/** What the first run of a prepaid account asks and costs, shown before it is confirmed. */
async function walletPrice(db, client, access, questions) {
  if (client.plan !== 'wallet_trial') return {}
  const { wallet } = await readWallet(db, access.accountId)
  const checks = questions * WALLET_FIRST_ENGINES.length
  return { engines: WALLET_FIRST_ENGINES, checks, ...(wallet ? { cents: checks * wallet.unit_price_cents } : {}) }
}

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

const titleCase = (s) => String(s).replace(/(^|\s)\S/g, (c) => c.toUpperCase())
const oneLine = (s, max) => String(s || '').replace(/[\u0000-\u001f\u007f\s]+/g, ' ').trim().slice(0, max)

const nameFrom = (domain) => titleCase(domain.split('.')[0].replace(/-/g, ' '))

/**
 * The website step, and its correction. Only while nothing is tracked: a client
 * with a run or a question of its own keeps its brand, and the step just closes.
 * A checkout names the client after the buyer's email domain; that placeholder,
 * or the name an earlier answer here gave, is replaced too.
 */
async function saveWebsite(db, client, body) {
  const patch = { onboarding_complete: true }
  const old = normalizeDomain(client.brand_website || '')
  const last = await latestRun(db, client.id)
  if (last.error) return { failed: 'run read failed' }
  const { data: rows, error: rErr } = await db.from('prompts').select('id, category').eq('client_id', client.id).limit(200)
  if (rErr) return { failed: 'prompt read failed' }
  const tracked = !!last.run || rows.some((r) => !isDraft(r))
  if (tracked && client.onboarding_complete) return { ok: true }
  if (!tracked && body.no_website !== true) {
    const domain = normalizeDomain(typeof body.website === 'string' ? body.website.trim() : '')
    if (!isPlausibleDomain(domain)) return { error: 'Enter a website address, for example example.com.' }
    if (isPlatformHost(domain)) return { error: 'Enter your own website, not a profile page or a mail provider.' }
    if (rows.filter((r) => r.category === OLD_DRAFT).length >= MAX_OLD_DRAFTS) return { error: 'The website was changed several times already. Write to Support to change it again.' }
    const placeholder = !client.name || isPlausibleDomain(normalizeDomain(client.name)) || (!!old && client.name === nameFrom(old))
    const given = oneLine(body.brand_name, 80)
    const name = given && (placeholder || old) ? given : placeholder ? nameFrom(domain) : client.name
    // Names taken from a website that was wrong would count somebody else's mentions.
    const aliases = [name, domain.split('.')[0], ...(old && old !== domain ? [] : client.brand_aliases || [])].map(String)
    patch.name = name
    patch.brand_website = domain
    patch.brand_aliases = aliases.filter((a, i) => aliases.findIndex((b) => b.toLowerCase() === a.toLowerCase()) === i).slice(0, MAX_ALIASES)
  }
  // Written for the old website: set aside, and the claim opened for new ones.
  if (old && patch.brand_website && patch.brand_website !== old) {
    const { error } = await db.from('prompts').update({ category: OLD_DRAFT }).eq('client_id', client.id).eq('category', DRAFT).eq('is_active', false)
    if (error) return { failed: String(error.message).slice(0, 160) }
    patch.first_run_at = null
  }
  // Not over a confirm, or over questions being written, that started meanwhile.
  let write = db.from('clients').update(patch).eq('id', client.id)
  write = client.first_run_at ? write.eq('first_run_at', client.first_run_at) : write.is('first_run_at', null)
  const { data, error } = await write.select('id')
  if (error || !data || data.length === 0) return { failed: error ? String(error.message).slice(0, 160) : 'the claim moved' }
  console.log(`[first-run] client=${client.id} website step: ${patch.brand_website ? 'saved' : 'none'}`)
  return { ok: true }
}

/** Proposed by us and never confirmed, so not a question of the customer. */
const isDraft = (p) => p.category === DRAFT || p.category === OLD_DRAFT

/** The customer's final questions. -> { texts } | { error } */
function finalQuestions(raw, expected) {
  if (!Array.isArray(raw) || raw.length !== expected) return { error: 'The questions changed. Reload the page and try again.' }
  const texts = raw.map((t) => (typeof t === 'string' ? t.replace(/[\u0000-\u001f\u007f\s]+/g, ' ').trim() : ''))
  for (let i = 0; i < texts.length; i++) {
    const n = Array.from(texts[i]).length
    if (n < QUESTION_MIN) return { error: `Question ${i + 1} is too short.` }
    if (n > QUESTION_MAX) return { error: `Question ${i + 1} is over ${QUESTION_MAX} characters.` }
    if (texts.findIndex((t) => t.toLowerCase() === texts[i].toLowerCase()) !== i) return { error: `Question ${i + 1} is there twice.` }
  }
  return { texts }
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
  const allowed = await assertClientAccess(auth, clientId)
  if (!allowed.ok) return allowed.response
  // An admin looking at an empty account must not fill it in.
  if (auth.profile.role === 'admin') return reply(200, { status: 'not_eligible' })

  const db = deps.db()
  const unavailable = (why) => { console.warn(`[first-run] client=${clientId} unavailable: ${why}`); return reply(200, { status: 'unavailable' }) }

  const { data: client, error: cErr } = await db.from('clients')
    .select('id, name, plan, category, brand_website, brand_aliases, first_run_at, onboarding_complete').eq('id', clientId).maybeSingle()
  if (cErr) return unavailable('client read failed')
  if (client && client.category !== 'research' && (body.website !== undefined || body.no_website === true)) {
    // A guest may open the brand; its website belongs to the account.
    const owner = await walletAccess(db, auth, clientId)
    if (!owner.ok) return owner.response
    const w = await saveWebsite(db, client, body)
    if (w.error) return reply(400, { error: w.error })
    if (w.failed) { console.error(`[first-run] website write failed client=${clientId}: ${w.failed}`); return reply(500, { error: 'Could not save.' }) }
    return reply(200, { status: 'saved' })
  }
  // A topped-up wallet is paid money: never spent without a confirm.
  if (!client || client.category === 'research' || client.plan === 'wallet') return reply(200, { status: 'not_eligible' })
  // An agency's guest can open the brand but may not spend the agency's credit.
  const access = client.plan === 'wallet_trial' ? await walletAccess(db, auth, clientId) : null
  if (access && !access.ok) return reply(200, { status: 'not_eligible' })

  const last = await latestRun(db, clientId)
  if (last.error) return unavailable('run read failed')
  if (last.run) {
    const { data: open, error } = await db.from('collection_jobs').select('id')
      .eq('run_id', last.run.id).is('client_config->>retry', null).in('status', ['pending', 'running']).limit(1)
    if (error) return unavailable('job read failed')
    return open && open.length
      ? reply(200, { status: 'running', run_id: last.run.id, total_jobs: last.run.total_jobs })
      : reply(200, { status: 'not_eligible' })
  }

  // Archived prompts count too: someone who removed theirs chose to.
  const { data: saved, error: pErr } = await db.from('prompts').select('id, text, category, is_active, position, created_at')
    .eq('client_id', clientId).order('position').order('id').limit(200)
  if (pErr) return unavailable('prompt read failed')
  const own = (saved || []).filter((p) => !isDraft(p))
  const hasPrompts = own.length > 0
  // Prompts the customer wrote are theirs to start. Only a set this function
  // saved itself, which carries the claim's exact time, may be queued by a retry.
  if (hasPrompts) {
    const claimed = client.first_run_at ? Date.parse(client.first_run_at) : NaN
    if (!own.every((p) => utcMs(p.created_at) === claimed)) return reply(200, { status: 'not_eligible' })
  }
  // Nobody has confirmed them yet: they wait, whatever the time since the claim.
  const waiting = hasPrompts ? [] : (saved || []).filter((p) => p.category === DRAFT)
  const drafts = waiting.length ? waiting : null
  const proposal = waiting.slice(0, FIRST_RUN_PROMPTS)
  if (drafts && body.questions === undefined) {
    return reply(200, { ...confirmReply(drafts.map((p) => p.text)), ...await walletPrice(db, client, access, proposal.length) })
  }
  if (body.questions !== undefined && !drafts) {
    // Another tab confirmed first, or the customer wrote their own meanwhile.
    return reply(200, { status: hasPrompts ? 'in_progress' : 'not_eligible' })
  }
  const final = drafts ? finalQuestions(body.questions, proposal.length) : null
  if (final && final.error) return reply(400, { error: final.error })
  // Prepaid money leaves only at the price that was on screen, or less when an
  // engine is paused.
  if (final && access) {
    const { cents } = await walletPrice(db, client, access, proposal.length)
    if (cents === undefined || body.expected_cents !== cents) return reply(400, { error: 'The price of this check changed. Reload the page to see it.' })
  }

  const domain = normalizeDomain(client.brand_website || '')
  if (!hasPrompts && !drafts && (!isPlausibleDomain(domain) || isPlatformHost(domain))) return reply(200, { status: 'not_eligible' })

  const age = client.first_run_at ? deps.now() - Date.parse(client.first_run_at) : null
  if (!drafts && age !== null && age < CLAIM_MS) return reply(200, { status: 'in_progress' })
  if (!drafts && age !== null && age < RETRY_AFTER_MS) return unavailable('waiting before a retry')

  // A confirmed set is saved even when no check may start now: the retry queues it.
  const limits = await checkCollectionLimits(db, clientId)
  if (limits.blocked && !drafts) return unavailable(`limit ${limits.reason}`)

  // Always later than the claim it replaces, or two callers could both win.
  const claimedAt = new Date(Math.max(deps.now(), client.first_run_at ? Date.parse(client.first_run_at) + 1 : 0)).toISOString()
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

  if (drafts) {
    // One statement, so the set never ends up half confirmed. The new time equals
    // the claim, which is what lets a later retry queue it. Stopped before this,
    // they are still drafts and the customer is asked again.
    const { error } = await db.from('prompts').upsert(proposal.map((p, i) => ({
      id: p.id, client_id: clientId, category: 'general', position: p.position, created_at: claimedAt,
      text: final.texts[i], is_active: true,
    })), { onConflict: 'id' })
    if (error) {
      console.error(`[first-run] confirm failed client=${clientId}: ${String(error.message).slice(0, 160)}`)
      await setClaim(client.first_run_at)
      return reply(500, { error: 'Could not save.' })
    }
    if (limits.blocked) return unavailable(`limit ${limits.reason}`)
  }

  // Active prompts here mean the customer confirmed them and an earlier attempt
  // failed to queue: only the queue step is left.
  if (!hasPrompts && !drafts) {
    let chosen
    try { chosen = await choosePrompts({ db, client, domain, deps }) } catch (e) { return giveUp(`choosing threw: ${e && e.message}`) }
    if (chosen.prompts.length < MIN_PROMPTS) return giveUp(`${chosen.prompts.length} usable questions`)

    // The customer may have added a prompt while the questions were written.
    const { data: since, error: sErr } = await db.from('prompts').select('id, category').eq('client_id', clientId).limit(200)
    if (sErr) return giveUp('prompt re-read failed')
    if ((since || []).some((p) => !isDraft(p))) { await setClaim(null); return reply(200, { status: 'not_eligible' }) }

    // Or corrected the website, which opened a new claim: these are for the old one.
    const { data: held, error: hErr } = await db.from('clients').select('id').eq('id', clientId).eq('first_run_at', claimedAt)
    if (hErr) return giveUp('claim re-read failed')
    if (!held || held.length === 0) return reply(200, { status: 'in_progress' })

    const { error: iErr } = await db.from('prompts').insert(chosen.prompts.map((text, i) => (
      { client_id: clientId, text, category: DRAFT, is_active: false, position: i + 1, created_at: claimedAt })))
    if (iErr) return giveUp(`prompt insert failed: ${String(iErr.message).slice(0, 160)}`)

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
    return reply(200, { ...confirmReply(chosen.prompts), ...await walletPrice(db, client, access, Math.min(FIRST_RUN_PROMPTS, chosen.prompts.length)), picked: chosen.picked })
  }

  const queued = await deps.enqueue(db, { clientId, force: false, trigger: 'scheduled', createdBy: auth.user.id, ...walletRun(client) })
  if (queued.skipped) {
    // The claim must keep matching the saved questions, or no retry would know
    // them. Queueing again costs nothing, so a retry may come at the next visit.
    if (!drafts) await setClaim(client.first_run_at)
    return unavailable(`queue: ${queued.reason}`)
  }
  await deps.kick()
  console.log(`[first-run] client=${clientId} run=${queued.runId} jobs=${queued.totalJobs}`)
  return reply(200, { status: 'started', run_id: queued.runId, total_jobs: queued.totalJobs })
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
