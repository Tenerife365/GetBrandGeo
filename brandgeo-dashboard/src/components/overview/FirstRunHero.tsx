import { Card, Meter } from '../ui'
import { useCollection } from '../../lib/collectionContext'

/**
 * The Overview hero while a new account gets its first score. Progress is the
 * real number of finished questions; nothing here is estimated. No edit link
 * here: each queued check carries its own copy of the question, so an edit now
 * would file the old question's answer under the new text.
 * copy: pending bg-copy (every string below)
 */
export default function FirstRunHero({ clientId, phase, engines, site, prompts }: {
  clientId: number
  phase: 'preparing' | 'checking'
  engines: string
  site: string | null
  prompts: ReadonlyArray<{ id: number; text: string }>
}) {
  const { progress: watched } = useCollection()
  const progress = watched && watched.clientId === clientId ? watched : null
  const total = progress?.total ?? 0
  const done = progress?.done ?? 0
  const checking = phase === 'checking'
  return (
    <Card pad="feature" className="card-accent-top min-h-[280px] md:min-h-[240px]">
      <div>
        <p className="m-0 text-answer-sm md:text-answer text-ink max-w-[56ch]">
          {checking ? `Asking ${engines} the questions your buyers ask` : 'Choosing the questions your buyers ask'}
        </p>
        <p className="mt-2 mb-0 text-body text-ink-2 max-w-[64ch]">
          {checking
            ? 'Your first score appears here as soon as the answers are in. You can close this page and come back.'
            : `We are reading ${site ?? 'your website'} to pick them. This usually takes under a minute.`}
        </p>
      </div>
      {checking && total > 0 && (
        <div className="mt-5 max-w-[420px]">
          <Meter value={(100 * done) / total} label="Questions checked" valueLabel={`${done} of ${total}`} />
        </div>
      )}
      {checking && prompts.length > 0 && (
        <ol className="mt-5 mb-0 pl-5 space-y-2 text-body text-ink-2 list-decimal">
          {prompts.map(p => <li key={p.id} className="break-words">{p.text}</li>)}
        </ol>
      )}
    </Card>
  )
}
