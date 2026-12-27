/**
 * _not_rivals.js - names in an answer that are not companies a buyer could pick
 * instead of the audited brand: AI assistants, social networks, review sites and
 * media, general Google and Bing tools, the names of the discipline itself, and
 * the brand's own names.
 *
 * _competitor_filter.js (a model) decides first. It keeps the whole list when it
 * cannot answer, and on 27 Dec 2026 a report said "ChatGPT named ChatGPT instead
 * of you". This is the fixed rule behind it. Exact names only, so "Google Cloud"
 * or "LinkedIn Learning" is not touched. A group stays when the audited brand is
 * in that business itself: LinkedIn is a real rival of a job board.
 *
 * Used when an audit is read, so older reports are corrected without a change to
 * any stored row, and a name removed by mistake is not lost.
 */
const { computeGapsAndFlags, buildResultMap } = require('./_score')
const { dedupeKey } = require('./_analysis')

const list = (s) => new Set(s.split(',').map((x) => x.trim()))

const GROUPS = [
  { // AI assistants and AI search
    names: list('chatgpt, chat gpt, openai, openai chatgpt, chatgpt search, chatgpt plus, gpt 4, gpt 4o, gpt 5, claude, claude ai, anthropic, anthropic claude, gemini, google gemini, gemini ai, bard, perplexity, perplexity ai, copilot, microsoft copilot, bing copilot, bing chat, grok, xai, meta ai, deepseek, mistral, mistral ai, le chat, llama, google ai mode, ai mode, google ai overviews, google ai overview, ai overviews, google ai, alexa, siri'),
    unless: /chat ?bot|\b(ai|virtual|personal|voice|writing|coding|meeting) assistants?\b(?! (service|agenc))|language model|\bllms?\b|generative ai|\bai (platform|model|search engine|company|lab|agent|tool|app|software|writer|writing|image|video|note|meeting|customer|support|translat)|writing|grammar|copywrit|paraphras|content (creation|generation)|image generat|\bcoding\b(?! and billing)|code editor|developer tool|translation|transcri|note.?taking|meeting notes|customer (support|service) software|research tool|crypto|personal finance|budgeting|smart (home|speaker)|voice/i,
  },
  { // social networks and messengers
    names: list('linkedin, facebook, instagram, tiktok, youtube, x, x twitter, twitter, reddit, pinterest, whatsapp, quora, medium, telegram, snapchat, discord, threads, substack, meta'),
    unless: /social (network|media (platform|app|network))|\bjob (board|site|search|portal|platform)|recruit|hiring|career|professional network|messag|\b(team|business|video) chat|collaboration|\bcommunity (platform|software|app)|video (platform|hosting|sharing|stream)|streaming|\bad(vertising)? platform|marketplace|\bforums?\b|blog|newsletter|email marketing|publishing|\bdating\b|\b(vr|ar|xr)\b|virtual reality|headset|smart glasses/i,
  },
  { // review sites, directories, media and analysts
    names: list('g2, g2 crowd, capterra, trustpilot, yelp, tripadvisor, trip advisor, google maps, google reviews, product hunt, getapp, software advice, clutch, clutch co, trustradius, sourceforge, wikipedia, wikidata, crunchbase, forbes, techcrunch, business insider, bloomberg, reuters, gartner, forrester, idc, yellow pages, better business bureau, bbb, glassdoor'),
    unless: /\breviews?\b|reputation|\bdirector(y|ies)\b|\blistings?\b|travel (site|website|platform|app|guide|plan|book)|(hotel|restaurant|travel|table) (booking|reservation|discovery)|\bmaps?\b|navigation|\bnews\b|magazine|media (company|outlet|group|publisher)|publish|encyclop|analyst|market (research|data|intelligence)|financial (data|news|information)|price comparison|software comparison|\bjob (board|site|search|portal|platform)|recruit|employer|company data|sales intelligence|lead generation|advisory|consult|\bcars?\b|\bauto(motive)?\b|vehicle/i,
  },
  { // general tools of the search engines
    names: list('google, bing, google search, google business profile, google my business, google search console, search console, google analytics, google analytics 4, ga4, google alerts, google trends, google ads, google tag manager, looker studio, google looker studio, google data studio, bing webmaster tools, bing places'),
    unless: /analytics|\bseo (tool|software|platform)|search engine(?! optim)|search console|search advertising platform|\bad(vertising)? platform|\bppc (tool|software|platform)|trend (data|analysis|research|tool)|business intelligence|dashboard|data visuali[sz]ation|reporting (tool|software|platform)|tag manage|media monitoring|\bmaps?\b|local listing|website monitoring/i,
  },
  { // a discipline or a standard, never a company
    names: list('generative engine optimization, generative engine optimisation, answer engine optimization, answer engine optimisation, ai engine optimization, search engine optimization, search engine optimisation, llm optimization, ai visibility, ai search, geo, aeo, seo, llmo, schema org, schema markup, structured data, knowledge graph, google knowledge graph, llms txt, e e a t, eeat'),
    unless: null,
  },
]

/**
 * A business that sells its work, not a product: it uses these tools and is
 * listed on these sites. "Social media marketing agency" does not compete with
 * LinkedIn. "Hotel booking platform" is a product, so its group may stay.
 */
const LOCAL_OR_SERVICE = /agenc|clinic|dent(al|ist)|medical|hotel|restaurant|caf[e\u00e9]|catering|bank\b|law firm|lawyer|attorney|salon|school|\b(store|shop|boutique|venue|studio|freelanc)/i
const PRODUCT = /platform|software|\bapps?\b|\btools?\b|website|\bsite\b|portal|marketplace|director/i

