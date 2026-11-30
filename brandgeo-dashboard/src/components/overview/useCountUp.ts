import { useEffect, useRef, useState } from 'react'

/**
 * Counts from 0 (or the previous value) up to target with requestAnimationFrame.
 * Under prefers-reduced-motion, or when matchMedia is missing, it returns the
 * target at once. Pure presentation: the real number is always the target.
 */
export function useCountUp(target: number, durationMs = 900): number {
  const [value, setValue] = useState(target)
  const from = useRef(0)
  const first = useRef(true)

  useEffect(() => {
    const reduce = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce || typeof requestAnimationFrame !== 'function') {
      setValue(target)
      from.current = target
      first.current = false
      return
    }
    const start = first.current ? 0 : from.current
    first.current = false
    let raf = 0
    let t0 = 0
    const step = (ts: number) => {
      if (!t0) t0 = ts
      const p = Math.min(1, (ts - t0) / durationMs)
      const eased = 1 - Math.pow(1 - p, 3)
      const next = Math.round(start + (target - start) * eased)
      from.current = next
      setValue(next)
      if (p < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [target, durationMs])

  return value
}
