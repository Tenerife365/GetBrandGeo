import { Link, useLocation } from 'react-router-dom'
import { useI18n } from '../lib/i18nContext'

/** One menu item, two pages: Mentions and Sentiment are tabs of each other. */
export default function MentionsTabs() {
  const { t } = useI18n()
  const { pathname } = useLocation()
  const tabs = [
    { to: '/mentions', label: t.nav_mentions },
    { to: '/sentiment', label: t.nav_sentiment },
  ]
  return (
    <nav aria-label={t.nav_mentionsSentiment} className="mb-4 md:mb-6 flex gap-5 border-b border-line">
      {tabs.map(({ to, label }) => {
        const on = pathname === to
        return (
          <Link key={to} to={to} aria-current={on ? 'page' : undefined}
            className={`-mb-px inline-flex items-center min-h-[44px] md:min-h-[36px] border-b-2 text-body transition-colors duration-[180ms] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ink rounded-t-badge ${
              on ? 'border-accent-ink text-ink font-semibold' : 'border-transparent text-ink-2 hover:text-ink'
            }`}>
            {label}
          </Link>
        )
      })}
    </nav>
  )
}
