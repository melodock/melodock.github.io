import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from 'react'
import {
  ChevronLeft,
  ChevronRight,
  AudioLines,
  ClipboardPaste,
  Copy,
  Drum,
  Layers,
  ListMusic,
  Piano,
  Plus,
  Trash2,
} from 'lucide-react'
import {
  beatsPerStep,
  copyDrumBar,
  drumGrooves,
  drumPadFor,
  drumPads,
  drumSteps,
  editDrumStep,
  replaceDrumBar,
  stepsPerBar,
  type DrumPad,
  type DrumHit,
} from '../project/drums'
import { getInstrument, samplerInstrument } from '../project/instruments'
import { clamp, type MidiClip, type Track } from '../project/model'
import { captureMidiNote, edit, engine, fail, releaseMidiNote } from '../project/session'
import { maximumSwing, straightBeat, straightSwing } from '../project/swing'
import { Dialog, IconButton } from './controls'
import { SamplerPads } from './SamplerPads'
import { SamplerKits } from './SamplerKits'

export function DrumMachine({
  track,
  clip,
  recording,
  midiPitches,
  chooseKit,
  showPianoRoll,
  copiedBar,
  copyBar,
}: {
  track: Track
  clip: MidiClip
  recording: boolean
  midiPitches: number[]
  chooseKit: () => void
  showPianoRoll: () => void
  copiedBar: DrumHit[]
  copyBar: (hits: DrumHit[]) => void
}) {
  const [viewBar, setViewBar] = useState(0)
  const [velocity, setVelocity] = useState(100)
  const [velocityMode, setVelocityMode] = useState(false)
  const [grooves, setGrooves] = useState(false)
  const [editingPad, setEditingPad] = useState<DrumPad>()
  const [showKits, setShowKits] = useState(false)
  const [swingDraft, setSwingDraft] = useState<number>()
  const draggingSwing = useRef(false)
  const [cell, setCell] = useState(0)
  const grid = useRef<HTMLDivElement>(null)
  const headings = useRef<(HTMLSpanElement | null)[]>([])
  const bars = Math.ceil(clip.length / 4)
  const bar = Math.min(viewBar, bars - 1)
  const firstBeat = bar * 4
  const lastStep = Math.ceil(Math.min(4, clip.length - firstBeat) / beatsPerStep) - 1
  const swing = swingDraft ?? clip.swing ?? straightSwing
  const cursor =
    Math.floor(cell / stepsPerBar) * stepsPerBar + Math.min(cell % stepsPerBar, lastStep)
  const cells = drumSteps(clip, bar)
  const sampler = track.instrument === samplerInstrument
  const numberedSteps = Array.from({ length: stepsPerBar }, (_, i) => i)

  function change(update: (draft: MidiClip) => void) {
    if (recording) return
    edit((project) => {
      const draft = project.tracks
        .find((candidate) => candidate.id === track.id)
        ?.clips.find((candidate) => candidate.id === clip.id)
      if (draft?.kind === 'midi') update(draft)
    })
  }

  function preview(pad: DrumPad) {
    void engine.audition(pad.pitch, track.id, pad.seconds, velocity / 127).catch(fail)
  }

  function setSwing(value: number) {
    if (value === (clip.swing ?? straightSwing)) return
    change((draft) => {
      if (value === straightSwing) delete draft.swing
      else draft.swing = value
    })
  }

  function loadBar(hits: readonly DrumHit[]) {
    change((draft) => {
      draft.notes = replaceDrumBar(draft, bar, hits)
    })
    setGrooves(false)
  }

  function strike(pad: DrumPad) {
    const key = 'drum-pad:' + pad.pitch
    captureMidiNote(track.id, key, pad.pitch, velocity / 127)
    releaseMidiNote(track.id, key)
    preview(pad)
  }

  const shortcut = useEffectEvent((event: globalThis.KeyboardEvent) => {
    if (
      event.repeat ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      document.querySelector('dialog[open]') ||
      (event.target instanceof HTMLElement &&
        event.target.closest('input,select,textarea,[contenteditable=true]'))
    )
      return
    const pad = drumPads.find(({ key }) => key === event.key.toUpperCase())
    if (!pad) return
    event.preventDefault()
    strike(pad)
  })
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => shortcut(event)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    let frame = 0
    let active = -1
    const labels = headings.current
    function draw() {
      const beat = straightBeat(clip, engine.position() - clip.start) - firstBeat
      const step =
        engine.playing && beat >= 0 && beat < Math.min(4, clip.length - firstBeat)
          ? Math.floor(beat / beatsPerStep)
          : -1
      if (step !== active) {
        const previous = labels[active]
        const current = labels[step]
        if (previous) delete previous.dataset.current
        if (current) current.dataset.current = 'true'
        active = step
      }
      frame = requestAnimationFrame(draw)
    }
    draw()
    return () => {
      cancelAnimationFrame(frame)
      const current = labels[active]
      if (current) delete current.dataset.current
    }
  }, [clip, firstBeat])

  function moveFocus(event: KeyboardEvent<HTMLButtonElement>, row: number, step: number) {
    if (event.key === 'ArrowLeft') step--
    else if (event.key === 'ArrowRight') step++
    else if (event.key === 'ArrowUp') row--
    else if (event.key === 'ArrowDown') row++
    else if (event.key === 'Home') step = 0
    else if (event.key === 'End') step = lastStep
    else return
    event.preventDefault()
    event.stopPropagation()
    const target = clamp(row, 0, drumPads.length - 1) * stepsPerBar + clamp(step, 0, lastStep)
    grid.current?.querySelector<HTMLButtonElement>('[data-cell="' + target + '"]')?.focus()
  }

  return (
    <div className="drum-machine">
      <div className="editor-settings drum-settings">
        <button
          className="text-btn bordered track-instrument"
          disabled={recording}
          aria-label={
            (sampler ? 'Change instrument, ' : 'Change kit, ') +
            getInstrument(track.instrument).name
          }
          onClick={chooseKit}
        >
          <Drum aria-hidden="true" /> {getInstrument(track.instrument).name}
        </button>
        {sampler && (
          <>
            <button
              className="text-btn bordered"
              disabled={recording}
              aria-haspopup="dialog"
              onClick={() => setEditingPad(drumPads[0])}
            >
              <AudioLines aria-hidden="true" /> Samples
            </button>
            <button
              className="text-btn bordered"
              disabled={recording}
              aria-haspopup="dialog"
              onClick={() => setShowKits(true)}
            >
              <Layers aria-hidden="true" /> Kits
            </button>
          </>
        )}
        <button
          className="text-btn bordered"
          disabled={recording}
          aria-haspopup="dialog"
          onClick={() => setGrooves(true)}
        >
          <ListMusic aria-hidden="true" /> Grooves
        </button>
        <label className="drum-velocity">
          Swing
          <input
            type="range"
            aria-label="Drum swing"
            aria-valuetext={swing + '%'}
            min={straightSwing}
            max={maximumSwing}
            value={swing}
            disabled={recording}
            onPointerDown={(event) => {
              draggingSwing.current = true
              event.currentTarget.setPointerCapture(event.pointerId)
            }}
            onChange={(event) => {
              const value = event.currentTarget.valueAsNumber
              if (draggingSwing.current) setSwingDraft(value)
              else setSwing(value)
            }}
            onPointerUp={(event) => {
              draggingSwing.current = false
              setSwing(event.currentTarget.valueAsNumber)
              setSwingDraft(undefined)
            }}
            onLostPointerCapture={() => {
              draggingSwing.current = false
              setSwingDraft(undefined)
            }}
          />
          <output>{swing}%</output>
        </label>
        <div className="drum-bar-controls">
          <IconButton
            label="Previous drum bar"
            disabled={bar === 0}
            onClick={() => setViewBar(bar - 1)}
          >
            <ChevronLeft />
          </IconButton>
          <span aria-label="Drum bar">
            {bar + 1} / {bars}
          </span>
          <IconButton
            label="Next drum bar"
            disabled={bar + 1 >= bars}
            onClick={() => setViewBar(bar + 1)}
          >
            <ChevronRight />
          </IconButton>
        </div>
        <button
          className="text-btn bordered"
          disabled={recording}
          onClick={() => {
            change((draft) => {
              draft.length = (bars + 1) * 4
            })
            setViewBar(bars)
          }}
        >
          <Plus aria-hidden="true" /> Add bar
        </button>
        <label className="drum-velocity">
          Velocity
          <input
            type="range"
            aria-label="Drum velocity"
            min={1}
            max={127}
            value={velocity}
            onChange={(e) => setVelocity(e.currentTarget.valueAsNumber)}
          />
          <output>{velocity}</output>
        </label>
        <button
          className="text-btn bordered drum-velocity-mode"
          disabled={recording}
          aria-pressed={velocityMode}
          onClick={() => setVelocityMode((value) => !value)}
        >
          Edit velocity
        </button>
        <IconButton
          label="Clear drum bar"
          disabled={
            recording ||
            !clip.notes.some((note) => note.beat >= firstBeat && note.beat < firstBeat + 4)
          }
          onClick={() =>
            change((draft) => {
              draft.notes = replaceDrumBar(draft, bar, [])
            })
          }
        >
          <Trash2 />
        </IconButton>
        <IconButton label="Open piano roll" disabled={recording} onClick={showPianoRoll}>
          <Piano />
        </IconButton>
      </div>

      <div className="drum-grid-scroll">
        <div
          className="drum-grid"
          ref={grid}
          role="group"
          aria-label="Drum steps"
          style={{ '--track': track.color } as CSSProperties}
        >
          <span className="drum-grid-corner">Pad</span>
          {numberedSteps.map((step) => (
            <span
              key={step}
              className="drum-step-number"
              ref={(node) => {
                headings.current[step] = node
              }}
              data-beat={step % 4 === 0}
            >
              {step + 1}
            </span>
          ))}
          {drumPads.map((pad, row) => {
            const sample = sampler && track.samplePads?.find((item) => item.pitch === pad.pitch)
            const emptyPad = sampler && !sample
            return (
              <div className="drum-row" key={pad.pitch}>
                <button
                  className="drum-pad"
                  aria-label={
                    !recording && emptyPad ? 'Load sample on ' + pad.name : 'Play ' + pad.name
                  }
                  title={sample ? sample.name : undefined}
                  data-empty={emptyPad || undefined}
                  data-held={midiPitches.some((pitch) => drumPadFor(pitch)?.pitch === pad.pitch)}
                  onClick={() => {
                    if (emptyPad && !recording) setEditingPad(pad)
                    else strike(pad)
                  }}
                >
                  <span>{pad.name}</span>
                  <kbd>{pad.key}</kbd>
                </button>
                {numberedSteps.map((step) => {
                  const index = row * stepsPerBar + step
                  const hits = cells.get(pad.pitch * stepsPerBar + step) ?? []
                  const strength = hits.reduce((level, note) => Math.max(level, note.velocity), 0)
                  return (
                    <button
                      key={step}
                      className="drum-step"
                      disabled={recording || step > lastStep}
                      data-cell={index}
                      data-beat={step % 4 === 0}
                      aria-label={pad.name + ' step ' + (step + 1)}
                      aria-pressed={hits.length > 0}
                      title={hits.length ? 'Velocity ' + Math.round(strength * 127) : undefined}
                      tabIndex={index === cursor ? 0 : -1}
                      style={{ '--strength': strength } as CSSProperties}
                      onFocus={() => setCell(index)}
                      onKeyDown={(event) => moveFocus(event, row, step)}
                      onClick={() => {
                        change((draft) => {
                          draft.notes = editDrumStep(
                            draft,
                            hits,
                            pad.pitch,
                            firstBeat + step * beatsPerStep,
                            velocity / 127,
                            velocityMode,
                          )
                        })
                        if (!hits.length || velocityMode) preview(pad)
                      }}
                    />
                  )
                })}
              </div>
            )
          })}
        </div>
      </div>
      <small className="piano-tip">
        {recording
          ? 'Play the pads. Press R or Stop to finish recording.'
          : velocityMode
            ? 'Click a step to set its velocity.'
            : 'Toggle steps or play pads with A S D F G H J K.'}
      </small>
      {sampler && editingPad && (
        <SamplerPads track={track} initialPad={editingPad} close={() => setEditingPad(undefined)} />
      )}
      {sampler && showKits && <SamplerKits track={track} close={() => setShowKits(false)} />}
      {grooves && (
        <Dialog title="Drum grooves" close={() => setGrooves(false)}>
          <div className="small-actions">
            <button
              disabled={
                !clip.notes.some((note) => note.beat >= firstBeat && note.beat < firstBeat + 4)
              }
              onClick={() => {
                copyBar(copyDrumBar(clip, bar))
                setGrooves(false)
              }}
            >
              <Copy aria-hidden="true" /> Copy bar
            </button>
            <button disabled={!copiedBar.length} onClick={() => loadBar(copiedBar)}>
              <ClipboardPaste aria-hidden="true" /> Paste bar
            </button>
          </div>
          <p className="backup-note">
            Loading a groove or pasting replaces the hits in bar {bar + 1}.
          </p>
          {drumGrooves.map((groove) => (
            <button
              key={groove.name}
              className="choice"
              aria-label={'Load ' + groove.name}
              onClick={() => loadBar(groove.hits)}
            >
              <Drum aria-hidden="true" />
              <span>
                <strong>{groove.name}</strong>
                <small>{groove.description}</small>
              </span>
            </button>
          ))}
        </Dialog>
      )}
    </div>
  )
}
