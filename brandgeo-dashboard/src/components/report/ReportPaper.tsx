/**
 * ReportPaper: the printed report, three A4 pages and a list page when there
 * are many questions. Used by /report (a client's own data) and by
 * /audit/:token/report (a prospect or a free check). Words and numbers come
 * from lib/views/reportPaper.ts. Saved through the browser's print dialog.
 */
import type { ReactNode } from 'react'
import type { AIResult } from '../../types'
import { PILLAR_LABELS, SCORE_UNIT, scoreBand } from '../../lib/scoreLabels'
import type { AiVisibilityDimensions } from '../../lib/aiVisibilityScore'
import { PILLAR_ORDER, pillarMeasured } from '../../lib/views/dashboardView'
import { shortName, shortQuestion, PAPER_APPENDIX_LIMIT, type PaperQuestion, type ReportPaperModel } from '../../lib/views/reportPaper'
import BrandLogo from '../BrandLogo'
import { Badge } from '../ui'

const TH = 'py-2 pr-3 text-left text-meta font-medium text-ink-2 border-b border-line-2 align-bottom'
const TD = 'py-1.5 pr-3 text-body text-ink border-b border-line align-top'

const longDate = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })

function Sheet({ children, page, total, brandName }: { children: ReactNode; page: number; total: number; brandName: string }) {
  return (
    <section className="report-sheet flex flex-col bg-surface rounded-card border border-line p-6 sm:p-10 mb-6 print:m-0 print:p-0 print:border-0 print:rounded-none">
      <div className="grow">{children}</div>
      <footer className="mt-8 pt-3 border-t border-line flex justify-between gap-4 text-meta text-ink-2">
        <span>Measured with BrandGEO, getbrandgeo.com</span>
        <span className="tabular-nums text-right">{brandName}, page {page} of {total}</span>
      </footer>
    </section>
  )
}

function Heading({ children, note }: { children: ReactNode; note?: string }) {
  return (
    <>
      <h2 className="m-0 text-heading text-ink break-after-avoid">{children}</h2>
      {note && <p className="m-0 mt-1 text-meta text-ink-2 break-after-avoid">{note}</p>}
    </>
  )
}

function Bar({ pct, you = true }: { pct: number; you?: boolean }) {
  return (
    <div className="h-2 rounded-full bg-surface-3 overflow-hidden" aria-hidden="true">
      <div className={`h-full rounded-full ${you ? 'bg-accent' : 'bg-neu'}`} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </div>
  )
}

function Gauge({ score }: { score: number }) {
  const r = 62
  const c = 2 * Math.PI * r
  return (
    <div className="relative w-36 h-36 shrink-0" role="img" aria-label={`${score} ${SCORE_UNIT}`}>
      <svg viewBox="0 0 144 144" className="w-full h-full -rotate-90" aria-hidden="true">
        <defs>
          <linearGradient id="reportGauge" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" style={{ stopColor: 'rgb(var(--grad-mid))' }} />
            <stop offset="100%" style={{ stopColor: 'rgb(var(--accent-strong))' }} />
          </linearGradient>
        </defs>
        <circle cx="72" cy="72" r={r} fill="none" strokeWidth="11" stroke="rgb(var(--surface-3))" />
        {score > 0 && (
          <circle cx="72" cy="72" r={r} fill="none" strokeWidth="11" strokeLinecap="round" stroke="url(#reportGauge)"
            strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(100, score) / 100)} />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center" aria-hidden="true">
        <span className="text-display-sm text-ink tabular-nums">{score}</span>
        <span className="text-meta text-ink-2">{SCORE_UNIT}</span>
      </div>
    </div>
  )
}

