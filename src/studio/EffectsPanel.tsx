import { useState, type CSSProperties } from 'react'
import { effectsWorkletUnavailable } from '../audio/effects'
import { ArrowDown, ArrowUp, Download, Layers, Plus, Power, Trash2, Waves } from 'lucide-react'
import { effectCatalog, makeEffect, type EffectKind, type TrackEffect } from '../project/effects'
import type { Track } from '../project/model'
import { edit, engine, snapshot } from '../project/session'
import { Dialog, Field, IconButton } from './controls'
import type { EffectBrowser } from './EffectBrowser'
import { ParametricEq, type EqTransport } from './ParametricEq'
import { BeatRemapEditor, HalfSpeedControls, halfSpeedChoices } from './RhythmEffectEditor'

type Props = {
  track: Track
  tracks: Track[]
  select: (track: Track) => void
  exportTrack: (trackId: string) => void
  transport: EqTransport
}

type BrowserMode = 'effects' | 'presets' | 'stage'

type Parameter = { label: string; unit: string; min: number; max: number; step: number }
function EffectParameter({
  field,
  value,
  preview,
  commit,
  cancel,
}: {
  field: Parameter
  value: number
  preview: (value: number) => void
  commit: (value: number) => void
  cancel: () => void
}) {
  const [draft, setDraft] = useState<number>()
  const label = field.unit ? `${field.label} (${field.unit})` : field.label
  function finish() {
    if (draft === undefined) return
    if (draft !== value) commit(draft)
    else cancel()
    setDraft(undefined)
  }
  return (
    <div
      className="fx-parameter"
      style={
        {
          '--amount': `${(100 * ((draft ?? value) - field.min)) / (field.max - field.min)}%`,
        } as CSSProperties
      }
    >
      <Field
        label={label}
        value={draft ?? value}
        min={field.min}
        max={field.max}
        step={String(field.step)}
        onCommit={commit}
      />
      <input
        className="fx-slider"
        aria-label={`${label} slider`}
        aria-valuetext={Number((draft ?? value).toFixed(2)) + (field.unit ? ` ${field.unit}` : '')}
        type="range"
        min={field.min}
        max={field.max}
        step={field.step}
        value={draft ?? value}
        onChange={(event) => {
          setDraft(event.currentTarget.valueAsNumber)
          preview(event.currentTarget.valueAsNumber)
        }}
        onPointerUp={finish}
        onKeyUp={finish}
        onBlur={finish}
        onPointerCancel={() => {
          cancel()
          setDraft(undefined)
        }}
      />
    </div>
  )
}

