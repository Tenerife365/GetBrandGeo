/** GoogleAiTeaser: read-only teaser below the plan. No numbers, no sample chart. */
import { Link } from 'react-router-dom'
import { Badge, Card, buttonClasses } from '../ui'
import { gscPlanLabel } from '../../lib/gscPlan'
import { isWalletPlan } from '../../lib/planConfig'
import { useClient } from '../../lib/clientContext'
import { QUADRANT_KEYS } from '../../lib/googleAiTypes'
import { QUADRANT_META } from './QuadrantTable'

export default function GoogleAiTeaser({ minPlan }: { minPlan: string }) {
  const plan = gscPlanLabel(minPlan)
  const onWallet = isWalletPlan(useClient().activeClient?.plan)
  return (
    <div className="space-y-4">
      <Card pad="feature">
        <h2 className="m-0 text-heading text-ink">See what Google&apos;s AI features do for your clicks</h2>
        <p className="m-0 mt-2 max-w-[72ch] text-body text-ink-2">
          Google AI Reality shows how many of your Google clicks come from Google&apos;s AI features, and which pages to fix first. {onWallet ? 'It opens with your first top-up.' : 'It is part of Growth and above.'}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {!onWallet && <Badge tone="accent">{`${plan} and above`}</Badge>}
          <Link to="/account" className={buttonClasses('primary', 'md')}>{onWallet ? 'See your balance' : `Upgrade to ${plan}`}</Link>
        </div>
      </Card>
      <h3 className="m-0 text-body font-semibold text-ink">The four page groups you get</h3>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {QUADRANT_KEYS.map(k => {
          const m = QUADRANT_META[k]
          const Icon = m.icon
          return (
            <Card key={k} pad="compact">
              <div className="flex items-center gap-2 text-body font-semibold text-ink"><Icon size={16} aria-hidden="true" />{m.name}</div>
              <p className="m-0 mt-2 text-body text-ink-2">{m.explain}</p>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
