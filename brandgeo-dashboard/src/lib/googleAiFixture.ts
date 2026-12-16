/**
 * googleAiFixture.ts: demo mode data for the Google AI Reality page. Small,
 * hand-written server output ("Example client", example.com pages), no real
 * client. In demo mode the page picks a state from ?state= (default "ready"):
 * ready, thin, empty, pending, delayed, access_lost, revoked, not_connected,
 * teaser, error. No network call is made.
 */
import type { GscReport, GscStatus, KpiBlock, Kpis, MappedPrompt, PageMetrics, QuadrantKey, QuadrantPage, Quadrants, TrendPoint } from './googleAiTypes'

export const FIXTURE_CLIENT_NAME = 'Example client'
export const FIXTURE_EMAIL = 'reader@example-project.iam.gserviceaccount.com'
const PROPERTY = 'https://example.com/'

export type FixtureState =
  | 'ready' | 'thin' | 'empty' | 'pending' | 'delayed' | 'access_lost' | 'revoked' | 'not_connected' | 'teaser' | 'error'

export const FIXTURE_STATES: FixtureState[] = ['ready', 'thin', 'empty', 'pending', 'delayed', 'access_lost', 'revoked', 'not_connected', 'teaser', 'error']

function isoDay(year: number, month: number, day: number): string {
  return new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10)
}

// Daily series: a gentle weekly rhythm so the chart reads as real data.
function trendFor(days: number): TrendPoint[] {
  const out: TrendPoint[] = []
  for (let i = 0; i < days; i++) {
    const date = isoDay(2026, 11, 15 + i)
    const rhythm = [0, 2, 3, 3, 2, -2, -3][i % 7]
    const web = 14 + rhythm + Math.floor(i / 4)
    const mm = 5 + (i % 3)
    const disc = 2 + (i % 2)
    const ai = web + mm + disc
    out.push({
      date,
      all: { gen_clicks: ai, overall_clicks: ai * 7 + 12 },
      web: { gen_clicks: web, overall_clicks: web * 8 + 30 },
      webMultimodal: { gen_clicks: mm, overall_clicks: mm * 6 + 4 },
      discover: { gen_clicks: disc, overall_clicks: disc * 5 + 2 },
    })
  }
  return out
}

const CURRENT: KpiBlock = {
  ai_clicks: 812, overall_clicks: 6240, ai_share_of_organic: 0.1301, ai_ctr_delta: -0.0062,
  gen_ctr: 0.0238, overall_ctr: 0.03, multimodal_discover_share: 0.3374,
  gen_clicks_by_type: { web: 538, webMultimodal: 198, discover: 76 }, synced_dates: 28, subset_violation: false,
}
const PREVIOUS: KpiBlock = {
  ai_clicks: 704, overall_clicks: 6010, ai_share_of_organic: 0.1171, ai_ctr_delta: -0.0049,
  gen_ctr: 0.0231, overall_ctr: 0.028, multimodal_discover_share: 0.3281,
  gen_clicks_by_type: { web: 473, webMultimodal: 166, discover: 65 }, synced_dates: 28, subset_violation: false,
}

function kpisFull(): Kpis {
  return {
    window: { from: '2026-11-15', to: '2026-12-12' },
    current: CURRENT,
    previous: PREVIOUS,
    enough_history: true,
    delta: {
      ai_clicks: { abs: 108, pct: 0.1534 },
      overall_clicks: { abs: 230, pct: 0.0383 },
      ai_share_of_organic: { abs: 0.013, pct: 0.111 },
      ai_ctr_delta: { abs: -0.0013, pct: null },
      multimodal_discover_share: { abs: 0.0093, pct: 0.0283 },
    },
  }
}

function kpisThin(): Kpis {
  const cur: KpiBlock = { ...CURRENT, ai_clicks: 96, overall_clicks: 790, synced_dates: 4, gen_clicks_by_type: { web: 60, webMultimodal: 28, discover: 8 } }
  const prev: KpiBlock = { ...PREVIOUS, ai_clicks: 0, overall_clicks: 0, synced_dates: 0, gen_clicks_by_type: {} }
  return { window: { from: '2026-12-09', to: '2026-12-12' }, current: cur, previous: prev, enough_history: false, delta: null }
}

