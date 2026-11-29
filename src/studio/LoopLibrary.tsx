import { useEffect, useId, useRef, useState } from 'react'
import { Play, Plus, Search, Square } from 'lucide-react'
import { previewLibraryLoop } from '../audio/loop-library'
import { loopCategories, loopPacks, type LibraryLoop, type LoopPack } from '../project/loop-library'
import { addLibraryLoops, engine } from '../project/session'
import { Dialog, IconButton } from './controls'

export function LoopLibrary({ bpm, at, close }: { bpm: number; at: number; close: () => void }) {
  const [query, setQuery] = useState('')
  const [packId, setPackId] = useState('')
  const [category, setCategory] = useState('')
  const [previewing, setPreviewing] = useState('')
  const [adding, setAdding] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const filterId = useId()
  const preview = useRef<AbortController>(undefined)
  const insertion = useRef<AbortController>(undefined)

  useEffect(
    () => () => {
      preview.current?.abort()
      insertion.current?.abort()
    },
    [],
  )

  async function audition(pack: LoopPack, loop: LibraryLoop) {
    preview.current?.abort()
    setError('')
    if (previewing === loop.file) {
      setPreviewing('')
      return
    }
    const request = new AbortController()
    preview.current = request
    setPreviewing(loop.file)
    try {
      const context = engine.init()
      await previewLibraryLoop(context, engine.master!, loop, pack, bpm, request.signal)
    } catch (cause) {
      if (!request.signal.aborted)
        setError(cause instanceof Error ? cause.message : 'The preview is unavailable.')
    } finally {
      if (!request.signal.aborted) setPreviewing('')
    }
  }

  const bar = at / 4 + 1
  async function add(pack: LoopPack, loop?: LibraryLoop) {
    if (insertion.current) return
    preview.current?.abort()
    setPreviewing('')
    setError('')
    const request = new AbortController()
    insertion.current = request
    setAdding(true)
    const name = loop?.name ?? pack.name
    setNotice('Adding ' + name + '…')
    try {
      await addLibraryLoops(pack, loop, at, request.signal)
      if (!request.signal.aborted) setNotice(name + ' added at bar ' + bar + '.')
    } catch (cause) {
      if (!request.signal.aborted) {
        setNotice('')
        setError(cause instanceof Error ? cause.message : 'Could not add the loops.')
      }
    } finally {
      if (!request.signal.aborted) {
        insertion.current = undefined
        setAdding(false)
      }
    }
  }

  const terms = query.trim().toLowerCase().split(/\s+/)
  const results = loopPacks
    .filter((pack) => !packId || pack.id === packId)
    .flatMap((pack) => {
      const loops = pack.loops.filter((loop) => {
        const text = [loop.name, loop.category, pack.name, pack.key, pack.style, pack.bpm]
          .join(' ')
          .toLowerCase()
        return (
          (!category || category === loop.category) && terms.every((term) => text.includes(term))
        )
      })
      return loops.length ? [{ pack, loops }] : []
    })

  return (
    <Dialog title="Loop library" className="loop-library" close={close}>
      <div className="loop-library-toolbar">
        <label className="instrument-search">
          <Search aria-hidden="true" />
          <input
            type="search"
            aria-label="Search loops"
            placeholder="Search loops"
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
      <p className="loop-library-placement">
        Adds new tracks at bar {bar}. Matches {bpm} BPM while preserving the original pitch.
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
        {results.map(({ pack, loops }) => (
          <section className="loop-pack" key={pack.id} aria-label={pack.name}>
            <div className="loop-pack-heading">
              <div>
                <h3>{pack.name}</h3>
                <p>
                  {pack.style} · {pack.bpm} BPM · {pack.key} · {pack.bars} bars
                </p>
              </div>
              <button
                className="text-btn bordered"
                aria-label={'Add ' + pack.name + ' pack'}
                disabled={adding}
                onClick={() => void add(pack)}
              >
                <Plus aria-hidden="true" /> Add pack
              </button>
            </div>
            <ul className="loop-pack-items">
              {loops.map((loop) => (
                <li key={loop.file}>
                  <IconButton
                    label={(previewing === loop.file ? 'Stop preview of ' : 'Preview ') + loop.name}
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
                  <small>{loop.category}</small>
                  <IconButton
                    label={'Add ' + loop.name}
                    disabled={adding}
                    onClick={() => void add(pack, loop)}
                  >
                    <Plus aria-hidden="true" />
                  </IconButton>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Dialog>
  )
}
