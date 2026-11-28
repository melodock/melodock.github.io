import { useEffect, useRef, useState } from 'react'
import {
  AudioLines,
  AudioWaveform,
  Check,
  Drum,
  Guitar,
  Layers,
  ListMusic,
  Music2,
  Piano,
  Play,
  Plus,
  Search,
  Square,
  Waves,
  Wind,
} from 'lucide-react'
import {
  defaultInstrument,
  getInstrument,
  instrumentFamilies,
  instrumentIds,
  isDrumKit,
  isSampledInstrument,
  samplerInstrument,
  usesPadEditor,
  type InstrumentFamily,
  type InstrumentId,
} from '../project/instruments'
import type { Track } from '../project/model'
import { engine } from '../project/session'
import { Dialog, IconButton } from './controls'

const familyIcons = {
  All: ListMusic,
  Keys: Piano,
  Bass: AudioLines,
  Plucks: Guitar,
  Strings: Music2,
  Winds: Wind,
  Brass: AudioWaveform,
  Leads: Waves,
  Pads: Layers,
  Mallets: AudioLines,
  Drums: Drum,
}

const sources = ['All sounds', 'Recorded', 'Synths', 'Drum kits'] as const
type SoundSource = (typeof sources)[number]

function soundSource(id: InstrumentId): Exclude<SoundSource, 'All sounds'> {
  if (isSampledInstrument(id)) return 'Recorded'
  return isDrumKit(id) ? 'Drum kits' : 'Synths'
}

export function InstrumentLibrary({
  track,
  choose,
  close,
}: {
  track?: Track
  choose: (id: InstrumentId) => void
  close: () => void
}) {
  const current = track ? (track.instrument ?? defaultInstrument) : undefined
  const [family, setFamily] = useState<InstrumentFamily | 'All'>(() =>
    usesPadEditor(current) ? 'Drums' : 'All',
  )
  const [query, setQuery] = useState('')
  const [source, setSource] = useState<SoundSource>('All sounds')
  const [previewing, setPreviewing] = useState<InstrumentId>()
  const [loading, setLoading] = useState<InstrumentId>()
  const [error, setError] = useState('')
  const preview = useRef<AbortController | undefined>(undefined)
  const selection = useRef<AbortController | undefined>(undefined)

  useEffect(
    () => () => {
      preview.current?.abort()
      selection.current?.abort()
    },
    [],
  )

  function select(id: InstrumentId) {
    if (selection.current) return
    if (!isSampledInstrument(id) && !isDrumKit(id)) {
      choose(id)
      return
    }
    const request = new AbortController()
    selection.current = request
    setLoading(id)
    setError('')
    void engine
      .prepareInstrument(id)
      .then(() => {
        if (!request.signal.aborted) choose(id)
      })
      .catch((error: unknown) => {
        if (!request.signal.aborted)
          setError(error instanceof Error ? error.message : 'Instrument is unavailable.')
      })
      .finally(() => {
        if (!request.signal.aborted) {
          selection.current = undefined
          setLoading(undefined)
        }
      })
  }

  function togglePreview(id: InstrumentId) {
    preview.current?.abort()
    setError('')
    if (previewing === id) {
      setPreviewing(undefined)
      return
    }
    const request = new AbortController()
    preview.current = request
    setPreviewing(id)
    void engine
      .previewInstrument(id, request.signal)
      .catch((error: unknown) => {
        if (!request.signal.aborted)
          setError(error instanceof Error ? error.message : 'Audio preview is unavailable.')
      })
      .finally(() => {
        if (!request.signal.aborted) setPreviewing(undefined)
      })
  }

  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean)
  const matches = instrumentIds.filter((id) => {
    const item = getInstrument(id)
    const origin = soundSource(id)
    const searchable = [item.name, item.family, origin, item.description].join(' ').toLowerCase()
    return (
      (family === 'All' || item.family === family) &&
      (source === 'All sounds' || origin === source) &&
      words.every((word) => searchable.includes(word))
    )
  })

  return (
    <Dialog title="Instrument library" className="instrument-library" close={close}>
      <div className="instrument-library-toolbar">
        <label className="instrument-search">
          <Search aria-hidden="true" />
          <input
            type="search"
            aria-label="Search instruments"
            placeholder="Search instruments"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        {track && (
          <small className="instrument-target">
            Track <strong>{track.name}</strong>
          </small>
        )}
      </div>
      <div className="instrument-source-filters" role="group" aria-label="Sound source">
        {sources.map((name) => (
          <button
            type="button"
            key={name}
            aria-pressed={source === name}
            onClick={() => setSource(name)}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="instrument-browser">
        <div className="instrument-families" role="group" aria-label="Instrument categories">
          {(['All', ...instrumentFamilies] as const).map((name) => {
            const Icon = familyIcons[name]
            return (
              <button
                key={name}
                type="button"
                aria-pressed={family === name}
                onClick={() => setFamily(name)}
              >
                <Icon aria-hidden="true" /> {name}
              </button>
            )
          })}
        </div>
        <div className="instrument-results">
          <p className="instrument-result-count" role="status">
            {matches.length} {matches.length === 1 ? 'sound' : 'sounds'}
          </p>
          <ul className="instrument-list" aria-label="Matching instruments">
            {matches.map((id) => {
              const item = getInstrument(id)
              const active = previewing === id
              const assigned = current === id
              return (
                <li key={id} className={active ? 'previewing' : undefined}>
                  <IconButton
                    label={(active ? 'Stop preview of ' : 'Preview ') + item.name}
                    className="instrument-preview"
                    onClick={() => togglePreview(id)}
                  >
                    {active ? <Square /> : <Play />}
                  </IconButton>
                  <div className="instrument-info">
                    <div className="instrument-name">
                      <strong>{item.name}</strong>
                      {family === 'All' && <small>{item.family}</small>}
                      {source !== 'Recorded' && isSampledInstrument(id) && (
                        <small className="instrument-recorded">Recorded</small>
                      )}
                    </div>
                    <small>{item.description}</small>
                  </div>
                  {assigned ? (
                    <span className="instrument-current">
                      <Check aria-hidden="true" /> Current
                    </span>
                  ) : (
                    <button
                      className="text-btn bordered instrument-choose"
                      type="button"
                      aria-label={(track ? 'Use ' : 'Add ') + item.name}
                      disabled={loading !== undefined}
                      onClick={() => select(id)}
                    >
                      {loading === id ? (
                        'Loading…'
                      ) : track ? (
                        'Use'
                      ) : (
                        <>
                          <Plus aria-hidden="true" /> Add
                        </>
                      )}
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
          {matches.length === 0 && (
            <p className="instrument-empty">
              No matching sounds. Try a different search or category.
            </p>
          )}
        </div>
      </div>
      {track && current !== samplerInstrument && (
        <button
          className="choice instrument-sampler"
          type="button"
          disabled={loading !== undefined}
          aria-label="Use Sampler"
          onClick={() => select(samplerInstrument)}
        >
          <AudioLines aria-hidden="true" />
          <span>
            <strong>Sampler</strong>
            <small>Use your own audio on eight pads</small>
          </span>
        </button>
      )}
      {error && (
        <p className="instrument-error" role="alert">
          {error}
        </p>
      )}
    </Dialog>
  )
}