export function EffectsPanel({ track, tracks, select, exportTrack, transport }: Props) {
  const [selected, setSelected] = useState('')
  const [browser, setBrowser] = useState<BrowserMode>()
  const [Browser, setBrowserComponent] = useState<typeof EffectBrowser>()
  const [browserError, setBrowserError] = useState(false)
  const chain = track.effects ?? []
  const effect = chain.find((stage) => stage.id === selected) ?? chain[0]
  const index = chain.indexOf(effect)
  const definition = effect ? effectCatalog[effect.kind] : undefined
  const bypassed = track.effectsBypassed ?? false
  const workletUnavailable = effectsWorkletUnavailable(engine.context)

  async function openBrowser(mode: BrowserMode) {
    setBrowser(mode)
    setBrowserError(false)
    if (Browser) return
    try {
      const { EffectBrowser } = await import('./EffectBrowser')
      setBrowserComponent(() => EffectBrowser)
    } catch {
      setBrowserError(true)
    }
  }

  function change(editTrack: (target: Track) => void, smooth = false) {
    edit((project) => {
      const target = project.tracks.find((candidate) => candidate.id === track.id)
      if (target) editTrack(target)
    }, smooth)
  }

  function move(delta: number) {
    change((target) => {
      const effects = target.effects!
      const [stage] = effects.splice(index, 1)
      effects.splice(index + delta, 0, stage)
    })
  }

  function updateEffect(id: string, update: (stage: TrackEffect) => TrackEffect, commit: boolean) {
    const stages = (target: Track) =>
      target.effects?.map((stage) => (stage.id === id ? update(stage) : stage))
    if (commit) {
      change((target) => {
        target.effects = stages(target)
      }, true)
    } else if (engine.playing && !bypassed) {
      const project = snapshot().project
      engine.mix({
        ...project,
        tracks: project.tracks.map((candidate) =>
          candidate.id === track.id ? { ...candidate, effects: stages(candidate) } : candidate,
        ),
      })
    }
  }

  function parameter(id: string, key: string, value: number, commit: boolean) {
    updateEffect(
      id,
      (stage) => {
        const next = structuredClone(stage)
        Object.assign(next.params, { [key]: value })
        return next
      },
      commit,
    )
  }

  function add(kind: EffectKind) {
    const stage = makeEffect(kind)
    change((target) => {
      ;(target.effects ??= []).push(stage)
    })
    setSelected(stage.id)
    setBrowser(undefined)
  }

  function apply(effects: TrackEffect[]) {
    change((target) => {
      target.effects = effects
      delete target.effectsBypassed
    })
    setSelected(effects[0].id)
    setBrowser(undefined)
  }

  function applyStage(preset: TrackEffect) {
    if (!effect || effect.kind !== preset.kind) return
    updateEffect(
      effect.id,
      (stage) => {
        const next = { ...preset, id: stage.id, enabled: stage.enabled }
        if (next.kind === 'compressor' && stage.kind === 'compressor' && stage.sidechainTrackId)
          next.sidechainTrackId = stage.sidechainTrackId
        return next
      },
      true,
    )
    setBrowser(undefined)
  }

  function setSidechain(effectId: string, sourceId: string) {
    change((target) => {
      const stage = target.effects?.find(({ id }) => id === effectId)
      if (stage?.kind !== 'compressor') return
      if (sourceId) stage.sidechainTrackId = sourceId
      else delete stage.sidechainTrackId
    })
  }

  return (
    <section className="fx-panel" aria-label="Track effects">
      <div className="fx-controls">
        <label>
          <span style={{ backgroundColor: track.color }} aria-hidden="true" />
          <select
            aria-label="Effects track"
            value={track.id}
            onChange={(event) => {
              const next = tracks.find((candidate) => candidate.id === event.currentTarget.value)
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
        <button
          className="text-btn bordered fx-add"
          type="button"
          onClick={() => void openBrowser('effects')}
        >
          <Plus aria-hidden="true" /> Add effect
        </button>
        <button
          className="text-btn bordered"
          type="button"
          aria-haspopup="dialog"
          onClick={() => void openBrowser('presets')}
        >
          <Layers aria-hidden="true" /> Presets
        </button>
        <button
          className="text-btn bordered fx-bypass"
          type="button"
          aria-pressed={bypassed}
          disabled={!chain.length}
          onClick={() =>
            change((target) => {
              if (bypassed) delete target.effectsBypassed
              else target.effectsBypassed = true
            })
          }
        >
          <Power aria-hidden="true" /> Bypass chain
        </button>
        <button
          className="text-btn bordered fx-stem"
          type="button"
          disabled={!track.clips.some((clip) => clip.kind === 'audio' || clip.notes.length)}
          aria-haspopup="dialog"
          onClick={() => exportTrack(track.id)}
        >
          <Download aria-hidden="true" /> Export stem
        </button>
      </div>
      {effect && definition ? (
        <div className="fx-workspace" data-bypassed={bypassed || undefined}>
          <div className="fx-rack">
            <div className="fx-order">
              <span>Signal chain</span>
              <span>
                {bypassed
                  ? 'Bypassed'
                  : `${chain.filter((stage) => stage.enabled).length}/${chain.length} active`}
              </span>
            </div>
            <ol className="fx-chain" aria-label="Effects chain">
              {chain.map((stage) => (
                <li
                  key={stage.id}
                  data-active={stage.enabled || undefined}
                  data-selected={stage.id === effect.id || undefined}
                >
                  <button
                    type="button"
                    aria-pressed={stage.id === effect.id}
                    onClick={() => setSelected(stage.id)}
                  >
                    {effectCatalog[stage.kind].name}
                  </button>
                  <IconButton
                    active={stage.enabled}
                    label={'Enable ' + effectCatalog[stage.kind].name}
                    onClick={() =>
                      change((target) => {
                        const current = target.effects?.find(
                          (candidate) => candidate.id === stage.id,
                        )
                        if (current) current.enabled = !stage.enabled
                      })
                    }
                  >
                    <Power />
                  </IconButton>
                </li>
              ))}
            </ol>
          </div>
          <section className="fx-detail" aria-label={definition.name} key={effect.id}>
            <div className="fx-detail-top">
              <div>
                <small>{definition.group}</small>
                <h3>{definition.name}</h3>
              </div>
              <div className="fx-order-actions">
                <button
                  type="button"
                  className="text-btn bordered fx-stage-presets"
                  aria-haspopup="dialog"
                  aria-label={'Stage presets for ' + definition.name}
                  onClick={() => void openBrowser('stage')}
                >
                  Stage presets
                </button>
                <IconButton
                  disabled={index <= 0}
                  label={'Move ' + definition.name + ' earlier'}
                  onClick={() => move(-1)}
                >
                  <ArrowUp />
                </IconButton>
                <IconButton
                  disabled={index >= chain.length - 1}
                  label={'Move ' + definition.name + ' later'}
                  onClick={() => move(1)}
                >
                  <ArrowDown />
                </IconButton>
                <IconButton
                  label={'Remove ' + definition.name}
                  onClick={() =>
                    change((target) => {
                      target.effects = target.effects?.filter((stage) => stage.id !== effect.id)
                      if (!target.effects?.length) delete target.effectsBypassed
                    })
                  }
                >
                  <Trash2 />
                </IconButton>
              </div>
            </div>
            {effect.kind !== 'parametric' && <p className="fx-hint">{definition.description}</p>}
            {effect.kind === 'compressor' && (
              <div className="fx-sidechain">
                <label className="field">
                  Sidechain source
                  <select
                    aria-describedby="fx-sidechain-help"
                    value={effect.sidechainTrackId ?? ''}
                    onChange={(event) => setSidechain(effect.id, event.currentTarget.value)}
                  >
                    <option value="">This track</option>
                    {tracks
                      .filter(({ id }) => id !== track.id)
                      .map(({ id, name }) => (
                        <option key={id} value={id}>
                          {name}
                        </option>
                      ))}
                  </select>
                </label>
                <p id="fx-sidechain-help" className="fx-hint">
                  The trigger is tapped before effects and fader and stays active when muted.
                </p>
                {effect.sidechainTrackId && workletUnavailable && (
                  <p className="fx-hint" role="status">
                    External sidechaining is bypassed because the audio processor is unavailable.
                  </p>
                )}
              </div>
            )}
            {effect.kind === 'gate' && workletUnavailable && (
              <p className="fx-hint" role="status">
                This browser is bypassing the gate because its audio processor is unavailable.
              </p>
            )}
            {effect.kind === 'limiter' && workletUnavailable && (
              <p className="fx-hint" role="status">
                Native peak clipping is active. The release control requires the audio processor.
              </p>
            )}
            {(effect.kind === 'half-speed' || effect.kind === 'beat-remap') &&
              workletUnavailable && (
                <p className="fx-hint" role="status">
                  This browser is passing the track through dry because its audio processor is
                  unavailable.
                </p>
              )}
            {effect.kind === 'half-speed' && (
              <HalfSpeedControls
                effect={effect}
                change={(key, value) => parameter(effect.id, key, value, true)}
              />
            )}
            {effect.kind === 'beat-remap' && (
              <BeatRemapEditor
                key={effect.id}
                effect={effect}
                replace={(index, patch) =>
                  updateEffect(
                    effect.id,
                    (stage) =>
                      stage.kind === 'beat-remap'
                        ? {
                            ...stage,
                            steps: stage.steps.map((step, i) =>
                              i === index ? { ...step, ...patch } : step,
                            ),
                          }
                        : stage,
                    true,
                  )
                }
              />
            )}
            {effect.kind === 'parametric' ? (
              <ParametricEq
                effect={effect}
                trackId={track.id}
                bypassed={bypassed || !effect.enabled}
                replace={(next, commit) => updateEffect(effect.id, () => next, commit)}
                restore={() => engine.mix(snapshot().project)}
                transport={transport}
              />
            ) : (
              <div className="fx-params">
                {Object.entries(definition.parameters)
                  .filter(
                    ([key]) =>
                      effect.kind !== 'half-speed' ||
                      (!halfSpeedChoices.some((choice) => key === choice) &&
                        (key !== 'crossover' || effect.params.band !== 0)),
                  )
                  .map(([key, field]) => (
                    <EffectParameter
                      key={key}
                      field={field}
                      value={(effect.params as Record<string, number>)[key]}
                      preview={(value) => parameter(effect.id, key, value, false)}
                      commit={(value) => parameter(effect.id, key, value, true)}
                      cancel={() => engine.mix(snapshot().project)}
                    />
                  ))}
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="fx-empty">
          <Waves aria-hidden="true" />
          <div>
            <strong>This track is dry</strong>
            <p>Build a signal chain with individual effects or start with a preset.</p>
          </div>
        </div>
      )}
      {browser && !Browser && (
        <Dialog title="Effects" close={() => setBrowser(undefined)}>
          <p className="fx-hint" role={browserError ? 'alert' : 'status'}>
            {browserError
              ? 'Could not load the effects library. Reload the studio to retry.'
              : 'Loading effects…'}
          </p>
        </Dialog>
      )}
      {Browser && browser === 'effects' && (
        <Browser mode="effects" add={add} close={() => setBrowser(undefined)} />
      )}
      {Browser && browser === 'presets' && (
        <Browser mode="presets" chain={chain} apply={apply} close={() => setBrowser(undefined)} />
      )}
      {Browser && browser === 'stage' && effect && (
        <Browser
          mode="stage"
          kind={effect.kind}
          apply={applyStage}
          close={() => setBrowser(undefined)}
        />
      )}
    </section>
  )
}
