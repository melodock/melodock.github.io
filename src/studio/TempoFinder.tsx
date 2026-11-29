import { useEffect, useRef, useState } from 'react'
import { ScanLine, Timer, AudioLines } from 'lucide-react'
import type { AudioClip } from '../project/model'
import { analyzeClipTempo, changeProjectTempo, fitClipTempo } from '../project/session'
import { Dialog } from './controls'

const ranges = [
  { label: 'Automatic · 45–240 BPM', min: 45, max: 240 },
  { label: 'Slow · 45–90 BPM', min: 45, max: 90 },
  { label: 'Medium · 75–150 BPM', min: 75, max: 150 },
  { label: 'Fast · 120–240 BPM', min: 120, max: 240 },
]
type TempoTask = 'analyzing' | 'fitting'

export function TempoFinder({
  trackId,
  clip,
  projectBpm,
  close,
}: {
  trackId: string
  clip: AudioClip
  projectBpm: number
  close: () => void
}) {
  const [rangeIndex, setRangeIndex] = useState(0)
  const [results, setResults] = useState<number[] | null>(null)
  const [entered, setEntered] = useState<string>()
  const [working, setWorking] = useState<TempoTask>()
  const [error, setError] = useState('')
  const request = useRef<AbortController>(null)
  useEffect(() => () => request.current?.abort(), [])
  const { min, max } = ranges[rangeIndex]
  const matches = results?.filter((candidate) => candidate >= min && candidate <= max).slice(0, 4)
  const value = entered ?? String(matches?.[0] ?? '')
  const bpm = Number(value)
  const canApply = !working && Number.isFinite(bpm) && bpm >= 20 && bpm <= 400 && bpm !== projectBpm

  async function run(action: TempoTask, work: (signal: AbortSignal) => Promise<void>) {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    setWorking(action)
    setError('')
    try {
      await work(controller.signal)
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(cause instanceof Error ? cause.message : 'Audio processing failed. Try again.')
    } finally {
      request.current = null
      if (!controller.signal.aborted) setWorking(undefined)
    }
  }

  return (
    <Dialog
      title="BPM Finder"
      className="tempo-finder"
      close={() => {
        request.current?.abort()
        close()
      }}
    >
      <p className="tempo-clip-name">{clip.name}</p>
      <p className="tempo-help">
        Find a steady beat in this clip. Choose a range to check half-time or double-time tempos.
      </p>
      <div className="tempo-search">
        <label className="field">
          Tempo range
          <select
            disabled={!!working}
            value={rangeIndex}
            onChange={(event) => {
              setRangeIndex(Number(event.currentTarget.value))
              setEntered(undefined)
            }}
          >
            {ranges.map(({ label }, index) => (
              <option key={label} value={index}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button
          className="text-btn bordered"
          type="button"
          disabled={!!working}
          onClick={() =>
            void run('analyzing', async (signal) => {
              setEntered(undefined)
              setResults(await analyzeClipTempo(trackId, clip.id, signal))
            })
          }
        >
          <ScanLine /> {working === 'analyzing' ? 'Analyzing…' : 'Analyze clip'}
        </button>
      </div>
      {working === 'analyzing' || matches ? (
        <div className="tempo-results">
          <div role="status">
            {working === 'analyzing'
              ? 'Analyzing audio…'
              : matches?.length
                ? 'Suggested tempos'
                : results?.length
                  ? 'No matching tempo in this range. Try a wider range.'
                  : 'No steady beat found. Try a longer rhythmic clip or enter the BPM.'}
          </div>
          {working !== 'analyzing' && !!matches?.length && (
            <div className="small-actions" role="group" aria-label="Suggested tempos">
              {matches.map((match) => (
                <button
                  key={match}
                  disabled={!!working}
                  type="button"
                  aria-pressed={bpm === match}
                  onClick={() => setEntered(String(match))}
                >
                  {match} BPM
                </button>
              ))}
            </div>
          )}
        </div>
      ) : null}
      <div className="tempo-values">
        <label className="field">
          Clip BPM
          <input
            type="number"
            min={20}
            max={400}
            step="any"
            placeholder="Enter BPM"
            disabled={!!working}
            value={value}
            onChange={(event) => setEntered(event.currentTarget.value)}
          />
        </label>
        <div className="tempo-current">
          Project tempo
          <strong>{projectBpm} BPM</strong>
        </div>
      </div>
      <p className="tempo-help">
        Fitting stretches this clip to the project tempo and keeps its pitch.
      </p>
      {error && (
        <p className="tempo-error" role="alert">
          {error}
        </p>
      )}
      {working === 'fitting' && (
        <p className="tempo-help" role="status">
          Stretching the clip…
        </p>
      )}
      <div className="tempo-actions">
        <button
          className="text-btn bordered"
          type="button"
          disabled={!canApply}
          onClick={() => {
            changeProjectTempo(bpm)
            close()
          }}
        >
          <Timer /> Use as project BPM
        </button>
        <button
          className="primary"
          type="button"
          disabled={!canApply}
          onClick={() =>
            void run('fitting', async (signal) => {
              await fitClipTempo(trackId, clip.id, bpm, signal)
              close()
            })
          }
        >
          <AudioLines /> Fit clip to project
        </button>
      </div>
    </Dialog>
  )
}
