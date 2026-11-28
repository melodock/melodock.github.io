import { useRef, useState } from 'react'
import { AudioLines, Play, Trash2, Upload } from 'lucide-react'
import { drumPads, type DrumPad } from '../project/drums'
import type { SamplePad, Track } from '../project/model'
import { clipGainLimit } from '../project/regions'
import { assignSamplePad, edit, engine } from '../project/session'
import { Dialog } from './controls'
import { Field } from './Inspector'
import { RegionArt } from './RegionArt'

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
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)
  const sample = track.samplePads?.find((candidate) => candidate.pitch === pad.pitch)
  const source = sample && engine.buffers.get(sample.asset)
  const end = sample && sample.offset + sample.seconds
  const name = pad.name

  async function load(files: FileList, target: DrumPad) {
    if (!files.length || loading) return
    setPad(target)
    if (files.length !== 1) {
      setError('Choose one audio file for each pad.')
      return
    }
    setLoading(true)
    setError('')
    try {
      await assignSamplePad(track.id, target.pitch, files[0])
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not load the sample.')
    } finally {
      setLoading(false)
    }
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
    <Dialog title="Sampler pads" className="sampler-dialog" close={close}>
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
              disabled={loading}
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
              disabled={loading}
              onClick={() => fileInput.current?.click()}
            >
              <Upload aria-hidden="true" /> {sample ? 'Replace' : 'Load sample'}
            </button>
            {sample && (
              <>
                <button
                  className="icon-btn"
                  type="button"
                  aria-label={'Audition ' + name + ' sample'}
                  title="Audition sample"
                  disabled={loading}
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
                  disabled={loading}
                  onClick={() => change(() => undefined)}
                >
                  <Trash2 aria-hidden="true" />
                </button>
              </>
            )}
          </div>
        </div>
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
                disabled={loading}
                onCommit={(offset) => change((pad) => ({ ...pad, offset, seconds: end - offset }))}
              />
              <Field
                label="End (s)"
                value={end}
                min={Math.min(source.duration, sample.offset + 1 / source.sampleRate)}
                max={source.duration}
                disabled={loading}
                onCommit={(end) => change((pad) => ({ ...pad, seconds: end - pad.offset }))}
              />
              <Field
                label="Gain (dB)"
                value={sample.gainDb}
                min={-clipGainLimit}
                max={clipGainLimit}
                disabled={loading}
                onCommit={(gainDb) => change((pad) => ({ ...pad, gainDb }))}
              />
            </div>
          </>
        ) : (
          <p className="sampler-empty">
            <AudioLines aria-hidden="true" /> Drop an audio file on a pad or choose Load sample.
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
      {loading && (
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
