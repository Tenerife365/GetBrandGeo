import { useLayoutEffect, useRef, useState, type TextareaHTMLAttributes } from 'react'
import { Shuffle } from 'lucide-react'
import { Button, Card } from '../ui'
import type { FirstQuestionSet } from '../../lib/useFirstRun'
import { checksLabel, formatCents } from '../../lib/wallet'

/** A text field as tall as its text, so a long question is never cut on a phone. */
function GrowingText(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const fit = () => {
      const el = ref.current
      if (!el) return
      el.style.height = 'auto'
      el.style.height = `${el.scrollHeight + 2}px`
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [props.value])
  return <textarea ref={ref} rows={1} {...props} />
}

/**
 * The step before a new brand's first check: the proposed questions, each one
 * editable in place or swapped for another suggestion in one click. Swapping
 * moves the old wording to the back of the line, so nothing is lost.
 * copy: pending bg-copy (every string below)
 */
export default function FirstQuestions({ proposal, engines, site, onChangeSite, onConfirm }: {
  proposal: FirstQuestionSet
  engines: string
  site: string | null
  onChangeSite: () => void
  /** Resolves to a sentence when the questions were not taken. */
  onConfirm: (questions: string[], cents?: number) => Promise<string | null>
}) {
  const [texts, setTexts] = useState(proposal.questions)
  const [spares, setSpares] = useState(proposal.spares)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const submitRef = useRef<HTMLButtonElement>(null)
  const edit = (i: number, text: string) => { setError(null); setTexts(t => t.map((v, j) => (j === i ? text : v))) }
  const swap = (i: number) => {
    const [next, ...rest] = spares
    if (!next) return
    const old = texts[i].trim()
    setSpares(old ? [...rest, old] : rest)
    edit(i, next)
  }
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError(null)
    const problem = await onConfirm(texts.map(t => t.trim()), proposal.cents)
    setError(problem)
    setBusy(false)
    // The fields were locked while saving; put the keyboard back where it was.
    if (problem) requestAnimationFrame(() => submitRef.current?.focus())
  }
  return (
    <Card pad="feature" className="card-accent-top">
      <form onSubmit={submit}>
        <h2 className="m-0 text-answer-sm md:text-answer text-ink max-w-[56ch]">Are these the questions your buyers ask?</h2>
        <p className="mt-2 mb-0 text-body text-ink-2 max-w-[64ch]">
          {proposal.picked === 'guess'
            ? `We could not read your website, so these are a first guess. Edit any of them, then we ask ${engines}.`
            : `We wrote them for your website. Edit any of them, then we ask ${engines}.`}
        </p>
        {site && (
          <p className="mt-1 mb-0 flex flex-wrap items-center gap-x-1 text-meta text-ink-3">
            <span className="break-all">{site}</span>
            <Button variant="ghost" size="sm" onClick={onChangeSite} disabled={busy}>Wrong website?</Button>
          </p>
        )}
        <ol className="mt-5 mb-0 p-0 list-none space-y-2">
          {texts.map((text, i) => (
            <li key={i} className="flex items-start gap-2">
              <span className="w-5 shrink-0 pt-2 max-md:pt-3 text-body tabular-nums text-ink-3" aria-hidden="true">{i + 1}</span>
              <GrowingText
                value={text}
                onChange={e => edit(i, e.target.value.replace(/\n/g, ' '))}
                maxLength={300}
                disabled={busy}
                aria-label={`Question ${i + 1}`}
                className="min-w-0 flex-1 resize-none overflow-hidden rounded-control border border-edge bg-surface px-3 py-1.5 max-md:py-2.5 max-md:text-[16px] text-body text-ink focus:border-accent disabled:opacity-60"
              />
              {spares.length > 0 && (
                <Button variant="ghost" icon={Shuffle} onClick={() => swap(i)} disabled={busy} aria-label={`Swap question ${i + 1} for another one`} title="Swap for another one" className="max-md:min-w-[44px]" />
              )}
            </li>
          ))}
        </ol>
        <p role="alert" className="m-0 mt-3 text-body text-neg empty:hidden">{error}</p>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button ref={submitRef} type="submit" variant="primary" loading={busy}>Run my first check</Button>
          <span className="text-meta text-ink-3">
            {proposal.cents !== undefined && proposal.checks ? `This is ${checksLabel(proposal.checks)}, ${formatCents(proposal.cents)} of your balance. ` : ''}
            You can change the questions any time in Prompts.
          </span>
        </div>
      </form>
    </Card>
  )
}
