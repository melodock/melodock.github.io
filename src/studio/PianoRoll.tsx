import { useEffect, useEffectEvent, useRef, useState, type CSSProperties } from 'react'
import { Drum, Minus, Piano, Plus, Trash2 } from 'lucide-react'
import {
  captureMidiNote,
  edit,
  engine,
  fail,
  holdMidiInput,
  releaseMidiNote,
} from '../project/session'
import { clamp, pitchName, uid, type MidiClip, type Track } from '../project/model'
import { getInstrument } from '../project/instruments'
import { IconButton } from './controls'
import { quantizeGrids, quantizeNotes } from '../project/quantize'
import { midiNoteTiming } from '../project/swing'

export function PianoRoll({
  t,
  c,
  chooseInstrument,
  locked,
  recording,
  midiPitches,
  showDrums,
}: {
  t: Track
  c: MidiClip
  chooseInstrument: () => void
  locked: boolean
  recording: boolean
  midiPitches: number[]
  showDrums?: () => void
}) {
  const [bottom, setBottom] = useState(() => {
    if (c.notes.some((note) => note.pitch >= 60 && note.pitch <= 72)) return 60
    return Math.floor((c.notes[0]?.pitch ?? 60) / 12) * 12
  })
  const [selected, setSelected] = useState('')
  const [duration, setDuration] = useState(0.5)
  const [velocity, setVelocity] = useState(0.75)
  const [grid, setGrid] = useState(0.25)
  const [pressed, setPressed] = useState<number[]>([])
  const held = useRef(new Map<string, { pitch: number; finish: (time?: number) => void }>())
  const note = c.notes.find((n) => n.id === selected)
  const play = (pitch: number) => {
    void engine.audition(pitch, t.id, 0.35, velocity).catch(fail)
  }
  function press(key: string, pitch: number) {
    if (locked || held.current.has(key)) return
    held.current.set(key, { pitch, finish: holdMidiInput(t.id, key, pitch, velocity) })
    setPressed([...held.current.values()].map((note) => note.pitch))
  }
  function release(key: string) {
    const note = held.current.get(key)
    if (!note) return
    held.current.delete(key)
    setPressed([...held.current.values()].map((remaining) => remaining.pitch))
    note.finish()
  }
  function modify(f: (clip: MidiClip) => void) {
    if (recording) return
    edit((p) => {
      const clip = p.tracks.find((tr) => tr.id === t.id)?.clips.find((clip) => clip.id === c.id)
      if (clip?.kind === 'midi') f(clip)
    })
  }
  const keydown = useEffectEvent((e: KeyboardEvent) => {
    const keys = 'awsedftgyhujk'
    if (
      e.repeat ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      document.querySelector('dialog[open]') ||
      (e.target instanceof HTMLElement &&
        e.target.closest('input,select,textarea,[contenteditable=true]'))
    )
      return
    const index = keys.indexOf(e.key.toLowerCase())
    if (e.key.length === 1 && index >= 0 && bottom + index <= 127) {
      e.preventDefault()
      press('key:' + e.code, bottom + index)
    }
  })
  const keyup = useEffectEvent((e: KeyboardEvent) => release('key:' + e.code))
  const releaseAll = useEffectEvent(() => [...held.current.keys()].forEach(release))
  useEffect(() => {
    const onDown = (event: KeyboardEvent) => keydown(event)
    const onUp = (event: KeyboardEvent) => keyup(event)
    const onBlur = () => releaseAll()
    const onVisibility = () => {
      if (document.hidden) releaseAll()
    }
    const voices = held.current
    window.addEventListener('keydown', onDown)
    window.addEventListener('keyup', onUp)
    window.addEventListener('blur', onBlur)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('keydown', onDown)
      window.removeEventListener('keyup', onUp)
      window.removeEventListener('blur', onBlur)
      document.removeEventListener('visibilitychange', onVisibility)
      for (const note of voices.values()) note.finish()
      voices.clear()
    }
  }, [t.id])
  const top = Math.min(127, bottom + 12)
  const rows = Array.from({ length: top - bottom + 1 }, (_, i) => top - i)
  return (
    <div className="piano-roll">
      <div className="editor-settings">
        <strong>{c.name}</strong>
        <button
          className="text-btn bordered track-instrument"
          aria-label={'Change instrument, ' + getInstrument(t.instrument).name}
          disabled={locked || recording}
          onClick={chooseInstrument}
        >
          <Piano aria-hidden="true" /> {getInstrument(t.instrument).name}
        </button>
        {showDrums && (
          <IconButton label="Open drum machine" disabled={locked || recording} onClick={showDrums}>
            <Drum />
          </IconButton>
        )}
        <div className="octave">
          <IconButton
            label="Lower octave"
            disabled={bottom <= 0}
            onClick={() => setBottom((v) => Math.max(0, v - 12))}
          >
            <Minus />
          </IconButton>
          <span>{pitchName(bottom)}</span>
          <IconButton
            label="Raise octave"
            disabled={bottom >= 120}
            onClick={() => setBottom((v) => Math.min(120, v + 12))}
          >
            <Plus />
          </IconButton>
        </div>
        <label>
          Length{' '}
          <select
            aria-label="Note length"
            disabled={recording}
            value={note?.length ?? duration}
            onChange={(e) => {
              const v = Number(e.target.value)
              setDuration(v)
              if (note)
                modify((clip) => {
                  clip.notes.find((n) => n.id === note.id)!.length = Math.min(
                    v,
                    clip.length - note.beat,
                  )
                })
            }}
          >
            {Array.from(new Set([0.25, 0.5, 1, 2, 4, ...(note ? [note.length] : [])]))
              .sort((a, b) => a - b)
              .map((v) => (
                <option key={v} value={v}>
                  {v} beat{v === 1 ? '' : 's'}
                </option>
              ))}
          </select>
        </label>
        <label>
          Velocity{' '}
          <input
            aria-label="Note velocity"
            disabled={recording}
            type="number"
            min="1"
            max="127"
            key={note?.id + '-' + (note?.velocity ?? velocity)}
            defaultValue={Math.round((note?.velocity ?? velocity) * 127)}
            onBlur={(e) => {
              const v = clamp(Number(e.target.value), 1, 127) / 127
              setVelocity(v)
              if (note && v !== note.velocity)
                modify((clip) => {
                  clip.notes.find((n) => n.id === note.id)!.velocity = v
                })
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
            }}
          />
        </label>
        <div className="quantize-tools">
          <select
            aria-label="Quantize grid"
            disabled={recording}
            value={grid}
            onChange={(e) => setGrid(Number(e.target.value))}
          >
            {quantizeGrids.map(({ label, beat }) => (
              <option key={beat} value={beat}>
                {label}
              </option>
            ))}
          </select>
          <button
            className="text-btn bordered"
            title={note ? 'Quantize the selected note' : 'Quantize all notes in this region'}
            disabled={recording || c.notes.length === 0}
            onClick={() => {
              const notes = quantizeNotes(c, grid, note?.id)
              if (notes.some((n, index) => n !== c.notes[index]))
                modify((clip) => {
                  clip.notes = notes
                })
            }}
          >
            {note ? 'Quantize note' : 'Quantize region'}
          </button>
        </div>
        <IconButton
          label="Delete note"
          disabled={recording || !note}
          onClick={() =>
            modify((clip) => {
              clip.notes = clip.notes.filter((n) => n.id !== selected)
            })
          }
        >
          <Trash2 />
        </IconButton>
      </div>
      <div className="piano-scroll">
        <div
          className="piano-grid"
          style={
            {
              '--beats': c.length,
              '--track': t.color,
              minWidth: Math.max(600, c.length * 43 + 50),
            } as CSSProperties
          }
        >
          {rows.map((pitch) => (
            <div
              className={'pitch-row ' + ([1, 3, 6, 8, 10].includes(pitch % 12) ? 'black' : '')}
              key={pitch}
            >
              <button
                className="pitch-key"
                aria-label={'Play ' + pitchName(pitch)}
                data-held={pressed.includes(pitch) || midiPitches.includes(pitch)}
                onPointerDown={(e) => {
                  if (e.button !== 0) return
                  e.currentTarget.setPointerCapture(e.pointerId)
                  press('pointer:' + e.pointerId, pitch)
                }}
                onPointerUp={(e) => release('pointer:' + e.pointerId)}
                onLostPointerCapture={(e) => release('pointer:' + e.pointerId)}
                onPointerCancel={(e) => release('pointer:' + e.pointerId)}
                onClick={(e) => {
                  if (e.detail !== 0) return
                  const key = 'piano:' + pitch
                  captureMidiNote(t.id, key, pitch, velocity)
                  releaseMidiNote(t.id, key)
                  play(pitch)
                }}
              >
                {pitchName(pitch)}
              </button>
              <div className="note-lane">
                <button
                  className="note-entry"
                  disabled={recording}
                  aria-label={'Add ' + pitchName(pitch) + ' note'}
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect()
                    const beat = clamp(
                      Math.floor(
                        (e.detail === 0 ? 0 : (e.clientX - rect.left) / rect.width) * c.length * 4,
                      ) / 4,
                      0,
                      Math.max(0, c.length - 0.25),
                    )
                    const id = uid()
                    modify((clip) =>
                      clip.notes.push({
                        id,
                        pitch,
                        beat,
                        length: Math.min(duration, clip.length - beat),
                        velocity,
                      }),
                    )
                    setSelected(id)
                    play(pitch)
                  }}
                />
                {c.notes
                  .filter((n) => n.pitch === pitch)
                  .map((n) => {
                    const { beat, end } = midiNoteTiming(c, n)
                    return (
                      <button
                        key={n.id}
                        aria-label={
                          pitchName(n.pitch) +
                          ' at beat ' +
                          (c.swing ? Number((beat + 1).toFixed(4)) : n.beat + 1)
                        }
                        aria-pressed={selected === n.id}
                        className="note"
                        disabled={recording}
                        style={{
                          left: (beat / c.length) * 100 + '%',
                          width: ((end - beat) / c.length) * 100 + '%',
                        }}
                        onClick={(e) => {
                          e.stopPropagation()
                          setSelected(n.id)
                          play(n.pitch)
                        }}
                      />
                    )
                  })}
              </div>
            </div>
          ))}
        </div>
      </div>
      <small className="piano-tip">
        {recording
          ? 'Playing records notes. Press R or Stop to finish the take.'
          : 'Click the grid to write a note. Play with A W S E D F T G Y H U J K.'}
      </small>
    </div>
  )
}
