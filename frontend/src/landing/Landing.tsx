import { BridgeDemo } from './BridgeDemo'
import './landing.css'

type LandingProps = {
  onLogin: () => void
  onSignup: () => void
}

export function LogoMark({ size = 30 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="lp-mark"
    >
      <path d="M2 21h28" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M5 21C9 7 23 7 27 21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <path d="M11 14.5V21M16 12.5V21M21 14.5V21" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  )
}

const STEPS = [
  {
    title: 'Add your skills',
    text: 'Fill in your profile with skills, interests and a portfolio link.',
  },
  {
    title: 'Find a project with a gap you fit',
    text: 'Browse open projects and see which required skills you already cover.',
  },
  {
    title: 'Apply with a message',
    text: 'Project owners review applications and accept or reject them.',
  },
  {
    title: 'Build together',
    text: 'Chat privately, assign tasks with due dates and track progress.',
  },
]

const INSIDE = [
  {
    title: 'Project board',
    text: 'Post an idea with the skills it needs. Review applications and accept or reject them.',
  },
  {
    title: 'Teammate search',
    text: 'Filter students by skill, department and year, then send a connection request.',
  },
  {
    title: 'Private messages',
    text: 'Chat one to one in real time. Unread counts show up in your sidebar.',
  },
  {
    title: 'Task tracker',
    text: 'Assign tasks, set due dates, update status and comment on each task.',
  },
  {
    title: 'Student profile',
    text: 'Show your skills, interests and portfolio, with a completion meter that tells you what is missing.',
  },
]

export function Landing({ onLogin, onSignup }: LandingProps) {
  return (
    <div className="lp">
      <header className="lp-hero">
        <div className="lp-wrap">
          <nav className="lp-nav" aria-label="Main">
            <a className="lp-logo" href="#top">
              <LogoMark size={36} />
              <span>SkillBridge</span>
            </a>
            <div className="lp-nav-links">
              <a href="#how">How it works</a>
              <a href="#inside">What is inside</a>
            </div>
            <div className="lp-nav-actions">
              <button type="button" className="lp-btn lp-btn--text" onClick={onLogin}>
                Log in
              </button>
              <button type="button" className="lp-btn lp-btn--amber" onClick={onSignup}>
                Create account
              </button>
            </div>
          </nav>

          <div className="lp-hero-grid" id="top">
            <h1>Find the teammate your project is missing.</h1>
            <div className="lp-hero-side">
              <p>
                List your skills, browse projects that need them, and apply. Or post your own idea
                and choose who joins.
              </p>
              <div className="lp-cta-row">
                <button type="button" className="lp-btn lp-btn--amber" onClick={onSignup}>
                  Create your profile
                </button>
                <button type="button" className="lp-btn lp-btn--ghost" onClick={onLogin}>
                  Log in
                </button>
              </div>
            </div>
          </div>

          <BridgeDemo />
        </div>
      </header>

      <main>
        <section className="lp-section" id="how">
          <div className="lp-wrap">
            <h2 className="lp-h2">From profile to first commit in four steps.</h2>
            <ol className="lp-steps">
              {STEPS.map((step, index) => (
                <li key={step.title} className="lp-step">
                  <span className="lp-step-num">{index + 1}</span>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="lp-section lp-section--tint" id="inside">
          <div className="lp-wrap">
            <h2 className="lp-h2">Everything a student team needs, in one place.</h2>
            <ul className="lp-ledger">
              {INSIDE.map((item) => (
                <li key={item.title}>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="lp-closer">
          <div className="lp-wrap lp-closer-inner">
            <h2>Your next project is missing someone. Make it you.</h2>
            <div className="lp-cta-row">
              <button type="button" className="lp-btn lp-btn--amber" onClick={onSignup}>
                Create your profile
              </button>
              <button type="button" className="lp-btn lp-btn--ghost" onClick={onLogin}>
                Log in
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-wrap lp-footer-inner">
          <a className="lp-logo" href="#top">
            <LogoMark size={24} />
            <span>SkillBridge</span>
          </a>
          <p>Built by students, for students.</p>
        </div>
      </footer>
    </div>
  )
}
