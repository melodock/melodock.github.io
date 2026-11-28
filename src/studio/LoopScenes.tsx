import { useState } from 'react'
import { Pencil, Play, Plus, Trash2 } from 'lucide-react'
import { sceneNameLimit, uid, type LoopScene, type LoopScenePad } from '../project/model'
import { edit } from '../project/session'
import { Dialog, IconButton } from './controls'

interface Selection {
  playing: Map<string, string>
  requested: Map<string, string>
  transitioning: boolean
}

function matches(scene: LoopScene, pads: Map<string, string>) {
  return (
    scene.pads.length === pads.size &&
    scene.pads.every(({ trackId, clipId }) => pads.get(trackId) === clipId)
  )
}

export function LoopScenes({
  scenes,
  selection,
  launch,
  status,
}: {
  scenes: readonly LoopScene[]
  selection: Selection
  launch: (scene: LoopScene) => void
  status: string
}) {
  const [draft, setDraft] = useState<{ scene?: LoopScene; name: string; pads: LoopScenePad[] }>()

  function saveScene(name: string, pads: LoopScenePad[]) {
    if (!name || !pads.length || !draft) return
    const id = draft.scene?.id ?? uid()
    edit((project) => {
      const scene = { id, name, pads }
      project.loopScenes = draft.scene
        ? project.loopScenes?.map((entry) => (entry.id === id ? scene : entry))
        : [...(project.loopScenes ?? []), scene]
    }, true)
    setDraft(undefined)
  }

  return (
    <section className="launcher-scenes" aria-label="Scenes">
      <div className="launcher-scenes-header">
        <h2>Scenes</h2>
        <span className="save-state" role="status">
          {status}
        </span>
        <button
          className="text-btn bordered"
          disabled={!selection.requested.size}
          onClick={() => {
            const names = new Set(scenes.map((scene) => scene.name))
            let number = scenes.length + 1
            while (names.has('Scene ' + number)) number++
            setDraft({
              name: 'Scene ' + number,
              pads: Array.from(selection.requested, ([trackId, clipId]) => ({ trackId, clipId })),
            })
          }}
        >
          <Plus aria-hidden="true" /> Save scene
        </button>
      </div>
      {scenes.length ? (
        <ul className="launcher-scene-list">
          {scenes.map((scene) => {
            const state =
              selection.transitioning && matches(scene, selection.requested)
                ? 'Queued'
                : matches(scene, selection.playing)
                  ? 'Playing'
                  : undefined
            return (
              <li key={scene.id} data-state={state}>
                <button
                  className="launcher-scene-trigger"
                  aria-label={'Launch scene ' + scene.name}
                  aria-description={state}
                  title={'Launch scene ' + scene.name}
                  onClick={() => launch(scene)}
                >
                  <Play aria-hidden="true" />
                  <span>{scene.name}</span>
                  {state && <small>{state}</small>}
                </button>
                <IconButton
                  label={'Edit scene ' + scene.name}
                  onClick={() => setDraft({ scene, name: scene.name, pads: scene.pads })}
                >
                  <Pencil aria-hidden="true" />
                </IconButton>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="launcher-instruction">Launch pads, then save their combination as a scene.</p>
      )}
      {draft && (
        <Dialog title={draft.scene ? 'Edit scene' : 'Save scene'} close={() => setDraft(undefined)}>
          <form
            className="launcher-scene-form"
            onSubmit={(event) => {
              event.preventDefault()
              saveScene(draft.name.trim(), draft.pads)
            }}
          >
            <label className="field">
              Scene name
              <input
                autoFocus
                required
                maxLength={sceneNameLimit}
                value={draft.name}
                onChange={(event) => setDraft({ ...draft, name: event.currentTarget.value })}
              />
            </label>
            <p>
              {draft.pads.length} {draft.pads.length === 1 ? 'track' : 'tracks'}
            </p>
            <div className="small-actions">
              <button
                type="submit"
                disabled={!draft.name.trim() || draft.name.trim() === draft.scene?.name}
              >
                {draft.scene ? 'Save name' : 'Save scene'}
              </button>
              {draft.scene && (
                <button
                  type="button"
                  onClick={() => {
                    edit((project) => {
                      project.loopScenes = project.loopScenes?.filter(
                        (scene) => scene.id !== draft.scene?.id,
                      )
                    }, true)
                    setDraft(undefined)
                  }}
                >
                  <Trash2 aria-hidden="true" /> Delete scene
                </button>
              )}
            </div>
          </form>
        </Dialog>
      )}
    </section>
  )
}
