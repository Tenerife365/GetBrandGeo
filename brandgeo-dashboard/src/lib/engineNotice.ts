/**
 * engineNotice.ts - the one status line of an engine whose newest check gave no
 * answer. Pure. It never names a cause (Constantin, 2026-11-30), and "Engine
 * retry scheduled" is shown only when such a check really waits in the queue.
 *
 *   retry scheduled  a follow-up check for this engine is queued
 *   degraded         some questions got no answer on the newest check
 *   paused           no question got one
 */
export interface EngineNotice {
  kind: 'retry' | 'degraded' | 'paused'
  label: string
  note: string
}

export const RETRY_LABEL = 'Engine retry scheduled'
export const DEGRADED_LABEL = 'Temporarily degraded'
export const PAUSED_LABEL = 'Paused'

/** The worker starts at 10 minutes past each hour, so a time is given in hours. */
function nextTry(at: string, now: number): string {
  const hours = Math.ceil((Date.parse(at) - now) / 3_600_000)
  if (!(hours > 1)) return 'We ask it again within about an hour.'
  return hours <= 48 ? `We ask it again in about ${hours} hours.` : `We ask it again in about ${Math.round(hours / 24)} days.`
}

export function engineNotice(input: {
  failed: number
  latest: number
  hasEarlier: boolean
  retryAt?: string | null
  now?: number
}): EngineNotice | null {
  const { failed, latest, hasEarlier, retryAt = null, now = Date.now() } = input
  if (failed <= 0 || latest <= 0) return null
  const all = failed >= latest
  const what = all
    ? 'This engine gave no answers on the last check.'
    : `This engine gave no answer to ${failed} of ${latest} questions on the last check.`
  const kept = hasEarlier ? ' Earlier results stay visible.' : ''
  if (retryAt) return { kind: 'retry', label: RETRY_LABEL, note: `${what}${kept} ${nextTry(retryAt, now)}` }
  if (!all) return { kind: 'degraded', label: DEGRADED_LABEL, note: `${what}${kept}` }
  return { kind: 'paused', label: PAUSED_LABEL, note: hasEarlier ? 'Temporarily paused. Earlier results stay visible.' : 'Temporarily paused.' }
}
