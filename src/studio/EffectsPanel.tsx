import { ArrowLeft, ArrowRight, Download, Power, Trash2 } from 'lucide-react'
import { effectCatalog, effectKinds, makeEffect, type EffectKind } from '../project/effects'
import type { Track } from '../project/model'
import { edit, exportStem, run } from '../project/session'
import { IconButton } from './controls'
import { Field } from './Inspector'

type Props = { track: Track; tracks: Track[]; select: (track: Track) => void }

export function EffectsPanel({ track, tracks, select }: Props) {
  const chain = track.effects ?? []
  function change(editTrack: (target: Track) => void, smooth = false) {
    edit((project) => {
      const target = project.tracks.find((candidate) => candidate.id === track.id)
      if (target) editTrack(target)
    }, smooth)
  }

  function move(index: number, delta: number) {
    change((target) => {
      const effects = target.effects!
      const [effect] = effects.splice(index, 1)
      effects.splice(index + delta, 0, effect)
    })
  }

  return (
    <section className="fx-panel" aria-label="Track effects">
      <div className="fx-controls">
        <label>
          <span>Track</span>
          <select
            aria-label="Effects track"
            value={track.id}
            onChange={(e) => {
              const next = tracks.find((candidate) => candidate.id === e.target.value)
              if (next) select(next)
            }}
          >
            {tracks.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {candidate.name}
              </option>
            ))}
          </select>
        </label>
        <select
          aria-label="Add effect"
          value=""
          onChange={(e) => {
            const kind = e.target.value as EffectKind
            if (kind)
              change((target) => {
                ;(target.effects ??= []).push(makeEffect(kind))
              })
          }}
        >
          <option value="" disabled>
            Add an effect
          </option>
          {effectKinds.map((kind) => (
            <option value={kind} key={kind}>
              {effectCatalog[kind].name}
            </option>
          ))}
        </select>
        <button
          className="text-btn bordered fx-stem"
          disabled={!track.clips.some((clip) => clip.kind === 'audio' || clip.notes.length)}
          onClick={() => void run('Rendering track WAV', () => exportStem(track.id))}
        >
          <Download /> Export stem
        </button>
      </div>
      {chain.length === 0 && <p className="empty">Add an effect to process this track.</p>}
      {chain.length > 0 && (
        <div className="fx-chain">
          {chain.map((effect, index) => {
            const definition = effectCatalog[effect.kind]
            const params: Record<string, number> = effect.params
            return (
              <section
                key={effect.id}
                className={'fx-card' + (effect.enabled ? '' : ' bypassed')}
                aria-label={definition.name}
              >
                <div className="fx-card-header">
                  <h3>{definition.name}</h3>
                  <div className="fx-card-actions">
                    <IconButton
                      active={effect.enabled}
                      label={'Enable ' + definition.name}
                      onClick={() =>
                        change((target) => {
                          target.effects![index].enabled = !effect.enabled
                        })
                      }
                    >
                      <Power />
                    </IconButton>
                    <IconButton
                      disabled={index === 0}
                      label={'Move ' + definition.name + ' earlier'}
                      onClick={() => move(index, -1)}
                    >
                      <ArrowLeft />
                    </IconButton>
                    <IconButton
                      disabled={index === chain.length - 1}
                      label={'Move ' + definition.name + ' later'}
                      onClick={() => move(index, 1)}
                    >
                      <ArrowRight />
                    </IconButton>
                    <IconButton
                      label={'Remove ' + definition.name}
                      onClick={() =>
                        change((target) => {
                          target.effects!.splice(index, 1)
                        })
                      }
                    >
                      <Trash2 />
                    </IconButton>
                  </div>
                </div>
                <div className="fx-params">
                  {Object.entries(definition.parameters).map(([key, field]) => (
                    <Field
                      key={key}
                      label={field.unit ? field.label + ' (' + field.unit + ')' : field.label}
                      value={params[key]}
                      min={field.min}
                      max={field.max}
                      step={String(field.step)}
                      onCommit={(value) =>
                        change((target) => {
                          const params: Record<string, number> = target.effects![index].params
                          params[key] = value
                        }, true)
                      }
                    />
                  ))}
                </div>
              </section>
            )
          })}
        </div>
      )}
    </section>
  )
}