function metrics(p: Partial<PageMetrics> & Pick<PageMetrics, 'gen_clicks' | 'gen_impressions'>): PageMetrics {
  const overallClicks = p.overall_clicks ?? p.gen_clicks * 5
  const overallImpr = p.overall_impressions ?? p.gen_impressions * 4
  return {
    overall_clicks: overallClicks,
    overall_impressions: overallImpr,
    gen_clicks: p.gen_clicks,
    gen_impressions: p.gen_impressions,
    overall_ctr: p.overall_ctr ?? 0.031,
    gen_ctr: p.gen_ctr ?? 0.024,
    ai_click_share: p.ai_click_share ?? 0.2,
    ai_impression_share: p.ai_impression_share ?? 0.25,
    non_ai_clicks: p.non_ai_clicks ?? overallClicks - p.gen_clicks,
    ai_ctr_delta: p.ai_ctr_delta ?? -0.007,
    subset_violation: p.subset_violation ?? false,
    gen_clicks_prev: p.gen_clicks_prev ?? Math.max(0, p.gen_clicks - 6),
    prompt_visibility: p.prompt_visibility ?? null,
    prompt_visibility_source: p.prompt_visibility_source ?? null,
    has_prompts: p.has_prompts ?? false,
    prompt_count: p.prompt_count ?? 0,
    collapsed_variants: p.collapsed_variants ?? 1,
    impressions_upper_bound: p.impressions_upper_bound ?? false,
  }
}

const P = (id: number, text: string, source: MappedPrompt['source']): MappedPrompt => ({ prompt_id: id, text, source })

function page(page_norm: string, quadrant: QuadrantKey | null, m: ReturnType<typeof metrics>, extra: Partial<QuadrantPage> = {}): QuadrantPage {
  return { page_norm, quadrant, metrics: m, suggested_prompts: null, prompts: [], ...extra }
}

function quadrantsFull(): Quadrants {
  const pages: QuadrantPage[] = [
    page('example.com/guides/pricing-explained', 'validated_winner',
      metrics({ gen_clicks: 164, gen_impressions: 5200, gen_ctr: 0.0315, overall_ctr: 0.028, ai_ctr_delta: 0.0035, ai_impression_share: 0.31, prompt_visibility: 0.62, prompt_visibility_source: 'citation_rate', has_prompts: true, prompt_count: 3, gen_clicks_prev: 131 }),
      { prompts: [P(1, 'how much does event catering cost', 'citation'), P(4, 'catering price per person', 'citation'), P(9, 'event catering quote checklist', 'manual')] }),
    page('example.com/services/corporate-lunch', 'zero_click_trap',
      metrics({ gen_clicks: 41, gen_impressions: 12800, gen_ctr: 0.0032, overall_ctr: 0.029, ai_ctr_delta: -0.0258, ai_impression_share: 0.44, prompt_visibility: 0.48, prompt_visibility_source: 'mention_rate', has_prompts: true, prompt_count: 2, gen_clicks_prev: 52, impressions_upper_bound: true, collapsed_variants: 3 }),
      { prompts: [P(2, 'corporate lunch catering for 100 people', 'citation'), P(5, 'office lunch delivery', 'suggested')] }),
    page('example.com/blog/outdoor-event-menus', 'hidden_ai_demand',
      metrics({ gen_clicks: 58, gen_impressions: 4100, gen_ctr: 0.0141, overall_ctr: 0.026, ai_ctr_delta: -0.0119, ai_impression_share: 0.38, gen_clicks_prev: 44 }),
      { suggested_prompts: ['best menu for an outdoor summer event', 'what to serve at an outdoor wedding', 'outdoor event catering ideas for 150 guests'] }),
    page('example.com/blog/dietary-options-guide', 'hidden_ai_demand',
      metrics({ gen_clicks: 33, gen_impressions: 2700, gen_ctr: 0.0122, overall_ctr: 0.025, ai_ctr_delta: -0.0128, ai_impression_share: 0.27, gen_clicks_prev: 30 }),
      { suggested_prompts: null }),
    page('example.com/services/wedding-catering', 'ai_visibility_gap',
      metrics({ gen_clicks: 12, gen_impressions: 1300, gen_ctr: 0.0092, overall_ctr: 0.034, ai_ctr_delta: -0.0248, ai_impression_share: 0.06, overall_clicks: 410, prompt_visibility: null, has_prompts: false, prompt_count: 0, gen_clicks_prev: 15 })),
    page('example.com/contact', 'ai_visibility_gap',
      metrics({ gen_clicks: 9, gen_impressions: 980, gen_ctr: 0.0092, overall_ctr: 0.05, ai_ctr_delta: -0.0408, ai_impression_share: 0.04, overall_clicks: 520, gen_clicks_prev: 8 })),
    page('example.com/', null,
      metrics({ gen_clicks: 210, gen_impressions: 9100, gen_ctr: 0.0231, overall_ctr: 0.03, ai_ctr_delta: -0.0069, ai_impression_share: 0.12, overall_clicks: 3100, prompt_visibility: 0.35, prompt_visibility_source: 'mention_rate', has_prompts: true, prompt_count: 1, gen_clicks_prev: 190 }),
      { prompts: [P(3, 'best catering company near me', 'citation')] }),
    page('example.com/menus/spring-tasting', null,
      metrics({ gen_clicks: 7, gen_impressions: 640, gen_ctr: 0.0109, overall_ctr: 0.02, ai_ctr_delta: -0.0091, ai_impression_share: 0.09, subset_violation: true, gen_clicks_prev: 5 })),
    page('example.com/about/team', null, metrics({ gen_clicks: 2, gen_impressions: 40, gen_ctr: 0.05, overall_ctr: 0.04, ai_ctr_delta: 0.01, ai_impression_share: 0.02, gen_clicks_prev: 1 })),
    page('example.com/blog/food-safety-standards', null, metrics({ gen_clicks: 3, gen_impressions: 38, gen_ctr: 0.079, overall_ctr: 0.04, ai_ctr_delta: 0.039, ai_impression_share: 0.03, gen_clicks_prev: 3 })),
  ]
  const long = 'example.com/resources/event-planning/seasonal-menu-calendar/autumn/corporate-gala-dinners-and-receptions'
  pages.push(page(long, 'validated_winner',
    metrics({ gen_clicks: 88, gen_impressions: 3300, gen_ctr: 0.0267, overall_ctr: 0.025, ai_ctr_delta: 0.0017, ai_impression_share: 0.22, prompt_visibility: 0.55, prompt_visibility_source: 'citation_rate', has_prompts: true, prompt_count: 1, gen_clicks_prev: 70 }),
    { prompts: [P(6, 'corporate gala dinner catering', 'citation')] }))
  // Enough extra low-signal pages to exercise "Show 25 more".
  for (let i = 1; i <= 30; i++) {
    pages.push(page(`example.com/archive/post-${i}`, null,
      metrics({ gen_clicks: 1 + (i % 3), gen_impressions: 20 + i, gen_ctr: 0.03, overall_ctr: 0.03, ai_ctr_delta: 0, ai_impression_share: 0.02, gen_clicks_prev: i % 3 })))
  }
  const counts = { validated_winner: 2, zero_click_trap: 1, hidden_ai_demand: 2, ai_visibility_gap: 2, none: 0 }
  counts.none = pages.length - 7
  return { as_of: '2026-12-12', counts, total_pages: pages.length, pages, truncated: false }
}

