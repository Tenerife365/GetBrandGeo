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
 * Used when an audit is written and again when it is read, so older reports are
 * corrected without a change to any stored row.
 */
const { computeGapsAndFlags, buildResultMap } = require('./_score')

const list = (s) => new Set(s.split(',').map((x) => x.trim()))

const GROUPS = [
  { // AI assistants and AI search
    names: list('chatgpt, chat gpt, openai, openai chatgpt, chatgpt search, chatgpt plus, gpt 4, gpt 4o, gpt 5, claude, claude ai, anthropic, anthropic claude, gemini, google gemini, gemini ai, bard, perplexity, perplexity ai, copilot, microsoft copilot, bing copilot, bing chat, grok, xai, meta ai, deepseek, mistral, mistral ai, le chat, llama, google ai mode, ai mode, google ai overviews, google ai overview, ai overviews, google ai, alexa, siri'),
    unless: /chat ?bot|assistant|language model|\bllms?\b|generative ai|\bai (platform|model|search engine|company|lab|agent)|answer engine\b(?! optim)|search engine\b(?! optim)|writing|content (creation|generation)|coding|developer tool|translation|research tool/i,
  },
  { // social networks and messengers
    names: list('linkedin, facebook, instagram, tiktok, youtube, x, x twitter, twitter, reddit, pinterest, whatsapp, quora, medium, telegram, snapchat, discord, threads, substack, meta'),
    unless: /social (network|media (platform|app|network))|\bjobs?\b|recruit|hiring|career|professional network|messag|communit|video|streaming|advertis|ad platform|marketplace|forum|blog|newsletter|publishing|dating/i,
  },
  { // review sites, directories, media and analysts
    names: list('g2, g2 crowd, capterra, trustpilot, yelp, tripadvisor, trip advisor, google maps, google reviews, product hunt, getapp, software advice, clutch, clutch co, trustradius, sourceforge, wikipedia, wikidata, crunchbase, forbes, techcrunch, business insider, bloomberg, reuters, gartner, forrester, idc, yellow pages, better business bureau, bbb, glassdoor'),
    unless: /review|directory|directories|listing|travel|booking|hotel|restaurant|\bmaps?\b|navigation|media\b(?! monitor)|news|magazine|publish|encyclop|analyst|market research|compar|\bjobs?\b|recruit|employer|company data|sales intelligence|lead generation/i,
  },
  { // general tools of the search engines
    names: list('google, bing, google search, google business profile, google my business, google search console, search console, google analytics, google analytics 4, ga4, google alerts, google trends, google ads, google tag manager, looker studio, google looker studio, google data studio, bing webmaster tools, bing places'),
    unless: /analytics|\bseo\b|search (engine|console|market|advert)|advertis|\bppc\b|trend|business intelligence|dashboard|reporting|tag manage|media monitoring|\bmaps?\b|local listing/i,
  },
  { // a discipline or a standard, never a company
    names: list('generative engine optimization, generative engine optimisation, answer engine optimization, answer engine optimisation, ai engine optimization, search engine optimization, search engine optimisation, llm optimization, ai visibility, ai search, geo, aeo, seo, llmo, schema org, schema markup, structured data, knowledge graph, google knowledge graph, llms txt, e e a t, eeat'),
    unless: null,
  },
]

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

function isRival(name, audit = {}) {
  const n = plain(name)
  if (!n || isOwn(name, audit)) return false
  // "unknown (domain-name guess only)" says nothing about the business.
  const business = /^unknown/i.test(audit.category || '') ? '' : String(audit.category || '')
  return !GROUPS.some((g) => g.names.has(n) && !(g.unless && g.unless.test(business)))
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

/** A stored audit as it may be shown: answers, flags and gaps agree with each other. */
function withRivalsOnly(row) {
  if (!row || !Array.isArray(row.engine_results)) return row
  const audit = { domain: row.domain, brandName: row.brand_name, category: row.category }
  const flags = Array.isArray(row.competitor_flags) ? row.competitor_flags : []
  const clean = row.engine_results.map((r) => (r ? { ...r, competitors_mentioned: rivalsOnly(r.competitors_mentioned, audit) } : r))
  const changed = clean.some((r, i) => r && r.competitors_mentioned !== (row.engine_results[i].competitors_mentioned ?? null))
    || flags.some((f) => f && !isRival(f.competitor_name, audit))
  if (!changed) return row
  const usable = clean.filter((r) => r && r.engine)
  const { topGaps, competitorFlags } = computeGapsAndFlags(new Map(usable.map((r) => [r.prompt_id, r.prompt])), buildResultMap(usable))
  return { ...row, engine_results: clean, top_gaps: topGaps, competitor_flags: competitorFlags }
}

module.exports = { isRival, rivalsOnly, withRivalsOnly }
