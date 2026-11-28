import { ArrowLeft, ArrowRight } from 'lucide-react'
import { makeStarterProject, projectStarters, starterUsesRecordings } from '../project/starters'
import type { Project } from '../project/model'
import { Dialog } from './controls'

export function ProjectStarters({
  close,
  back,
  create,
}: {
  close: () => void
  back: () => void
  create: (project: Project) => void
}) {
  return (
    <Dialog title="Project starters" className="project-starters" close={close}>
      <div className="starter-intro">
        <button className="text-btn bordered" type="button" onClick={back}>
          <ArrowLeft /> Local projects
        </button>
        <p>
          Start with four editable bars in a new project. Recorded sounds download on first use.
        </p>
      </div>
      <ul className="starter-list" aria-label="Available project starters">
        {projectStarters.map((starter, index) => (
          <li key={starter.name}>
            <button
              type="button"
              className="starter-choice"
              aria-label={'Create ' + starter.name}
              aria-describedby={`starter-style-${index} starter-meta-${index} starter-description-${index}`}
              onClick={() => create(makeStarterProject(starter))}
            >
              <span className="starter-style" id={`starter-style-${index}`}>
                {starter.style}
              </span>
              <strong>{starter.name}</strong>
              <span className="starter-meta" id={`starter-meta-${index}`}>
                {starter.bpm} BPM · {starter.key} · {starter.parts.length} tracks
              </span>
              <span className="starter-description" id={`starter-description-${index}`}>
                {starter.description}
              </span>
              {starterUsesRecordings(starter) && (
                <span className="starter-recordings">Recorded instruments</span>
              )}
              <ArrowRight aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  )
}
