import { useEffect, useRef, useState } from 'react'
import { Pencil, Save, Trash2 } from 'lucide-react'
import {
  removeSamplerKit,
  samplerKitNameLimit,
  samplerKits,
  saveSamplerKit,
  type SamplerKit,
} from '../persistence/db'
import type { Track } from '../project/model'
import { saveTrackKit, useSamplerKit } from '../project/session'
import { Dialog, IconButton } from './controls'

export function SamplerKits({ track, close }: { track: Track; close: () => void }) {
  const [kits, setKits] = useState<SamplerKit[]>()
  const [name, setName] = useState('')
  const [action, setAction] = useState<{ kind: 'rename' | 'delete'; kit: SamplerKit }>()
  const [rename, setRename] = useState('')
  const [busy, setBusy] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const operation = useRef<AbortController>(undefined)
  const loadedPads = track.samplePads?.length ?? 0

  useEffect(() => {
    let active = true
    void samplerKits().then(
      (items) => {
        if (active) setKits(items)
      },
      () => {
        if (active) setError('Could not open the local kit library.')
      },
    )
    return () => {
      active = false
      operation.current?.abort()
    }
  }, [])

  async function run(message: string, work: (signal: AbortSignal) => Promise<void>) {
    if (operation.current) return
    const request = new AbortController()
    operation.current = request
    setNotice('')
    setError('')
    setBusy(message)
    try {
      await work(request.signal)
    } catch (cause) {
      if (!request.signal.aborted)
        setError(cause instanceof Error ? cause.message : 'The kit operation failed.')
    } finally {
      operation.current = undefined
      if (!request.signal.aborted) setBusy('')
    }
  }

  async function refresh(signal: AbortSignal, message: string) {
    const items = await samplerKits()
    if (signal.aborted) return
    setKits(items)
    setAction(undefined)
    setNotice(message)
  }

  return (
    <Dialog
      title="Sampler kits"
      className="sampler-dialog"
      close={() => {
        operation.current?.abort()
        close()
      }}
    >
      <form
        className="kit-form"
        onSubmit={(event) => {
          event.preventDefault()
          if (!name.trim() || !loadedPads) return
          void run('Saving kit…', async (signal) => {
            await saveTrackKit(track.id, name)
            await refresh(signal, 'Kit saved.')
            if (!signal.aborted) setName('')
          })
        }}
      >
        <label className="field">
          New kit name
          <input
            maxLength={samplerKitNameLimit}
            disabled={!!busy || !loadedPads}
            value={name}
            onChange={(event) => setName(event.currentTarget.value)}
          />
        </label>
        <button
          className="text-btn bordered"
          type="submit"
          disabled={!!busy || !name.trim() || !loadedPads}
        >
          <Save aria-hidden="true" /> Save kit
        </button>
      </form>
      {loadedPads > 0 ? (
        <p className="backup-note">Loading a kit replaces the track’s pads. Undo restores them.</p>
      ) : (
        <p className="backup-note">Load or record a sample to save the current pads as a kit.</p>
      )}
      {error && (
        <p className="instrument-error" role="alert">
          {error}
        </p>
      )}
      {(busy || notice || (!kits && !error)) && (
        <p className="backup-note" role="status">
          {busy || notice || 'Reading kits…'}
        </p>
      )}
      {kits?.length === 0 && <p className="kit-empty">No saved kits.</p>}
      {!!kits?.length && (
        <ul className="kit-list" aria-label="Saved sampler kits">
          {kits.map((kit) => (
            <li key={kit.id}>
              <div className="kit-row">
                <div className="kit-info">
                  <strong title={kit.name}>{kit.name}</strong>
                  <small>
                    {kit.pads.length} {kit.pads.length === 1 ? 'pad' : 'pads'}
                  </small>
                </div>
                <button
                  className="text-btn bordered"
                  type="button"
                  disabled={!!busy}
                  aria-label={'Use ' + kit.name}
                  onClick={() =>
                    void run('Loading kit…', async (signal) => {
                      await useSamplerKit(track.id, kit, signal)
                      if (!signal.aborted) close()
                    })
                  }
                >
                  Use kit
                </button>
                <IconButton
                  label={'Rename ' + kit.name}
                  disabled={!!busy}
                  onClick={() => {
                    setAction({ kind: 'rename', kit })
                    setRename(kit.name)
                  }}
                >
                  <Pencil />
                </IconButton>
                <IconButton
                  label={'Delete ' + kit.name}
                  disabled={!!busy}
                  onClick={() => setAction({ kind: 'delete', kit })}
                >
                  <Trash2 />
                </IconButton>
              </div>
              {action?.kit.id === kit.id && action.kind === 'rename' && (
                <form
                  className="kit-form kit-change"
                  onSubmit={(event) => {
                    event.preventDefault()
                    const next = rename.trim()
                    if (!next || next === kit.name) return
                    void run('Renaming kit…', async (signal) => {
                      await saveSamplerKit({ ...kit, name: next }, action.kit.modified)
                      await refresh(signal, 'Kit renamed.')
                    })
                  }}
                >
                  <label className="field">
                    Rename kit
                    <input
                      maxLength={samplerKitNameLimit}
                      disabled={!!busy}
                      value={rename}
                      onChange={(event) => setRename(event.currentTarget.value)}
                    />
                  </label>
                  <button
                    className="text-btn bordered"
                    type="submit"
                    disabled={!!busy || !rename.trim() || rename.trim() === kit.name}
                  >
                    Rename
                  </button>
                  <button
                    className="text-btn"
                    type="button"
                    disabled={!!busy}
                    onClick={() => setAction(undefined)}
                  >
                    Cancel
                  </button>
                </form>
              )}
              {action?.kit.id === kit.id && action.kind === 'delete' && (
                <div className="storage-confirm">
                  <p>
                    Remove <strong>{kit.name}</strong> from your kit library?
                  </p>
                  <div className="small-actions">
                    <button disabled={!!busy} onClick={() => setAction(undefined)}>
                      Cancel
                    </button>
                    <button
                      className="danger"
                      disabled={!!busy}
                      onClick={() =>
                        void run('Deleting kit…', async (signal) => {
                          await removeSamplerKit(kit.id, action.kit.modified)
                          await refresh(signal, 'Kit deleted.')
                        })
                      }
                    >
                      Delete kit
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  )
}
