import { useMemo } from 'react'
import { ProfileDial } from './ProfileDial'
import './home.css'

export type HomeTab =
  | 'Home'
  | 'Projects'
  | 'Teammates'
  | 'Connections'
  | 'Messages'
  | 'My Work'
  | 'Profile'

type HomeStudent = {
  id: number
  full_name: string
  skills: string | null
  department: string | null
  year_of_study: string | null
  interests: string | null
  portfolio_url: string | null
}

type HomeProject = {
  id: number
  title: string
  required_skills: string
  owner_id: number
  owner_name: string
  status: string
}

type HomeMatch = {
  score: number
  matched: string[]
  related: string[]
  missing: string[]
}

type HomeApplication = {
  id: number
  project_id: number
  status: string
}

type HomeNotification = {
  id: number
  message: string
  is_read: boolean
  created_at: string | null
}

type HomeViewProps = {
  student: HomeStudent
  projects: HomeProject[]
  matches?: Record<number, HomeMatch>
  myProjectsCount: number
  myApplications: HomeApplication[]
  isLoadingApplications: boolean
  teammatesCount: number
  notifications: HomeNotification[]
  onNavigate: (tab: HomeTab) => void
  onPostProject: () => void
  onOpenNotification: (id: number) => void
}

function tokens(value: string | null | undefined): string[] {
  return (value ?? '')
    .split(/[,;/\n]+/)
    .map((item) => item.trim())
    .filter(Boolean)
}

