import { useEffect, useState, type FormEvent } from 'react'
import { Eye, EyeOff, X } from 'lucide-react'
import { LogoMark } from './Landing'
import './auth.css'

type AuthPanelProps = {
  mode: 'login' | 'signup'
  message: string
  isSubmitting: boolean
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onClose: () => void
  onSwitch: (mode: 'login' | 'signup') => void
}

export function AuthPanel({
  mode,
  message,
  isSubmitting,
  onSubmit,
  onClose,
  onSwitch,
}: AuthPanelProps) {
  const [showPassword, setShowPassword] = useState(false)
  const isSignup = mode === 'signup'
  const isSuccess = message.startsWith('Welcome to SkillBridge')

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  return (
    <div className="au" role="dialog" aria-modal="true" aria-labelledby="auth-title">
      <aside className="au-side">
        <div className="au-logo">
          <LogoMark size={28} />
          <span>SkillBridge</span>
        </div>
        <div className="au-pitch">
          <p className="au-pitch-title">
            {isSignup
              ? 'Someone on campus has the skill your project needs.'
              : 'Your projects and teammates are right where you left them.'}
          </p>
          <svg className="au-art" viewBox="0 0 360 120" fill="none" aria-hidden="true">
            <path d="M0 92h360" stroke="currentColor" strokeWidth="3" />
            <path d="M24 92C90 8 270 8 336 92" stroke="currentColor" strokeWidth="2" />
            <path
              d="M70 50v42M110 33v59M150 24v68M190 22v70M230 28v64M270 40v52M310 66v26"
              stroke="currentColor"
              strokeWidth="1.5"
            />
            <circle cx="24" cy="92" r="6" fill="currentColor" />
            <circle cx="336" cy="92" r="6" className="au-art-end" />
          </svg>
        </div>
      </aside>

      <main className="au-main">
        <button type="button" className="au-close" onClick={onClose} aria-label="Close">
          <X size={20} aria-hidden="true" />
        </button>

        <div className="au-form-wrap">
          <h1 id="auth-title">{isSignup ? 'Create your account' : 'Log in to SkillBridge'}</h1>
          <p className="au-sub">
            {isSignup
              ? 'It takes a minute. You can finish your profile afterwards.'
              : 'Pick up where you left off.'}
          </p>

          <form onSubmit={onSubmit}>
            {isSignup && (
              <>
                <div className="au-field">
                  <label htmlFor="fullName">Full name</label>
                  <input
                    id="fullName"
                    name="full_name"
                    type="text"
                    autoComplete="name"
                    minLength={2}
                    maxLength={100}
                    required
                  />
                </div>
                <div className="au-field">
                  <label htmlFor="college">College</label>
                  <input
                    id="college"
                    name="college"
                    type="text"
                    autoComplete="organization"
                    minLength={2}
                    maxLength={150}
                    required
                  />
                </div>
              </>
            )}

            <div className="au-field">
              <label htmlFor="email">Email address</label>
              <input
                id="email"
                name="email"
                type="email"
                placeholder="you@college.edu"
                autoComplete="email"
                required
              />
            </div>

            <div className="au-field">
              <label htmlFor="password">Password</label>
              <div className="au-password">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={isSignup ? 'new-password' : 'current-password'}
                  minLength={8}
                  maxLength={128}
                  aria-describedby={isSignup ? 'password-hint' : undefined}
                  required
                />
                <button
                  type="button"
                  className="au-eye"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? (
                    <EyeOff size={18} aria-hidden="true" />
                  ) : (
                    <Eye size={18} aria-hidden="true" />
                  )}
                </button>
              </div>
              {isSignup && (
                <p className="au-hint" id="password-hint">
                  Use at least 8 characters.
                </p>
              )}
            </div>

            {message && (
              <p className={`au-message ${isSuccess ? 'is-success' : 'is-error'}`} role="alert">
                {message}
              </p>
            )}

            {isSuccess ? (
              <button type="button" className="au-submit" onClick={() => onSwitch('login')}>
                Continue to log in
              </button>
            ) : (
              <button type="submit" className="au-submit" disabled={isSubmitting}>
                {isSubmitting ? 'Please wait' : isSignup ? 'Create account' : 'Log in'}
              </button>
            )}
          </form>

          <p className="au-switch">
            {isSignup ? 'Already have an account?' : 'New to SkillBridge?'}{' '}
            <button type="button" onClick={() => onSwitch(isSignup ? 'login' : 'signup')}>
              {isSignup ? 'Log in' : 'Create an account'}
            </button>
          </p>
        </div>
      </main>
    </div>
  )
}
