import { useState } from 'react'
import { Maximize2, Pause, Play, Plus, Power, Redo2, Trash2, Undo2 } from 'lucide-react'
import type { ParametricEq as EqEffect } from '../project/effects'
import {
  eqBandLimit,
  eqGainLimit,
  eqHasGain,
  eqHasQ,
  eqHasSlope,
  eqMaxHz,
  eqMaxQ,
  eqMinHz,
  eqMinQ,
  eqShapes,
  eqSlopes,
  makeEqBand,
  type EqBand,
  type EqShape,
} from '../project/parametric-eq'
import { Dialog, Field, IconButton } from './controls'
import { EqPlot, type SpectrumMode } from './EqPlot'
import { canRedo, canUndo, redo, undo } from '../project/session'

export type EqTransport = { playing: boolean; available: boolean; toggle: () => void }

function midpoint(bands: EqBand[]) {
  const edges = [eqMinHz, ...bands.map((band) => band.frequency).sort((a, b) => a - b), eqMaxHz]
  let frequency = 1000
  let widest = 0
  for (let i = 1; i < edges.length; i++) {
    const width = edges[i] / edges[i - 1]
    if (width > widest) {
      widest = width
      frequency = Math.round(Math.sqrt(edges[i - 1] * edges[i]))
    }
  }
  return frequency
}

