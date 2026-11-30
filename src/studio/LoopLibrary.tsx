import { useEffect, useId, useRef, useState } from 'react'
import { Play, Plus, Search, Square } from 'lucide-react'
import { previewLibraryLoops, type LibraryCue } from '../audio/loop-library'
import { loopCategories, loopPacks } from '../project/loop-catalog'
import {
  keyCompatible,
  loopKeyMatch,
  packLayers,
  type LibraryLoop,
  type LoopPack,
} from '../project/loop-library'
import type { MusicalKey } from '../project/musical-key'
import { addLibraryLoops, engine } from '../project/session'
import { Dialog, IconButton } from './controls'

export function LoopLibrary({
  bpm,
  projectKey,
  at,
  running,
  getCue,
  onAdded,
  close,
}: {
  bpm: number
  projectKey?: MusicalKey
  at: number
  running: boolean
  getCue: (bars: number) => LibraryCue | undefined
  onAdded: (addition: Awaited<ReturnType<typeof addLibraryLoops>>, launch: boolean) => void
  close: () => void
}) {
  const [query, setQuery] = useState('')
  const [packId, setPackId] = useState('')
  const [category, setCategory] = useState('')
  const [compatibleOnly, setCompatibleOnly] = useState(false)
  const [nearbyOnly, setNearbyOnly] = useState(false)
  const [matchKey, setMatchKey] = useState(!!projectKey)
  const [launch, setLaunch] = useState(false)
  const [previewing, setPreviewing] = useState('')
  const [adding, setAdding] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const filterId = useId()
  const preview = useRef<AbortController>(undefined)
  const insertion = useRef<AbortController>(undefined)
  const key = matchKey ? projectKey : undefined

  useEffect(
    () => () => {
      preview.current?.abort()
      insertion.current?.abort()
    },
    [],
  )

  function stopPreview() {
    preview.current?.abort()
    preview.current = undefined
    setPreviewing('')
  }

  async function audition(pack: LoopPack, loop?: LibraryLoop) {
    const id = loop?.file ?? pack.id
    const wasPlaying = previewing === id
    stopPreview()
    setError('')
    if (wasPlaying) return
    const request = new AbortController()
    preview.current = request
    setPreviewing(id)
    try {
      await previewLibraryLoops(
        engine.init(),
        engine.master!,
        loop ? [loop] : packLayers(pack),
        pack,
        { bpm, key },
        request.signal,
        getCue,
      )
    } catch (cause) {
      if (!request.signal.aborted)
        setError(cause instanceof Error ? cause.message : 'The preview is unavailable.')
    } finally {
      if (preview.current === request) {
        request.abort()
        preview.current = undefined
        setPreviewing('')
      }
    }
  }

  const bar = at / 4 + 1
  async function add(pack: LoopPack, loop?: LibraryLoop) {
    if (insertion.current) return
    stopPreview()
    setError('')
    const request = new AbortController()
    insertion.current = request
    setAdding(true)
    const name = loop?.name ?? pack.name
    setNotice('Adding ' + name + '…')
    try {
      const addition = await addLibraryLoops(pack, loop, at, key, request.signal)
      if (request.signal.aborted) return
      onAdded(addition, launch)
      setNotice(
        launch ? name + ' added and queued on the launcher.' : name + ' added at bar ' + bar + '.',
      )
    } catch (cause) {
      if (!request.signal.aborted) {
        setNotice('')
        setError(cause instanceof Error ? cause.message : 'Could not add the loops.')
      }
    } finally {
      if (insertion.current === request) {
        insertion.current = undefined
        if (!request.signal.aborted) setAdding(false)
        request.abort()
      }
    }
  }

  const terms = query.trim().toLowerCase().split(/\s+/)
  const results = loopPacks
    .filter(
      (pack) =>
        (!packId || pack.id === packId) && (!nearbyOnly || Math.abs(pack.bpm - bpm) / bpm <= 0.25),
    )
    .flatMap((pack) => {
      const compatible = !projectKey || keyCompatible(pack, projectKey)
      const loops = pack.loops.filter((loop) => {
        const text = [loop.name, loop.category, pack.name, pack.key, pack.style, pack.bpm]
          .join(' ')
          .toLowerCase()
        return (
          (!compatibleOnly || compatible || !loop.tonal) &&
          (!category || category === loop.category) &&
          terms.every((term) => text.includes(term))
        )
      })
      return loops.length ? [{ pack, loops, fullPack: !compatibleOnly || compatible }] : []
    })

  return (
    <Dialog title="Loop library" className="loop-library" close={close}>
      <div className="loop-library-toolbar">
        <label className="instrument-search">
          <Search aria-hidden="true" />
          <input
            type="search"
            aria-label="Search loops"
            placeholder="Search loops, styles or instruments"
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
          />
        </label>
        <div className="field">
          <label htmlFor={filterId + '-pack'}>Pack</label>
          <select
            id={filterId + '-pack'}
            value={packId}
            onChange={(event) => setPackId(event.currentTarget.value)}
          >
            <option value="">All packs</option>
            {loopPacks.map((pack) => (
              <option key={pack.id} value={pack.id}>
                {pack.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={filterId + '-sound'}>Sound</label>
          <select
            id={filterId + '-sound'}
            value={category}
            onChange={(event) => setCategory(event.currentTarget.value)}
          >
            <option value="">All sounds</option>
            {loopCategories.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </div>
      </div>
      <div className="loop-library-options">
        <label>
          <input
            type="checkbox"
            disabled={!projectKey}
            checked={compatibleOnly}
            onChange={(event) => setCompatibleOnly(event.target.checked)}
          />{' '}
          Compatible sounds
        </label>
        <label>
          <input
            type="checkbox"
            checked={nearbyOnly}
            onChange={(event) => setNearbyOnly(event.target.checked)}
          />{' '}
          Nearby tempo
        </label>
        <label>
          <input
            type="checkbox"
            disabled={!projectKey || adding}
            checked={matchKey}
            onChange={(event) => {
              stopPreview()
              setMatchKey(event.target.checked)
            }}
          />
          {projectKey ? 'Match ' + projectKey : 'Match project key'}
        </label>
        <label>
          <input
            type="checkbox"
            disabled={adding}
            checked={launch}
            onChange={(event) => setLaunch(event.target.checked)}
          />{' '}
          Queue after adding
        </label>
        {previewing && (
          <button className="text-btn bordered" onClick={stopPreview}>
            Stop preview
          </button>
        )}
      </div>
      <p className="loop-library-placement">
        Adds new tracks at bar {bar}. Matches {bpm} BPM.
        {running
          ? ' Preview follows the next launcher bar.'
          : !projectKey
            ? ' Set a project key to match tonal sounds.'
            : ''}
      </p>
      {notice && (
        <p className="loop-library-notice" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="loop-library-results">
        {!results.length && <p className="loop-library-placement">No loops match those filters.</p>}
        {results.map(({ pack, loops, fullPack }) => (
          <section className="loop-pack" key={pack.id} aria-label={pack.name}>
            <div className="loop-pack-heading">
              <div>
                <h3>{pack.name}</h3>
                <p>
                  {pack.style} · {pack.bpm} BPM · {pack.key}
                </p>
                <p className="loop-pack-description">{pack.description}</p>
              </div>
              {fullPack && (
                <div className="loop-pack-actions">
                  <button
                    className="text-btn bordered"
                    aria-label={
                      (previewing === pack.id ? 'Stop preview of ' : 'Preview ') +
                      pack.name +
                      ' pack'
                    }
                    disabled={adding}
                    onClick={() => void audition(pack)}
                  >
                    {previewing === pack.id ? (
                      <Square aria-hidden="true" />
                    ) : (
                      <Play aria-hidden="true" />
                    )}
                    {previewing === pack.id ? 'Stop pack' : 'Preview pack'}
                  </button>
                  <button
                    className="text-btn bordered"
                    aria-label={'Add ' + pack.name + ' pack'}
                    disabled={adding}
                    onClick={() => void add(pack)}
                  >
                    <Plus aria-hidden="true" /> Add pack
                  </button>
                </div>
              )}
            </div>
            <ul className="loop-pack-items">
              {loops.map((loop) => {
                const { sourceKey, semitones } = loopKeyMatch(pack, loop, key)
                const bars = loop.bars ?? pack.bars
                return (
                  <li key={loop.file}>
                    <IconButton
                      label={
                        (previewing === loop.file ? 'Stop preview of ' : 'Preview ') + loop.name
                      }
                      disabled={adding}
                      onClick={() => void audition(pack, loop)}
                    >
                      {previewing === loop.file ? (
                        <Square aria-hidden="true" />
                      ) : (
                        <Play aria-hidden="true" />
                      )}
                    </IconButton>
                    <span>{loop.name}</span>
                    <small>
                      {loop.category} · {bars} {bars === 1 ? 'bar' : 'bars'}
                      {sourceKey ? ' · ' + sourceKey : ' · Unpitched'}
                      {semitones ? ' (' + (semitones > 0 ? '+' : '') + semitones + ')' : ''}
                    </small>
                    <IconButton
                      label={'Add ' + loop.name}
                      disabled={adding}
                      onClick={() => void add(pack, loop)}
                    >
                      <Plus aria-hidden="true" />
                    </IconButton>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
    </Dialog>
  )
}