function normalise(skill: string): string {
  return skill.toLowerCase().replace(/[^a-z0-9+#]/g, '')
}

function sameSkill(a: string, b: string): boolean {
  const x = normalise(a)
  const y = normalise(b)
  if (!x || !y) return false
  if (x === y) return true
  return x.length >= 3 && y.length >= 3 && (x.includes(y) || y.includes(x))
}

function greeting(): string {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

function shortDate(value: string | null): string {
  if (!value) return 'Recently'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Recently'
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

export function HomeView({
  student,
  projects,
  matches = {},
  myProjectsCount,
  myApplications,
  isLoadingApplications,
  teammatesCount,
  notifications,
  onNavigate,
  onPostProject,
  onOpenNotification,
}: HomeViewProps) {
  const firstName = useMemo(() => {
    const name = student.full_name.trim().split(/\s+/)[0] ?? ''
    return name.charAt(0).toUpperCase() + name.slice(1)
  }, [student.full_name])

  const mySkills = useMemo(() => tokens(student.skills), [student.skills])

  const profileSteps = [
    { label: 'Department', done: Boolean(student.department?.trim()) },
    { label: 'Year', done: Boolean(student.year_of_study?.trim()) },
    { label: 'Skills', done: Boolean(student.skills?.trim()) },
    { label: 'Interests', done: Boolean(student.interests?.trim()) },
    { label: 'Portfolio', done: Boolean(student.portfolio_url?.trim()) },
  ]
  const builtSpans = profileSteps.filter((step) => step.done).length
  const percent = Math.round((builtSpans / profileSteps.length) * 100)

  const openProjects = useMemo(
    () => projects.filter((project) => project.status === 'Open'),
    [projects],
  )

  const fits = useMemo(() => {
    return openProjects
      .filter((project) => project.owner_id !== student.id)
      .map((project) => {
        const needs = tokens(project.required_skills)
        const ai = matches[project.id]
        const flagged = needs.map((skill) => ({
          skill,
          match: ai
            ? ai.matched.includes(skill)
            : mySkills.some((mine) => sameSkill(mine, skill)),
          related: Boolean(ai?.related.some((entry) => entry.startsWith(`${skill} (`))),
        }))
        const matched = flagged.filter((item) => item.match).length
        const score = ai ? ai.score : needs.length ? Math.round((matched / needs.length) * 100) : 0
        return { project, flagged, matched, total: needs.length, score }
      })
      .sort((a, b) => b.score - a.score || b.project.id - a.project.id)
      .slice(0, 4)
  }, [openProjects, student.id, mySkills, matches])

  const projectsWithFit = fits.filter((item) => item.score > 0).length

  let subline: string
  if (mySkills.length === 0) {
    subline = 'Add your skills so projects can match you and owners can find you.'
  } else if (projectsWithFit > 0) {
    subline = `${projectsWithFit} open ${projectsWithFit === 1 ? 'project asks' : 'projects ask'} for skills you have.`
  } else {
    subline = 'No open project matches your skills yet. Check back soon or post your own.'
  }

  const titleFor = (projectId: number) =>
    projects.find((project) => project.id === projectId)?.title ?? `Project #${projectId}`

  const recent = notifications.slice(0, 5)

  return (
    <div className="hm">
      <header className="hm-head">
        <div>
          <h1>
            {greeting()}, {firstName}.
          </h1>
          <p>{subline}</p>
        </div>
        <div className="hm-actions">
          <button type="button" className="hm-btn hm-btn--solid" onClick={onPostProject}>
            Post a project
          </button>
          <button type="button" className="hm-btn" onClick={() => onNavigate('Teammates')}>
            Find teammates
          </button>
        </div>
      </header>

      <section className="hm-console hm-block" aria-label="Profile progress">
        <div className="hm-dial-wrap">
          <ProfileDial percent={percent} />
          <p className="hm-dial-caption">{percent}% complete</p>
        </div>
        <div className="hm-console-body">
          <h2>Your profile</h2>
          <p className="hm-block-sub">
            {builtSpans === profileSteps.length
              ? 'Everything is filled in. Project owners can find you by skill.'
              : 'Fill in the rest so project owners can find you.'}
          </p>
          <ul className="hm-leds">
            {profileSteps.map((step) => (
              <li key={step.label} className={step.done ? 'is-on' : ''}>
                <span className="hm-led" aria-hidden="true" />
                {step.label}
                <span className="sr-only">{step.done ? ', added' : ', missing'}</span>
              </li>
            ))}
          </ul>
          {builtSpans < profileSteps.length && (
            <button type="button" className="hm-btn" onClick={() => onNavigate('Profile')}>
              Finish profile
            </button>
          )}
        </div>
      </section>

      <section className="hm-counters" aria-label="Overview">
        <div className="hm-counter">
          <strong>{openProjects.length}</strong>
          <span>Open projects</span>
        </div>
        <div className="hm-counter">
          <strong>{teammatesCount}</strong>
          <span>Students to meet</span>
        </div>
        <div className="hm-counter">
          <strong>{myProjectsCount}</strong>
          <span>Projects you lead</span>
        </div>
        <div className="hm-counter">
          <strong>{myApplications.length}</strong>
          <span>Applications sent</span>
        </div>
      </section>

      <div className="hm-cols">
        <section className="hm-block">
          <h2>Projects that fit your skills</h2>
          <p className="hm-block-sub">
            {mySkills.length > 0
              ? 'Skills you have are filled in.'
              : 'Newest open projects. Add skills to rank them by fit.'}
          </p>
          {fits.length === 0 ? (
            <div className="hm-empty">
              <p>No open projects from other students yet.</p>
              <button type="button" className="hm-link" onClick={onPostProject}>
                Post the first one
              </button>
            </div>
          ) : (
            <ul className="hm-list">
              {fits.map(({ project, flagged, score, total }) => (
                <li key={project.id}>
                  <button type="button" className="hm-item" onClick={() => onNavigate('Projects')}>
                    <span className="hm-item-top">
                      <span className="hm-item-title">{project.title}</span>
                      {mySkills.length > 0 && total > 0 && (
                        <span className="hm-fit">{score}% match</span>
                      )}
                    </span>
                    <span className="hm-item-meta">Posted by {project.owner_name}</span>
                    <span className="hm-skillrow">
                      {flagged.map((item) => (
                        <span
                          key={item.skill}
                          className={`hm-skill ${item.match ? 'is-match' : item.related ? 'is-related' : ''}`}
                        >
                          {item.skill}
                        </span>
                      ))}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="hm-side">
          <section className="hm-block">
            <h2>Your applications</h2>
            {isLoadingApplications ? (
              <p className="hm-empty">Loading applications</p>
            ) : myApplications.length === 0 ? (
              <div className="hm-empty">
                <p>You have not applied yet. Pick a project and send a short message.</p>
                <button type="button" className="hm-link" onClick={() => onNavigate('Projects')}>
                  Browse projects
                </button>
              </div>
            ) : (
              <ul className="hm-list">
                {myApplications.slice(0, 5).map((application) => (
                  <li key={application.id} className="hm-line">
                    <span className="hm-line-title">{titleFor(application.project_id)}</span>
                    <span className={`hm-status hm-status--${application.status.toLowerCase()}`}>
                      {application.status}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="hm-block">
            <h2>Recent activity</h2>
            {recent.length === 0 ? (
              <p className="hm-empty">
                Nothing new. Updates on your applications and messages show up here.
              </p>
            ) : (
              <ul className="hm-list">
                {recent.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={`hm-item hm-item--compact ${item.is_read ? '' : 'is-unread'}`}
                      onClick={() => onOpenNotification(item.id)}
                    >
                      <span className="hm-item-title">{item.message}</span>
                      <span className="hm-item-meta">{shortDate(item.created_at)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}