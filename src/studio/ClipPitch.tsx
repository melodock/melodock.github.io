import { useState } from 'react'
import { AudioLines, Music2, ScanLine } from 'lucide-react'
import { Field } from './controls'
import {
  clipPitchLimit,
  isMusicalKey,
  matchableKey,
  musicalKeys,
  semitonesBetween,
  transposeKey,
  type MusicalKey,
} from '../project/musical-key'
import type { AudioClip } from '../project/model'
import {
  analyzeClipKey,
  changeClipSourceKey,
  changeProjectKey,
  run,
  transposeClip,
} from '../project/session'

export function ClipPitch({
  trackId,
  clip,
  projectKey,
}: {
  trackId: string
  clip: AudioClip
  projectKey?: MusicalKey
}) {
  const [suggestions, setSuggestions] = useState<MusicalKey[] | null>(null)
  const shift = clip.pitchSemitones ?? 0
  const source = clip.sourceKey
  const currentKey = source && transposeKey(source, shift)
  const mode = source?.split(' ')[1]
  const destination = source && projectKey && matchableKey(source, projectKey)
  const transpose = (semitones: number) =>
    void run('Rendering clip pitch', () => transposeClip(trackId, clip.id, semitones))
  function setSourceKey(key: MusicalKey | undefined) {
    changeClipSourceKey(trackId, clip.id, key)
    setSuggestions(null)
  }
  function detect() {
    setSuggestions(null)
    void run('Analyzing clip key', async () => {
      setSuggestions(await analyzeClipKey(trackId, clip.id))
    })
  }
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
              setSourceKey(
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
      <div className="small-actions clip-key-actions">
        <button type="button" onClick={detect}>
          <ScanLine /> Suggest source key
        </button>
        {currentKey && currentKey !== projectKey && (
          <button type="button" onClick={() => changeProjectKey(currentKey)}>
            <Music2 /> Set as project key
          </button>
        )}
        {destination && source && (
          <button
            type="button"
            disabled={currentKey === destination}
            onClick={() => transpose(semitonesBetween(source, destination))}
          >
            <AudioLines /> Match project key
          </button>
        )}
      </div>
      {suggestions && (
        <div className="clip-key-result">
          <span role="status">
            {suggestions.length === 0
              ? 'No clear key. Try a longer section with several notes or set the source key manually.'
              : suggestions.length === 1
                ? `Suggested source key: ${suggestions[0]}`
                : `Possible source keys: ${suggestions.join(' or ')}`}
          </span>
          {!!suggestions.length && (
            <div className="small-actions">
              {suggestions.map((key) => (
                <button key={key} type="button" onClick={() => setSourceKey(key)}>
                  Use {key}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      <p className="clip-pitch-hint">
        {projectKey
          ? destination && destination !== projectKey
            ? `Project key: ${projectKey}. This clip matches to ${destination}, its relative key.`
            : `Project key: ${projectKey}.${source ? '' : ' Set the source key to match this clip.'}`
          : 'Set a project key here or in Projects. Transposition keeps the clip length.'}
      </p>
    </div>
  )
}