/** One company under its spellings: "Otterly.AI" and "Otterly AI", "Peec" and "Peec AI". Products keep their own name. */
const nameKey = (name) => dedupeKey(String(name || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').trim().replace(/[\s.]ai$/i, '')) || String(name || '').trim().toLowerCase()

/** "ChatGPT (OpenAI)", "G2.com" and "Google Gemini:" as the lists write them. */
const plain = (name) => String(name || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/\([^)]*\)/g, ' ').replace(/\.com\b/g, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

const joined = (s) => plain(s).replace(/ /g, '')

/** True for the brand itself, by its name, its domain or the first part of the domain. */
function isOwn(name, { domain, brandName }) {
  const n = joined(name)
  const host = String(domain || '').toLowerCase().replace(/^www\./, '')
  const own = [brandName, host, host.split('.')[0]].map((x) => String(x || '').normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '').toLowerCase())
  return n.length > 1 && own.some((o) => o.length > 1 && (o === n || o === String(name).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')))
}

const parts = (name) => String(name || '').split(/\s*\/\s*/).filter(Boolean)

function isRival(name, audit = {}) {
  if (!plain(name) || isOwn(name, audit)) return false
  // "unknown (domain-name guess only)" says nothing about the business.
  const business = /^unknown/i.test(audit.category || '') ? '' : String(audit.category || '')
  const mayStay = !(LOCAL_OR_SERVICE.test(business) && !PRODUCT.test(business))
  const listed = (n) => GROUPS.some((g) => g.names.has(plain(n)) && !(mayStay && g.unless && g.unless.test(business)))
  // "Facebook/Instagram" is two of them. "X/Y" with one real company stays.
  return !(listed(name) || parts(name).every(listed))
}

/** The stored competitors of one answer, without the names above. Same text or null. */
function rivalsOnly(stored, audit) {
  if (typeof stored !== 'string') return stored ?? null
  let names
  try { names = JSON.parse(stored) } catch { return stored }
  if (!Array.isArray(names)) return stored
  const kept = names.filter((c) => c && isRival(c.name, audit))
  return kept.length === names.length ? stored : kept.length ? JSON.stringify(kept) : null
}

/** The most used spelling of each company in the audit. */
function spellings(rows) {
  const by = new Map()
  for (const r of rows) for (const { name } of parse(r && r.competitors_mentioned)) {
    const forms = by.get(nameKey(name)) || new Map()
    by.set(nameKey(name), forms.set(name, (forms.get(name) || 0) + 1))
  }
  return new Map([...by].map(([k, forms]) => [k, [...forms].sort((x, y) => y[1] - x[1] || y[0].length - x[0].length)[0][0]]))
}

function parse(stored) {
  try { const v = JSON.parse(stored || '[]'); return Array.isArray(v) ? v.filter((c) => c && typeof c.name === 'string') : [] } catch { return [] }
}

function oneSpelling(stored, names) {
  if (typeof stored !== 'string') return stored ?? null
  const seen = new Set()
  const list = parse(stored)
  if (!list.length) return stored
  if (list.every((c) => (names.get(nameKey(c.name)) || c.name) === c.name) && new Set(list.map((c) => nameKey(c.name))).size === list.length) return stored
  const out = list.map((c) => ({ ...c, name: names.get(nameKey(c.name)) || c.name })).filter((c) => !seen.has(nameKey(c.name)) && seen.add(nameKey(c.name)))
  return JSON.stringify(out)
}

/**
 * A stored audit as it may be shown: other companies only, one spelling each, and
 * the flags and gaps worked out from the same lists. The row keeps every name, so
 * a better rule also corrects older reports.
 */
function withRivalsOnly(row) {
  if (!row || !Array.isArray(row.engine_results)) return row
  const audit = { domain: row.domain, brandName: row.brand_name, category: row.category }
  const rivals = row.engine_results.map((r) => (r ? { ...r, competitors_mentioned: rivalsOnly(r.competitors_mentioned, audit) } : r))
  const names = spellings(rivals)
  const clean = rivals.map((r) => (r ? { ...r, competitors_mentioned: oneSpelling(r.competitors_mentioned, names) } : r))
  const flags = Array.isArray(row.competitor_flags) ? row.competitor_flags : []
  if (clean.every((r, i) => !r || r.competitors_mentioned === (row.engine_results[i].competitors_mentioned ?? null))
    && flags.every((f) => !f || isRival(f.competitor_name, audit))) return row
  const usable = clean.filter((r) => r && r.engine && r.prompt_id !== undefined)
  // An old or partly read row keeps what it has, less the names that are no rivals.
  if (usable.length < clean.length || !usable.length) {
    const ok = (n) => !n || isRival(n, audit)
    return { ...row, engine_results: clean,
      competitor_flags: Array.isArray(row.competitor_flags) ? row.competitor_flags.filter((f) => f && ok(f.competitor_name)) : row.competitor_flags,
      top_gaps: Array.isArray(row.top_gaps) ? row.top_gaps.filter((g) => g && ok(g.competitor_named)) : row.top_gaps }
  }
  const { topGaps, competitorFlags } = computeGapsAndFlags(new Map(usable.map((r) => [r.prompt_id, r.prompt])), buildResultMap(usable))
  return { ...row, engine_results: clean, top_gaps: topGaps, competitor_flags: competitorFlags }
}

module.exports = { isRival, rivalsOnly, withRivalsOnly, nameKey }
