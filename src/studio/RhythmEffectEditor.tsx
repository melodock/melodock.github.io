import { useState } from 'react'
import type { TrackEffect } from '../project/effects'
import {
  halfSpeedWindows,
  rhythmModes,
  rhythmStepCount,
  type RhythmStep,
} from '../project/rhythm-effects'
import { Field } from './controls'

const modeLabels: Record<RhythmStep['mode'], string> = {
  play: 'Play',
  repeat: 'Repeat',
  reverse: 'Reverse',
  stutter: 'Stutter',
  slow: 'Slow',
}

const modeSymbols: Record<RhythmStep['mode'], string> = {
  play: '▶',
  repeat: '↻',
  reverse: '◀',
  stutter: '⋯',
  slow: '½',
}

const halfSpeedOptions = {
  window: halfSpeedWindows.map((beats) =>
    beats < 1 ? (beats === 0.25 ? '¼ beat' : '½ beat') : beats === 1 ? '1 beat' : `${beats} beats`,
  ),
  rate: ['⅔ speed', '½ speed', '¼ speed'],
  band: ['Full signal', 'Lows only', 'Highs only'],
}
type HalfSpeedChoice = keyof typeof halfSpeedOptions
export const halfSpeedChoices = Object.keys(halfSpeedOptions) as HalfSpeedChoice[]

export function HalfSpeedControls({
  effect,
  change,
}: {
  effect: TrackEffect<'half-speed'>
  change: (key: HalfSpeedChoice, value: number) => void
}) {
  const labels: Record<HalfSpeedChoice, string> = {
    window: 'Loop length',
    rate: 'Playback speed',
    band: 'Frequency focus',
  }
  return (
    <div className="fx-rhythm-controls">
      {halfSpeedChoices.map((key) => (
        <label className="field" key={key}>
          {labels[key]}
          <select
            value={effect.params[key]}
            onChange={(event) => change(key, Number(event.currentTarget.value))}
          >
            {halfSpeedOptions[key].map((option, index) => (
              <option key={option} value={index}>
                {option}
              </option>
            ))}
          </select>
        </label>
      ))}
    </div>
  )
}

export function BeatRemapEditor({
  effect,
  replace,
}: {
  effect: TrackEffect<'beat-remap'>
  replace: (step: number, patch: Partial<RhythmStep>) => void
}) {
  const [selected, setSelected] = useState(0)
  const step = effect.steps[selected]
  return (
    <div className="fx-rhythm-editor">
      <div className="fx-rhythm-grid" role="group" aria-label="Beat Remap steps">
        {[0, 1, 2, 3].map((beat) => (
          <div className="fx-rhythm-beat" key={beat}>
            <span>Beat {beat + 1}</span>
            <div>
              {effect.steps.slice(beat * 4, beat * 4 + 4).map((item, offset) => {
                const index = beat * 4 + offset
                const label = item.gain === 0 ? 'Muted' : modeLabels[item.mode]
                return (
                  <button
                    type="button"
                    key={index}
                    data-mode={item.gain === 0 ? 'muted' : item.mode}
                    aria-label={`Step ${index + 1}, ${label}`}
                    aria-pressed={selected === index}
                    title={`${label} · ${item.gain}% level`}
                    onClick={() => setSelected(index)}
                  >
                    <span aria-hidden="true">{item.gain === 0 ? '–' : modeSymbols[item.mode]}</span>
                    <span aria-hidden="true">{index + 1}</span>
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="fx-rhythm-controls" role="group" aria-label={`Edit step ${selected + 1}`}>
        <label className="field">
          Playback mode
          <select
            value={step.mode}
            onChange={(event) =>
              replace(selected, { mode: event.currentTarget.value as RhythmStep['mode'] })
            }
          >
            {rhythmModes.map((mode) => (
              <option key={mode} value={mode}>
                {modeLabels[mode]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Source slices back
          <select
            disabled={step.mode === 'play'}
            value={step.lookback}
            onChange={(event) => replace(selected, { lookback: Number(event.currentTarget.value) })}
          >
            {Array.from({ length: rhythmStepCount }, (_, index) => (
              <option key={index} value={index + 1}>
                {index + 1}
              </option>
            ))}
          </select>
        </label>
        <Field
          label="Step level (%)"
          key={selected}
          value={step.gain}
          min={0}
          max={100}
          onCommit={(gain) => replace(selected, { gain })}
        />
      </div>
      <p className="fx-hint">Select a step to edit it. Set its level to 0% to mute it.</p>
    </div>
  )
}
