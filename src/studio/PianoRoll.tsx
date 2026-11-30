import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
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
import {
  highestKeyboardOctave,
  keyboardRange,
  keyboardTop,
  pianoKeyLabels,
} from './useInstrumentKeyboard'

export function PianoRoll({
  t,
  c,
  chooseInstrument,
  locked,
  recording,
  midiPitches,
  bottom,
  shiftOctave,
  velocity,
  setVelocity,
  showDrums,
}: {
  t: Track
  c: MidiClip
  chooseInstrument: () => void
  locked: boolean
  recording: boolean
  midiPitches: number[]
  bottom: number
  shiftOctave: (direction: -1 | 1) => void
  velocity: number
  setVelocity: (velocity: number) => void
  showDrums?: () => void
}) {
  const [selected, setSelected] = useState('')
  const [duration, setDuration] = useState(0.5)
  const [grid, setGrid] = useState(0.25)
  const [pressed, setPressed] = useState<number[]>([])
  const scroll = useRef<HTMLDivElement>(null)
  const held = useRef(new Map<string, { pitch: number; finish: (time?: number) => void }>())
  const previousMidiPitches = useRef<number[]>([])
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
  useEffect(() => {
    const voices = held.current
    function releaseAll() {
      for (const note of voices.values()) note.finish()
      voices.clear()
    }
    function onBlur() {
      releaseAll()
      setPressed([])
    }
    function onVisibility() {
      if (document.hidden) onBlur()
    }
    window.addEventListener('blur', onBlur)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('blur', onBlur)
      document.removeEventListener('visibilitychange', onVisibility)
      releaseAll()
    }
  }, [t.id])
  const top = keyboardTop(bottom)
  const rows = Array.from({ length: top - bottom + 1 }, (_, i) => top - i)
  useLayoutEffect(() => {
    const grid = scroll.current!
    grid.scrollTop = grid.scrollHeight
  }, [c.id, bottom])
  useLayoutEffect(() => {
    const pitch = midiPitches.findLast((pitch) => !previousMidiPitches.current.includes(pitch))
    previousMidiPitches.current = midiPitches
    if (pitch === undefined || pitch < bottom || pitch > top) return
    const grid = scroll.current!
    const row = grid.querySelector<HTMLElement>('[data-pitch="' + pitch + '"]')!
    const viewport = grid.getBoundingClientRect()
    const bounds = row.getBoundingClientRect()
    if (bounds.top < viewport.top) grid.scrollTop += bounds.top - viewport.top
    else if (bounds.bottom > viewport.bottom) grid.scrollTop += bounds.bottom - viewport.bottom
  }, [bottom, top, midiPitches])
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
            aria-keyshortcuts="Z"
            disabled={locked || bottom <= 0}
            onClick={() => shiftOctave(-1)}
          >
            <Minus />
          </IconButton>
          <span aria-label="Computer keyboard range">{keyboardRange(bottom)}</span>
          <IconButton
            label="Raise octave"
            aria-keyshortcuts="X"
            disabled={locked || bottom >= highestKeyboardOctave}
            onClick={() => shiftOctave(1)}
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
      <div className="piano-scroll" ref={scroll}>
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
              data-pitch={pitch}
            >
              <button
                className="pitch-key"
                aria-label={'Play ' + pitchName(pitch)}
                title={pitchName(pitch) + ' · computer key ' + pianoKeyLabels[pitch - bottom]}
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
                <kbd aria-hidden="true">{pianoKeyLabels[pitch - bottom]}</kbd>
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
        Play <kbd>A…K</kbd> and <kbd>1…=</kbd>. Use <kbd>Z / X</kbd> to shift octave.{' '}
        {recording ? 'Press R or Stop to finish.' : 'Press R to record.'}
      </small>
    </div>
  )
}
