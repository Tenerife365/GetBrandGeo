import { useState, useEffect } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { AlertCircle, Loader2, CheckCircle } from 'lucide-react'
import { supabase, isDemoMode } from '../lib/supabase'
import SocialAuthButtons from '../components/SocialAuthButtons'
import BrandGeoMark from '../components/BrandGeoLogo'
import { humanizeError } from '../lib/errors'
import { safeOauthNext } from '../lib/oauthNext'

type Mode = 'login' | 'forgot' | 'sent'

// Unauthenticated shell, so the wordmark links to the marketing site, NOT to "/",
// which is gated and would bounce straight back here. Before this the only way off
// the sign-in screen was the browser back button.
function BrandGeoLogo() {
  return (
    <BrandGeoMark
      size="xl"
      href="https://getbrandgeo.com"
      ariaLabel="BrandGEO: go to getbrandgeo.com"
    />
  )
}

export default function Login() {
  const navigate = useNavigate()
  // `next` is honoured ONLY when it is an /oauth/authorize? path (no open redirect).
  const nextPath = safeOauthNext(new URLSearchParams(window.location.search).get('next'))
  const [mode, setMode] = useState<Mode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  // Tab title (F-title, dashboard-visual-system.md style): a visitor with
  // several BrandGEO tabs open should be able to tell them apart. Restored
  // on unmount so a page that mounts Login only briefly (e.g. a redirect
  // bounce) does not leave a stale title behind on whatever renders next.
  useEffect(() => {
    document.title = 'Sign in · BrandGEO'
    return () => { document.title = 'BrandGEO Dashboard' }
  }, [])

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    if (isDemoMode) { setTimeout(() => { navigate('/') }, 600); return }
    const { error: err } = await supabase.auth.signInWithPassword({ email, password })
    setLoading(false)
    if (err) setError(humanizeError(err, 'Could not sign in. Please try again.'))
    else navigate(nextPath ?? '/')
  }

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    const { error: err } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: 'https://app.getbrandgeo.com/reset-password',
    })
    setLoading(false)
    if (err) setError(humanizeError(err, 'Could not send the reset link. Please try again.'))
    else setMode('sent')
  }

  const ic = 'w-full bg-dark-700 border border-dark-600 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500 transition'
  const bc = 'w-full bg-accent-strong hover:bg-accent-strong-hover disabled:opacity-60 disabled:cursor-not-allowed text-on-accent font-medium py-2.5 rounded-lg text-sm transition-colors flex items-center justify-center gap-2'

  return (
    <div className="min-h-screen bg-dark-900 flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="flex items-center justify-center mb-8"><BrandGeoLogo /></div>
        <div className="bg-dark-800 border border-dark-700 rounded-card p-card-feature">

          {mode === 'sent' && (
            <div className="text-center">
              <CheckCircle className="mx-auto mb-3 text-emerald-400" size={36} />
              <h1 className="text-lg font-semibold text-white mb-2">Check your inbox</h1>
              <p className="text-sm text-slate-400 mb-6">Reset link sent to <strong className="text-slate-300">{email}</strong>.</p>
              <button onClick={() => { setMode('login'); setError('') }} className="text-sm text-brand-400 hover:text-brand-300 transition-colors">Back to sign in</button>
            </div>
          )}

          {mode === 'forgot' && (
            <div>
              <h1 className="text-lg font-semibold text-white mb-1">Reset password</h1>
              <p className="text-sm text-slate-400 mb-6">Enter your email to receive a reset link.</p>
              <form onSubmit={handleForgot} className="space-y-4">
                <div>
                  <label htmlFor="login-reset-email" className="block text-xs text-slate-400 mb-1.5 font-medium">Email</label>
                  <input id="login-reset-email" autoComplete="email" type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="you@company.com" className={ic} />
                </div>
                {error && <div className="flex items-center gap-2 text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2"><AlertCircle size={14} /> {error}</div>}
                <button type="submit" disabled={loading} className={bc}>{loading && <Loader2 size={16} className="animate-spin" />}{loading ? 'Sending...' : 'Send reset link'}</button>
                <button type="button" onClick={() => { setMode('login'); setError('') }} className="w-full text-sm text-slate-500 hover:text-slate-300 transition-colors text-center">Back to sign in</button>
              </form>
            </div>
          )}

          {mode === 'login' && (
            <div>
              <h1 className="text-lg font-semibold text-white mb-1">Sign in</h1>
              <p className="text-sm text-slate-400 mb-6">Sign in to your BrandGEO dashboard</p>
              {isDemoMode && <div className="mb-4 p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg text-xs text-amber-400">Demo mode</div>}
              {!isDemoMode && (
                <>
                  <SocialAuthButtons onError={setError} next={nextPath} />
                  <div className="flex items-center gap-3 my-5">
                    <div className="h-px flex-1 bg-dark-600" />
                    <span className="text-xs text-slate-600">or</span>
                    <div className="h-px flex-1 bg-dark-600" />
                  </div>
                </>
              )}
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label htmlFor="login-email" className="block text-xs text-slate-400 mb-1.5 font-medium">Email</label>
                  <input id="login-email" autoComplete="email" type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="you@company.com" className={ic} />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="login-password" className="block text-xs text-slate-400 font-medium">Password</label>
                    <button type="button" onClick={() => { setMode('forgot'); setError('') }} className="inline-flex min-h-6 items-center text-xs text-brand-400 hover:text-brand-300 transition-colors">Forgot password?</button>
                  </div>
                  <input id="login-password" autoComplete="current-password" type="password" required value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" className={ic} />
                </div>
                {error && <div className="flex items-center gap-2 text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2"><AlertCircle size={14} /> {error}</div>}
                <button type="submit" disabled={loading} className={bc}>{loading && <Loader2 size={16} className="animate-spin" />}{loading ? 'Signing in...' : 'Sign in'}</button>
              </form>
            </div>
          )}

        </div>
        <p className="text-center text-xs text-slate-500 mt-4">
          Don't have an account?{' '}
          <Link to="/signup" className="text-brand-400 hover:text-brand-300 transition-colors">Sign up free</Link>
        </p>
        <p className="text-center text-xs text-slate-600 mt-3">
          © BrandGEO ·{' '}
          <a href="https://getbrandgeo.com/terms.html" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 text-slate-500 hover:text-slate-400">Terms</a>
          {' '}·{' '}
          <a href="https://getbrandgeo.com/privacy.html" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 text-slate-500 hover:text-slate-400">Privacy Policy</a>
        </p>
      </div>
    </div>
  )
}
