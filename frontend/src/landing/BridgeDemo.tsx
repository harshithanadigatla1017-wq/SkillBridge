import { useState } from 'react'
import { Check } from 'lucide-react'

const SKILLS = ['React', 'Node.js', 'Python', 'SQL', 'Figma', 'Machine learning']

const PROJECTS = [
  { title: 'Campus event finder', needs: ['React', 'Node.js', 'SQL'] },
  { title: 'Study planner with reminders', needs: ['Python', 'Machine learning', 'Figma'] },
  { title: 'Hackathon team matcher', needs: ['React', 'Python', 'SQL', 'Figma'] },
]

export function BridgeDemo() {
  const [have, setHave] = useState<string[]>(['React', 'Node.js'])

  const toggle = (skill: string) =>
    setHave((current) =>
      current.includes(skill) ? current.filter((item) => item !== skill) : [...current, skill],
    )

  return (
    <div className="bd">
      <div className="bd-head">
        <div>
          <h2 className="bd-title">Try it. Tick the skills you have.</h2>
          <p className="bd-lede">
            Every project is a bridge. Your skills build it, and the gaps stay open.
          </p>
        </div>
        <div className="bd-chips" role="group" aria-label="Your skills">
          {SKILLS.map((skill) => {
            const on = have.includes(skill)
            return (
              <button
                key={skill}
                type="button"
                className="bd-chip"
                aria-pressed={on}
                onClick={() => toggle(skill)}
              >
                {on && <Check size={15} strokeWidth={3} aria-hidden="true" />}
                {skill}
              </button>
            )
          })}
        </div>
      </div>

      <ul className="bd-list">
        {PROJECTS.map((project) => {
          const built = project.needs.filter((skill) => have.includes(skill))
          const gaps = project.needs.filter((skill) => !have.includes(skill))
          const complete = gaps.length === 0
          return (
            <li key={project.title} className="bd-row" data-complete={complete}>
              <div className="bd-row-head">
                <h3>{project.title}</h3>
                <p className="bd-count">
                  {complete
                    ? 'All skills covered'
                    : `${built.length} of ${project.needs.length} skills`}
                </p>
              </div>
              <div className="bd-span">
                <span className="bd-end">You</span>
                {project.needs.map((skill) => (
                  <span
                    key={skill}
                    className={`bd-seg ${have.includes(skill) ? 'is-built' : 'is-gap'}`}
                  >
                    <span className="bd-seg-label">{skill}</span>
                  </span>
                ))}
                <span className="bd-end">Project</span>
              </div>
              <p className="bd-note">
                {complete
                  ? 'You cover everything this project asks for. Apply and start building.'
                  : `Still open: ${gaps.join(', ')}. Another student may cover it.`}
              </p>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