function QuestionTable({ rows, brandName }: { rows: PaperQuestion[]; brandName: string }) {
  return (
    <table className="mt-2 w-full border-collapse">
      <thead>
        <tr>
          <th scope="col" className={TH}>Buyer question</th>
          <th scope="col" className={`${TH} w-28`}>Names {brandName}</th>
          <th scope="col" className={`${TH} w-1/3 pr-0`}>Named without {brandName}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(q => (
          <tr key={q.id} className="break-inside-avoid">
            <td className={`${TD} break-words`}>{shortQuestion(q.text)}</td>
            <td className={`${TD} tabular-nums`}>{q.named} of {q.checked}</td>
            <td className={`${TD} pr-0 break-words`}>{q.others.length ? q.others.join(', ') : 'None found'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export default function ReportPaper({
  brandName, website, logoUrl, agency, date, scope, score, cells, model, periodLine, newestAnswer, unchecked = 0, caution = null, method = null,
}: {
  brandName: string
  website?: string | null
  logoUrl?: string | null
  /** The agency on the cover. Empty: the report stands without one. */
  agency: string
  date: Date
  scope?: string | null
  score: { aiScore: number; dimensions: AiVisibilityDimensions }
  cells: ReadonlyArray<AIResult>
  model: ReportPaperModel
  periodLine?: string | null
  newestAnswer?: string | null
  unchecked?: number
  /** What the reader must know before trusting the numbers. */
  caution?: string | null
  /** How the engines were asked, when that is not the same for every report. */
  method?: string | null
}) {
  const band = scoreBand(score.aiScore, { checked: model.checked, mentioned: model.named })
  const answered = model.engines.filter(e => e.checked > 0)
  const maxShare = Math.max(1, ...model.share.map(s => s.answers))
  const total = 3 + model.appendix.length
  // A long name would break the table heads and the footer.
  const inTable = brandName.length <= 28 ? brandName : 'the brand'
  const inFooter = shortName(brandName)
  const by = agency.trim()

  return (
    <div className="report-paper max-w-[210mm] mx-auto print:max-w-none">
      <Sheet page={1} total={total} brandName={inFooter}>
        <header className="report-cover rounded-card p-8 flex items-start gap-5">
          <BrandLogo name={brandName} website={website} logoUrl={logoUrl} sizeClass="w-14 h-14" />
          <div className="min-w-0">
            {by && <p className="m-0 mb-2 text-heading text-accent-ink break-words">{by}</p>}
            <h1 className="m-0 text-title text-ink break-words">AI Visibility Assessment for {brandName}</h1>
            <p className="m-0 mt-2 text-body text-ink-2">{longDate(date)}</p>
            {scope && <p className="m-0 mt-1 text-meta text-ink-2">{scope}</p>}
          </div>
        </header>

        <div className="mt-8 flex flex-col sm:flex-row print:flex-row items-center gap-8 break-inside-avoid">
          <div className="flex flex-col items-center gap-3">
            <Gauge score={score.aiScore} />
            <Badge tone={band.tone}>{band.label}</Badge>
          </div>
          <div className="min-w-0">
            <p className="m-0 text-meta text-ink-2">The main finding</p>
            <p className="m-0 mt-1 text-title text-ink break-words">{model.finding}</p>
            {periodLine && <p className="m-0 mt-3 text-body text-ink-2">{periodLine}</p>}
          </div>
        </div>

        <p className="m-0 mt-8 rounded-control border border-line-2 bg-surface-2 p-4 text-body text-ink-2 break-inside-avoid">{model.snapshot}</p>
        {caution && <p className="m-0 mt-3 text-body text-ink-2">{caution}</p>}

        <div className="mt-8">
          <Heading note={`From ${model.checked} ${model.checked === 1 ? 'answer' : 'answers'} by ${answered.map(e => e.label).join(', ')}.`}>What the score is made of</Heading>
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-x-8 gap-y-4">
            {PILLAR_ORDER.map(k => {
              const measured = pillarMeasured(k, cells)
              const v = score.dimensions[k]
              return (
                <div key={k} className="break-inside-avoid">
                  <div className="flex justify-between gap-3 text-body text-ink">
                    <span>{PILLAR_LABELS[k].title}</span>
                    <span className="tabular-nums">{measured ? `${v}%` : 'Not measured'}</span>
                  </div>
                  <div className="mt-1"><Bar pct={measured ? v : 0} /></div>
                  <p className="m-0 mt-1 text-meta text-ink-2">{measured ? PILLAR_LABELS[k].short : PILLAR_LABELS[k].pending}</p>
                </div>
              )
            })}
          </div>
        </div>
      </Sheet>

      <Sheet page={2} total={total} brandName={inFooter}>
        <Heading note={`The third column counts answers that leave ${inTable} out and name another company.`}>Who each AI engine names</Heading>
        <table className="mt-3 w-full border-collapse">
          <thead>
            <tr>
              <th scope="col" className={TH}>Engine</th>
              <th scope="col" className={TH}>Names {inTable}</th>
              <th scope="col" className={TH}>Names others instead</th>
              <th scope="col" className={`${TH} pr-0`}>Most named instead</th>
            </tr>
          </thead>
          <tbody>
            {model.engines.map(e => (
              <tr key={e.id} className="break-inside-avoid">
                <td className={TD}>{e.label}</td>
                {e.checked === 0
                  ? <td className={`${TD} pr-0 text-ink-2`} colSpan={3}>{e.notice ?? 'No answer in this check. Not counted.'}</td>
                  : <>
                      <td className={`${TD} tabular-nums`}>{e.named} of {e.checked}</td>
                      <td className={`${TD} tabular-nums`}>{e.instead} of {e.checked}</td>
                      <td className={`${TD} pr-0 break-words`}>{e.rival ? `${e.rival.name} (${e.rival.answers})` : 'None found'}</td>
                    </>}
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-10">
          <Heading note={`Answers that name each company, out of ${model.checked}. One answer can name several.`}>Share of voice</Heading>
          <ul className="m-0 mt-4 p-0 list-none space-y-4">
            {model.share.map(s => (
              <li key={`${s.you}-${s.name}`} className="break-inside-avoid">
                <div className="flex justify-between gap-3 text-body text-ink">
                  <span className={`min-w-0 break-words ${s.you ? 'font-semibold' : ''}`}>{s.name}</span>
                  <span className="shrink-0 tabular-nums">{s.answers} of {model.checked}</span>
                </div>
                <div className="mt-1"><Bar pct={(100 * s.answers) / maxShare} you={s.you} /></div>
              </li>
            ))}
          </ul>
        </div>

        <p className="m-0 mt-10 text-meta text-ink-2 break-inside-avoid">
          How this is measured: each question is sent to each AI engine, and software reads the answer for whether it names the brand, where, and in what tone. It can miss a company name, so a real count can be higher. Products of one company are counted under the name in the answer.
          {method && ` ${method}`}
          {unchecked > 0 && ` ${unchecked} ${unchecked === 1 ? 'question has' : 'questions have'} no answer yet and ${unchecked === 1 ? 'is' : 'are'} not counted.`}
          {newestAnswer && ` Newest answer: ${longDate(new Date(newestAnswer))}.`}
          {' '}Nobody can promise a place in an AI answer. Check again after each fix.
        </p>
      </Sheet>

      <Sheet page={3} total={total} brandName={inFooter}>
        <Heading note={total > 3 ? `The ${model.shown.length} weakest of ${model.questions.length}. The full list follows.` : undefined}>Question by question</Heading>
        <QuestionTable rows={model.shown} brandName={inTable} />

        {model.excerpts.length > 0 && (
          <div className="mt-6">
            <Heading>What the answers say</Heading>
            <div className="mt-2 space-y-3">
              {model.excerpts.map(x => (
                <figure key={`${x.engine}-${x.question}`} className="m-0 border-l-2 border-accent pl-4 break-inside-avoid">
                  <blockquote className="m-0 text-body text-ink break-words">{x.text}</blockquote>
                  <figcaption className="mt-1 text-meta text-ink-2">{x.engine}, asked "{shortQuestion(x.question)}"</figcaption>
                </figure>
              ))}
            </div>
          </div>
        )}

        {model.fixes.length > 0 && (
          <div className="mt-6">
            <Heading>What to fix first</Heading>
            <ol className="m-0 mt-2 p-0 list-none space-y-3">
              {model.fixes.map((f, i) => (
                <li key={f.title} className="flex gap-3 break-inside-avoid">
                  <span className="text-value text-accent-ink tabular-nums" aria-hidden="true">{i + 1}</span>
                  <div className="min-w-0">
                    <p className="m-0 text-body font-semibold text-ink break-words">{f.title}</p>
                    {f.why && <p className="m-0 mt-0.5 text-body text-ink break-words">{f.why}</p>}
                    <p className="m-0 mt-0.5 text-body text-ink-2 whitespace-pre-line break-words">{f.action}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        )}
      </Sheet>

      {model.appendix.map((rows, i) => (
        <Sheet key={rows[0].id} page={4 + i} total={total} brandName={inFooter}>
          <Heading>{i === 0 ? 'All questions' : 'All questions, continued'}</Heading>
          <QuestionTable rows={rows} brandName={inTable} />
          {i === model.appendix.length - 1 && model.questions.length > PAPER_APPENDIX_LIMIT && (
            <p className="m-0 mt-2 text-meta text-ink-2">And {model.questions.length - PAPER_APPENDIX_LIMIT} more in the dashboard.</p>
          )}
        </Sheet>
      ))}
    </div>
  )
}
