import { ArrowLeft, ArrowRight } from 'lucide-react'
import type { Demo } from '../project/demo-library'
import type { Project } from '../project/model'
import { Dialog } from './controls'

export function ProjectDemos({
  demos,
  close,
  back,
  create,
}: {
  demos: readonly Demo[]
  close: () => void
  back: () => void
  create: (project: Project) => void
}) {
  return (
    <Dialog title="Demo projects" className="project-starters" close={close}>
      <div className="starter-intro">
        <button className="text-btn bordered" type="button" onClick={back}>
          <ArrowLeft /> Local projects
        </button>
        <p>Open a fresh, editable copy of an original arrangement.</p>
      </div>
      <ul className="starter-list" aria-label="Available demo projects">
        {demos.map((demo, index) => (
          <li key={demo.name}>
            <button
              type="button"
              className="starter-choice"
              aria-label={'Open ' + demo.name}
              aria-describedby={`demo-style-${index} demo-meta-${index} demo-description-${index}`}
              onClick={() => create(demo.create())}
            >
              <span className="starter-style" id={`demo-style-${index}`}>
                {demo.style}
              </span>
              <strong>{demo.name}</strong>
              <span className="starter-meta" id={`demo-meta-${index}`}>
                {demo.bpm} BPM · {demo.key} · {demo.bars} bars
              </span>
              <span className="starter-description" id={`demo-description-${index}`}>
                {demo.description}
              </span>
              <ArrowRight aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  )
}
