import { Field } from './controls'
import {
  clipPitchLimit,
  isMusicalKey,
  musicalKeys,
  semitonesBetween,
  transposeKey,
  type MusicalKey,
} from '../project/musical-key'
import type { AudioClip } from '../project/model'
import { run, transposeClip } from '../project/session'

export function ClipPitch({
  trackId,
  clip,
  setKey,
}: {
  trackId: string
  clip: AudioClip
  setKey: (key: MusicalKey | undefined) => void
}) {
  const shift = clip.pitchSemitones ?? 0
  const source = clip.sourceKey
  const currentKey = source && transposeKey(source, shift)
  const mode = source?.split(' ')[1]
  const transpose = (semitones: number) =>
    void run('Rendering clip pitch', () => transposeClip(trackId, clip.id, semitones))
  return (
    <div className="clip-pitch">
      <h3>Pitch &amp; key</h3>
      <div className="inline-fields">
        <Field
          label="Pitch (semitones)"
          value={shift}
          min={-clipPitchLimit}
          max={clipPitchLimit}
          step="1"
          onCommit={transpose}
        />
        <label className="field">
          Source key
          <select
            aria-label="Source key"
            value={source ?? ''}
            onChange={(event) =>
              setKey(
                isMusicalKey(event.currentTarget.value) ? event.currentTarget.value : undefined,
              )
            }
          >
            <option value="">Unknown</option>
            {musicalKeys.map((key) => (
              <option key={key}>{key}</option>
            ))}
          </select>
        </label>
        <label className="field">
          Match key
          <select
            aria-label="Match key"
            disabled={!source}
            value={currentKey ?? ''}
            onChange={(event) => {
              const target = event.currentTarget.value
              if (source && isMusicalKey(target)) transpose(semitonesBetween(source, target))
            }}
          >
            <option value="" disabled>
              Set source key
            </option>
            {musicalKeys
              .filter((key) => key.endsWith(' ' + mode))
              .map((key) => (
                <option key={key}>{key}</option>
              ))}
          </select>
        </label>
      </div>
      <p className="clip-pitch-hint">
        Transpose without changing the clip length. Set a known source key to match the tonic of
        another part.
      </p>
    </div>
  )
}
