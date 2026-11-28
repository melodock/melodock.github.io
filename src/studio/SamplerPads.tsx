import { useEffect, useRef, useState } from 'react'
import { AudioLines, Mic, Play, Square, Trash2, Upload } from 'lucide-react'
import { canRecord, record, type Capture } from '../audio/record'
import { samplePlaybackDuration } from '../audio/sampler'
import { drumPads, type DrumPad } from '../project/drums'
import { sampleCentLimit, sampleSemitoneLimit, type SamplePad, type Track } from '../project/model'
import { clipGainLimit } from '../project/regions'
import { assignPadRecording, assignSamplePad, edit, engine } from '../project/session'
import { Dialog } from './controls'
import { Field } from './Inspector'
import { RegionArt } from './RegionArt'

type Activity = 'idle' | 'decoding' | 'opening' | 'recording' | 'finishing'

export function SamplerPads({
  track,
  initialPad,
  close,
}: {
  track: Track
  initialPad: DrumPad
  close: () => void
}) {
  const [pad, setPad] = useState(initialPad)
  const [activity, setActivity] = useState<Activity>('idle')
  const [elapsed, setElapsed] = useState(0)
  const [error, setError] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)
  const operation = useRef<AbortController>(undefined)
  const capture = useRef<Capture>(undefined)
  const sample = track.samplePads?.find((candidate) => candidate.pitch === pad.pitch)
  const source = sample && engine.buffers.get(sample.asset)
  const end = sample && sample.offset + sample.seconds
  const name = pad.name
  const busy = activity !== 'idle'
  const microphoneAvailable = canRecord()

  useEffect(() => {
    const cancel = () => operation.current?.abort()
    window.addEventListener('pagehide', cancel)
    return () => {
      window.removeEventListener('pagehide', cancel)
      cancel()
    }
  }, [])

  useEffect(() => {
    if (activity !== 'recording') return
    const start = performance.now()
    const timer = window.setInterval(
      () => setElapsed(Math.floor((performance.now() - start) / 1000)),
      250,
    )
    return () => window.clearInterval(timer)
  }, [activity])

  async function perform(next: Activity, work: (signal: AbortSignal) => Promise<void>) {
    if (operation.current) return
    const request = new AbortController()
    operation.current = request
    setActivity(next)
    setError('')
    try {
      await work(request.signal)
    } catch (cause) {
      if (request.signal.aborted) return
      if (cause instanceof DOMException && cause.name === 'NotAllowedError')
        setError('Microphone access was denied. Allow it in your browser to record a sample.')
      else if (cause instanceof DOMException && cause.name === 'NotFoundError')
        setError('No microphone was found. Connect an input device and try again.')
      else setError(cause instanceof Error ? cause.message : 'Could not prepare the sample.')
    } finally {
      if (operation.current === request) {
        operation.current = undefined
        capture.current = undefined
        setActivity('idle')
      }
    }
  }

  function load(files: FileList, target: DrumPad) {
    if (!files.length || operation.current) return
    setPad(target)
    if (files.length !== 1) {
      setError('Choose one audio file for each pad.')
      return
    }
    const file = files[0]
    void perform('decoding', (signal) => assignSamplePad(track.id, target.pitch, file, signal))
  }

  function beginRecording() {
    void perform('opening', async (signal) => {
      const take = await record(signal)
      signal.throwIfAborted()
      capture.current = take
      setElapsed(0)
      setActivity('recording')
      const blob = await take.finished
      if (capture.current === take) throw new Error('The microphone disconnected during recording.')
      await assignPadRecording(track.id, pad, blob, signal)
    })
  }

  function finishRecording() {
    const take = capture.current
    if (!take) return
    capture.current = undefined
    setActivity('finishing')
    void take.stop().catch(() => {})
  }

  function discardRecording() {
    operation.current?.abort()
    operation.current = undefined
    capture.current = undefined
    setActivity('idle')
  }

  function change(update: (pad: SamplePad) => SamplePad | undefined) {
    edit((project) => {
      const lane = project.tracks.find((candidate) => candidate.id === track.id)
      if (!lane?.samplePads) return
      lane.samplePads = lane.samplePads.flatMap((sample) => {
        if (sample.pitch !== pad.pitch) return [sample]
        const next = update(sample)
        return next ? [next] : []
      })
      if (!lane.samplePads.length) delete lane.samplePads
    })
  }

  return (
    <Dialog
      title="Sampler pads"
      className="sampler-dialog"
      close={() => {
        operation.current?.abort()
        close()
      }}
    >
      <div className="sampler-slots" role="group" aria-label="Sample slots">
        {drumPads.map((candidate) => {
          const assigned = track.samplePads?.find((item) => item.pitch === candidate.pitch)
          return (
            <button
              key={candidate.pitch}
              type="button"
              className="sampler-slot"
              aria-pressed={candidate.pitch === pad.pitch}
              aria-label={candidate.name + ' pad'}
              disabled={busy}
              onClick={() => {
                setPad(candidate)
                setError('')
              }}
              onDragOver={(event) => {
                if (event.dataTransfer.types.includes('Files')) event.preventDefault()
              }}
              onDrop={(event) => {
                event.preventDefault()
                event.stopPropagation()
                void load(event.dataTransfer.files, candidate)
              }}
            >
              <span>
                {candidate.name} <kbd>{candidate.key}</kbd>
              </span>
              <small title={assigned?.name}>{assigned?.name ?? 'Empty'}</small>
            </button>
          )
        })}
      </div>
      <section className="sampler-edit" aria-label={name + ' sample'}>
        <div className="sampler-heading">
          <div>
            <strong>{name}</strong>
            {sample && <small title={sample.name}>{sample.name}</small>}
          </div>
          <div className="sampler-actions">
            <button
              className="text-btn bordered"
              type="button"
              aria-label={(sample ? 'Replace ' : 'Load ') + name + ' sample'}
              disabled={busy}
              onClick={() => fileInput.current?.click()}
            >
              <Upload aria-hidden="true" /> {sample ? 'Replace' : 'Load sample'}
            </button>
            {microphoneAvailable && (
              <button
                className="text-btn bordered sampler-mic"
                type="button"
                aria-label={'Record ' + name + ' sample'}
                title="Record a sample from the microphone"
                disabled={busy}
                onClick={beginRecording}
              >
                <Mic aria-hidden="true" /> <span>Record</span>
              </button>
            )}
            {sample && (
              <>
                <button
                  className="icon-btn"
                  type="button"
                  aria-label={'Audition ' + name + ' sample'}
                  title="Audition sample"
                  disabled={busy}
                  onClick={() => {
                    void engine
                      .audition(pad.pitch, track.id, sample.seconds, 1)
                      .catch((error: unknown) => {
                        setError(
                          error instanceof Error ? error.message : 'Could not play the sample.',
                        )
                      })
                  }}
                >
                  <Play aria-hidden="true" />
                </button>
                <button
                  className="icon-btn"
                  type="button"
                  aria-label={'Clear ' + name + ' sample'}
                  title="Clear sample"
                  disabled={busy}
                  onClick={() => change(() => undefined)}
                >
                  <Trash2 aria-hidden="true" />
                </button>
              </>
            )}
          </div>
        </div>
        {(activity === 'opening' || activity === 'recording' || activity === 'finishing') && (
          <div className="sampler-capture">
            <span
              className="sampler-capture-status"
              data-recording={activity === 'recording'}
              role="status"
            >
              {activity === 'opening' && 'Waiting for microphone…'}
              {activity === 'recording' && 'Recording ' + name}
              {activity === 'finishing' && 'Preparing recording…'}
            </span>
            {activity === 'recording' && (
              <>
                <time aria-label="Recording time">
                  {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, '0')}
                </time>
                <button className="text-btn bordered" type="button" onClick={finishRecording}>
                  <Square aria-hidden="true" /> Stop and use
                </button>
              </>
            )}
            {activity !== 'finishing' && (
              <button className="text-btn bordered" type="button" onClick={discardRecording}>
                Discard
              </button>
            )}
          </div>
        )}
        {sample && source && end !== undefined ? (
          <>
            <div className="sampler-wave">
              <RegionArt
                clip={{ ...sample, kind: 'audio', id: sample.asset, start: 0 }}
                color={track.color}
              />
            </div>
            <div className="sampler-fields">
              <Field
                label="Start (s)"
                value={sample.offset}
                min={0}
                max={Math.max(0, end - 1 / source.sampleRate)}
                disabled={busy}
                onCommit={(offset) => change((pad) => ({ ...pad, offset, seconds: end - offset }))}
              />
              <Field
                label="End (s)"
                value={end}
                min={Math.min(source.duration, sample.offset + 1 / source.sampleRate)}
                max={source.duration}
                disabled={busy}
                onCommit={(end) => change((pad) => ({ ...pad, seconds: end - pad.offset }))}
              />
              <Field
                label="Gain (dB)"
                value={sample.gainDb}
                min={-clipGainLimit}
                max={clipGainLimit}
                disabled={busy}
                onCommit={(gainDb) => change((pad) => ({ ...pad, gainDb }))}
              />
            </div>
            <div className="sampler-fields">
              <Field
                label="Pitch (semitones)"
                value={sample.tuneSemitones ?? 0}
                min={-sampleSemitoneLimit}
                max={sampleSemitoneLimit}
                step="1"
                disabled={busy}
                onCommit={(tuneSemitones) =>
                  change((pad) => ({ ...pad, tuneSemitones: tuneSemitones || undefined }))
                }
              />
              <Field
                label="Fine (cents)"
                value={sample.tuneCents ?? 0}
                min={-sampleCentLimit}
                max={sampleCentLimit}
                step="1"
                disabled={busy}
                onCommit={(tuneCents) =>
                  change((pad) => ({ ...pad, tuneCents: tuneCents || undefined }))
                }
              />
              <dl className="field sampler-duration">
                <dt>One-shot length</dt>
                <dd>{Number(samplePlaybackDuration(sample, source).toFixed(4))} s</dd>
              </dl>
            </div>
          </>
        ) : (
          <p className="sampler-empty">
            <AudioLines aria-hidden="true" />
            {microphoneAvailable
              ? 'Drop an audio file on a pad, load a file or record from the microphone.'
              : 'Drop an audio file on a pad or choose Load sample.'}
          </p>
        )}
      </section>
      <input
        ref={fileInput}
        type="file"
        aria-label="Sample audio file"
        accept="audio/*,.wav,.aiff,.aif,.flac,.mp3,.ogg,.opus,.m4a"
        hidden
        onChange={(event) => {
          if (event.currentTarget.files) void load(event.currentTarget.files, pad)
          event.currentTarget.value = ''
        }}
      />
      {activity === 'decoding' && (
        <p role="status" className="backup-note">
          Decoding sample…
        </p>
      )}
      {error && (
        <p role="alert" className="instrument-error">
          {error}
        </p>
      )}
    </Dialog>
  )
}
