import { useState } from 'react'
import { edit, engine, exportMidi, normalizeClip, reverseClip, run } from '../project/session'
import { clipGainLimit, fadeDuration, resizeAudioClip, setFade } from '../project/regions'
import {
  lengthOf,
  hasMidiNotes,
  clamp,
  slice,
  seconds,
  uid,
  colors,
  type AudioClip,
  type Track,
  type Clip,
  type Project,
} from '../project/model'
export function Field({
  label,
  value,
  onCommit,
  min,
  max,
  step = 'any',
  disabled = false,
}: {
  label: string
  value: number
  onCommit: (v: number) => void
  min?: number
  max?: number
  step?: string
  disabled?: boolean
}) {
  return (
    <label className="field">
      {label}
      <input
        type="number"
        disabled={disabled}
        aria-label={label}
        min={min}
        max={max}
        step={step}
        key={value}
        defaultValue={Number(value.toFixed(4))}
        onBlur={(e) => {
          const input = e.currentTarget
          if (input.value && input.validity.valid && Number.isFinite(input.valueAsNumber)) {
            if (Math.abs(input.valueAsNumber - value) > 0.00005) onCommit(input.valueAsNumber)
          } else input.value = String(value)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
      />
    </label>
  )
}
export function Inspector({ t, c, p }: { t: Track; c?: Clip; p: Project }) {
  const [confirm, setConfirm] = useState(false)
  function change(fn: (track: Track) => void) {
    edit((project) => fn(project.tracks.find((tr) => tr.id === t.id)!))
  }
  function replace(fn: (clip: Clip) => Clip) {
    if (c)
      change((track) => {
        track.clips = track.clips.map((clip) => (clip.id === c.id ? fn(clip) : clip))
      })
  }
  function reorder(step: number) {
    edit((project) => {
      const i = project.tracks.findIndex((tr) => tr.id === t.id)
      const [track] = project.tracks.splice(i, 1)
      project.tracks.splice(clamp(i + step, 0, project.tracks.length), 0, track)
    })
  }
  return (
    <div className="inspector">
      <div>
        <h3>Track settings</h3>
        <label className="field">
          Track name
          <input
            key={t.id + t.name}
            defaultValue={t.name}
            onBlur={(e) => {
              const v = e.target.value.trim()
              if (v && v !== t.name)
                change((tr) => {
                  tr.name = v
                })
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
            }}
          />
        </label>
        <div className="colors">
          {colors.map((color) => (
            <button
              aria-label={'Track color ' + color}
              key={color}
              aria-pressed={t.color === color}
              style={{ background: color }}
              onClick={() =>
                change((tr) => {
                  tr.color = color
                })
              }
            />
          ))}
        </div>
        <div className="small-actions">
          <button disabled={p.tracks[0].id === t.id} onClick={() => reorder(-1)}>
            Move up
          </button>
          <button disabled={p.tracks.at(-1)?.id === t.id} onClick={() => reorder(1)}>
            Move down
          </button>
          <button
            onClick={() =>
              edit((project) => {
                project.tracks.push({
                  ...structuredClone(t),
                  id: uid(),
                  name: t.name + ' copy',
                  clips: t.clips.map((clip) => ({ ...clip, id: uid() })),
                })
              })
            }
          >
            Duplicate track
          </button>
          <button
            onClick={() =>
              confirm
                ? edit((project) => {
                    project.tracks = project.tracks.filter((tr) => tr.id !== t.id)
                  })
                : setConfirm(true)
            }
          >
            {confirm ? 'Confirm removal' : 'Remove track'}
          </button>
          {t.kind === 'midi' && (
            <button
              disabled={!hasMidiNotes(t)}
              onClick={() => void run('Exporting MIDI', () => exportMidi(t.id))}
            >
              Export track MIDI
            </button>
          )}
        </div>
      </div>
      {c && (
        <div className="clip-settings">
          <h3>Clip settings</h3>
          <label className="field">
            Clip name
            <input
              key={c.id + c.name}
              defaultValue={c.name}
              onBlur={(e) => {
                const name = e.target.value.trim()
                if (name && name !== c.name) replace((clip) => ({ ...clip, name }))
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
            />
          </label>
          <div className="inline-fields">
            <Field
              label="Start beat"
              value={c.start + 1}
              min={1}
              onCommit={(v) => replace((clip) => ({ ...clip, start: v - 1 }))}
            />
            <Field
              label="Trim start by (beats)"
              value={0}
              min={0}
              max={Math.max(0, lengthOf(c, p.bpm) - 0.01)}
              onCommit={(v) => replace((clip) => slice(clip, v, lengthOf(clip, p.bpm), p.bpm))}
            />
            <Field
              label="Length (beats)"
              value={lengthOf(c, p.bpm)}
              min={0.001}
              max={c.kind === 'audio' ? (audioLengthLimit(c) * p.bpm) / 60 : undefined}
              onCommit={(v) =>
                replace((clip) =>
                  clip.kind === 'audio'
                    ? resizeAudioClip(clip, seconds(v, p.bpm))
                    : slice(clip, 0, v, p.bpm),
                )
              }
            />
          </div>
        </div>
      )}
      {c?.kind === 'audio' && (
        <div className="audio-processing">
          <h3>Clip processing</h3>
          <div className="inline-fields">
            <Field
              label="Clip gain (dB)"
              value={c.gainDb ?? 0}
              min={-clipGainLimit}
              max={clipGainLimit}
              onCommit={(gainDb) =>
                replace((clip) => (clip.kind === 'audio' ? { ...clip, gainDb } : clip))
              }
            />
            {(['in', 'out'] as const).map((edge) => (
              <Field
                key={edge}
                label={edge === 'in' ? 'Fade in (s)' : 'Fade out (s)'}
                value={fadeDuration(c, edge)}
                min={0}
                max={Math.max(0, c.seconds - fadeDuration(c, edge === 'in' ? 'out' : 'in'))}
                onCommit={(duration) =>
                  replace((clip) => (clip.kind === 'audio' ? setFade(clip, edge, duration) : clip))
                }
              />
            ))}
          </div>
          <div className="small-actions">
            <button
              onClick={() => void run('Measuring clip peak', async () => normalizeClip(t.id, c.id))}
            >
              Normalize to −1 dBFS
            </button>
            <button
              aria-pressed={!!c.reversed}
              onClick={() => void run('Preparing clip direction', () => reverseClip(t.id, c.id))}
            >
              Reverse clip
            </button>
            <button
              disabled={!c.gainDb && !c.fades}
              onClick={() =>
                replace((clip) =>
                  clip.kind === 'audio' ? { ...clip, gainDb: undefined, fades: undefined } : clip,
                )
              }
            >
              Reset gain and fades
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
function audioLengthLimit(c: AudioClip) {
  return c.reversed ? c.offset + c.seconds : engineDuration(c) - c.offset
}
function engineDuration(c: Extract<Clip, { kind: 'audio' }>) {
  return engine.buffers.get(c.asset)?.duration ?? c.offset + c.seconds
}
