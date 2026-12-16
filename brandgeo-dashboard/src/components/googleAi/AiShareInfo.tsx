/**
 * AiShareInfo: an Info button that opens a click popover (not hover, so it works
 * on a phone) with the long form of "AI clicks are part of your Google clicks".
 * The popover positions against the nearest relative ancestor, so the header it
 * sits in must be `relative`; it spans that header's width and never overflows.
 */
import { useEffect, useRef, useState } from 'react'
import { Info } from 'lucide-react'
import { IconButton } from '../ui'

// copy: google-ai-reality-2026-12-16.md 2.3
const LABEL = 'What does AI share mean?'
const LONG = 'AI clicks are already counted inside your total Google clicks, so never add them together. Google reports days in Los Angeles time, and data arrives 2 to 3 days late.'

export default function AiShareInfo({ id }: { id: string }) {
  const [open, setOpen] = useState(false)
  const btnRef = useRef<HTMLSpanElement>(null)
  const popId = `${id}-pop`

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        btnRef.current?.querySelector('button')?.focus()
      }
    }
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node
      if (btnRef.current?.contains(t)) return
      if (document.getElementById(popId)?.contains(t)) return
      setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onDown)
    }
  }, [open, popId])

  return (
    <>
      <span ref={btnRef} className="inline-flex">
        <IconButton
          label={LABEL}
          icon={Info}
          aria-expanded={open}
          aria-controls={popId}
          onClick={() => setOpen(o => !o)}
        />
      </span>
      {open && (
        <div
          id={popId}
          role="note"
          className="absolute left-0 right-0 top-full z-20 mt-1 rounded-card border border-line bg-surface-2 p-4 text-body text-ink-2 shadow-raised md:right-auto md:max-w-[420px]"
        >
          {LONG}
        </div>
      )}
    </>
  )
}