const CONN_ACTIVE = { property: PROPERTY, status: 'active' as const, last_error: null, synced_through: '2026-12-12', last_sync_at: '2026-12-15T03:12:00Z' }

export function fixtureReport(state: FixtureState): GscReport | 'load_error' {
  switch (state) {
    case 'teaser': return { allowed: false, min_plan: 'growth' }
    case 'not_connected': return { allowed: true, connected: false }
    case 'revoked': return { allowed: true, connected: false, connection: { ...CONN_ACTIVE, status: 'revoked' } }
    case 'pending': return { allowed: true, connected: true, connection: { ...CONN_ACTIVE, status: 'pending', synced_through: null, last_sync_at: null }, window: null, kpis: null, trend: [], quadrants: null }
    case 'access_lost': return { allowed: true, connected: true, connection: { ...CONN_ACTIVE, status: 'error', last_error: 'access_lost' }, window: kpisFull().window, kpis: kpisFull(), trend: trendFor(28), quadrants: quadrantsFull() }
    case 'delayed': return { allowed: true, connected: true, connection: { ...CONN_ACTIVE, last_error: 'rate_limited' }, window: kpisFull().window, kpis: kpisFull(), trend: trendFor(28), quadrants: quadrantsFull() }
    case 'thin': return { allowed: true, connected: true, connection: CONN_ACTIVE, window: kpisThin().window, kpis: kpisThin(), trend: trendFor(4), quadrants: null }
    case 'empty': return { allowed: true, connected: true, connection: CONN_ACTIVE, window: kpisFull().window, kpis: kpisFull(), trend: trendFor(28), quadrants: null }
    case 'error': return 'load_error'
    default: return { allowed: true, connected: true, connection: CONN_ACTIVE, window: kpisFull().window, kpis: kpisFull(), trend: trendFor(28), quadrants: quadrantsFull() }
  }
}

export function fixtureStatus(): GscStatus {
  return { allowed: true, min_plan: 'growth', connection: null, service_account_email: FIXTURE_EMAIL }
}

export const FIXTURE_PROPERTIES = [PROPERTY, 'sc-domain:example.com']