export function ParametricEq({
  effect,
  trackId,
  bypassed,
  replace,
  restore,
  transport,
}: {
  effect: EqEffect
  trackId: string
  bypassed: boolean
  replace: (next: EqEffect, commit: boolean) => void
  restore: () => void
  transport: EqTransport
}) {
  const [selectedId, setSelectedId] = useState<string>()
  const [draft, setDraft] = useState<EqBand>()
  const [mode, setMode] = useState<SpectrumMode>('both')
  const [expanded, setExpanded] = useState(false)
  const current = draft
    ? { ...effect, bands: effect.bands.map((band) => (band.id === draft.id ? draft : band)) }
    : effect
  const bands = current.bands
  const selected = bands.find((band) => band.id === selectedId) ?? bands[0]
  const active = bands.filter((band) => band.enabled).length

  function add(frequency = midpoint(bands), gain = 0) {
    if (bands.length >= eqBandLimit) return
    const band = makeEqBand(frequency, gain)
    replace({ ...effect, bands: [...effect.bands, band] }, true)
    setSelectedId(band.id)
  }
  function adjust(band: EqBand, commit: boolean) {
    setSelectedId(band.id)
    setDraft(commit ? undefined : band)
    replace(
      {
        ...effect,
        bands: effect.bands.map((previous) => (previous.id === band.id ? band : previous)),
      },
      commit,
    )
  }

  const controls = (
    <section
      className="eq-editor"
      aria-label="Parametric equalizer"
      data-expanded={expanded || undefined}
      onKeyDown={(event) => {
        if (
          !expanded ||
          !(event.metaKey || event.ctrlKey) ||
          event.key.toLowerCase() !== 'z' ||
          (event.target as HTMLElement).closest('input,select')
        )
          return
        event.preventDefault()
        if (event.shiftKey) redo()
        else undo()
      }}
    >
      <div className="eq-header">
        {expanded && (
          <div className="eq-expanded-controls">
            <IconButton
              label={transport.playing ? 'Pause EQ playback' : 'Play EQ playback'}
              disabled={!transport.available}
              onClick={transport.toggle}
            >
              {transport.playing ? <Pause /> : <Play />}
            </IconButton>
            <IconButton label="Undo last edit" disabled={!canUndo()} onClick={undo}>
              <Undo2 />
            </IconButton>
            <IconButton label="Redo last edit" disabled={!canRedo()} onClick={redo}>
              <Redo2 />
            </IconButton>
          </div>
        )}
        <span className="eq-count">
          {active}/{eqBandLimit} active bands
        </span>
        <label className="eq-spectrum">
          Spectrum
          <select
            aria-label="Spectrum"
            value={mode}
            onChange={(event) => setMode(event.currentTarget.value as SpectrumMode)}
          >
            <option value="both">Before + after</option>
            <option value="before">Before EQ</option>
            <option value="after">After EQ</option>
            <option value="off">Off</option>
          </select>
        </label>
        {!expanded && (
          <button
            type="button"
            className="text-btn bordered eq-expand"
            aria-label="Expand EQ editor"
            onClick={() => setExpanded(true)}
          >
            <Maximize2 aria-hidden="true" /> Expand
          </button>
        )}
      </div>
      <EqPlot
        effect={current}
        trackId={trackId}
        selectedId={selected?.id}
        mode={mode}
        bypassed={bypassed}
        select={setSelectedId}
        add={add}
        adjust={adjust}
        cancel={() => {
          setDraft(undefined)
          restore()
        }}
      />
      <div className="eq-chart-legend">
        <span data-line="curve">{bypassed ? 'Bypassed response' : 'EQ response'}</span>
        {(mode === 'before' || mode === 'both') && <span data-line="before">Before</span>}
        {(mode === 'after' || mode === 'both') && <span data-line="after">After</span>}
      </div>
      <div className="eq-band-bar">
        <div className="eq-band-list" role="group" aria-label="EQ band selection">
          {bands.map((band, index) => (
            <button
              key={band.id}
              type="button"
              aria-label={`Select band ${index + 1}`}
              aria-pressed={band.id === selected?.id}
              data-bypassed={!band.enabled || undefined}
              onClick={() => setSelectedId(band.id)}
            >
              {index + 1}
            </button>
          ))}
        </div>
        <button
          className="text-btn bordered"
          type="button"
          disabled={bands.length >= eqBandLimit}
          onClick={() => add()}
        >
          <Plus aria-hidden="true" /> Add band
        </button>
      </div>
      <div className="eq-parameters">
        {selected && (
          <>
            <label className="field">
              Shape
              <select
                aria-label="Shape"
                value={selected.shape}
                onChange={(event) =>
                  adjust({ ...selected, shape: event.currentTarget.value as EqShape }, true)
                }
              >
                {Object.entries(eqShapes).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <Field
              label="Frequency (Hz)"
              value={selected.frequency}
              min={eqMinHz}
              max={eqMaxHz}
              step="1"
              onCommit={(frequency) => adjust({ ...selected, frequency }, true)}
            />
            {eqHasGain(selected.shape) && (
              <Field
                label="Band gain (dB)"
                value={selected.gain}
                min={-eqGainLimit}
                max={eqGainLimit}
                step="0.1"
                onCommit={(gain) => adjust({ ...selected, gain }, true)}
              />
            )}
            {eqHasQ(selected.shape) && (
              <Field
                label="Q"
                value={selected.q}
                min={eqMinQ}
                max={eqMaxQ}
                step="0.01"
                onCommit={(q) => adjust({ ...selected, q }, true)}
              />
            )}
            {eqHasSlope(selected.shape) && (
              <label className="field">
                Slope
                <select
                  aria-label="Slope"
                  value={selected.slope}
                  onChange={(event) => {
                    const slope = eqSlopes.find(
                      (item) => item === Number(event.currentTarget.value),
                    )
                    if (slope) adjust({ ...selected, slope }, true)
                  }}
                >
                  {eqSlopes.map((slope) => (
                    <option key={slope} value={slope}>
                      {slope} dB/oct
                    </option>
                  ))}
                </select>
              </label>
            )}
          </>
        )}
        <Field
          label="Output trim (dB)"
          value={effect.params.output}
          min={-eqGainLimit}
          max={eqGainLimit}
          step="0.1"
          onCommit={(output) => replace({ ...effect, params: { output } }, true)}
        />
        {selected && (
          <div className="eq-band-actions">
            <IconButton
              label="Enable EQ band"
              active={selected.enabled}
              onClick={() => adjust({ ...selected, enabled: !selected.enabled }, true)}
            >
              <Power />
            </IconButton>
            <IconButton
              label="Remove EQ band"
              onClick={() => {
                replace(
                  { ...effect, bands: effect.bands.filter((band) => band.id !== selected.id) },
                  true,
                )
                setSelectedId(undefined)
              }}
            >
              <Trash2 />
            </IconButton>
          </div>
        )}
      </div>
    </section>
  )
  return expanded ? (
    <Dialog title="Parametric EQ" className="eq-dialog" close={() => setExpanded(false)}>
      {controls}
    </Dialog>
  ) : (
    controls
  )
}
