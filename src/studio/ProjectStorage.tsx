import { useEffect, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { projectStorage } from '../persistence/db'
import { canDeleteProjects } from '../persistence/project-lock'
import { deleteProject } from '../project/session'
import { Dialog, IconButton } from './controls'

type Report = Awaited<ReturnType<typeof projectStorage>>
type Session = Report['sessions'][number]

function sizeLabel(bytes: number) {
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB']
  let unit = 0
  for (; bytes >= 1024 && unit < units.length - 1; unit++) bytes /= 1024
  return (
    new Intl.NumberFormat(undefined, { maximumFractionDigits: unit ? 1 : 0 }).format(bytes) +
    ' ' +
    units[unit]
  )
}

async function siteEstimate() {
  try {
    return await navigator.storage?.estimate?.()
  } catch {
    return undefined
  }
}

export function ProjectStorage({ activeId, close }: { activeId: string; close: () => void }) {
  const [report, setReport] = useState<Report>()
  const [estimate, setEstimate] = useState<StorageEstimate>()
  const [selection, setSelection] = useState<Session>()
  const [busy, setBusy] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const supported = canDeleteProjects()

  useEffect(() => {
    let alive = true
    void projectStorage()
      .then(
        (data) => {
          if (alive) setReport(data)
        },
        () => {
          if (alive) setError('Local storage could not be read.')
        },
      )
      .finally(() => {
        if (alive) setLoaded(true)
      })
    void siteEstimate().then((result) => {
      if (alive) setEstimate(result)
    })
    return () => {
      alive = false
    }
  }, [])

  async function remove(entry: Session) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const removed = await deleteProject(entry.id, entry.modified)
      setNotice(
        removed === 1
          ? 'Session and 1 audio source removed.'
          : removed
            ? 'Session and ' + removed + ' audio sources removed.'
            : 'Session removed.',
      )
      void siteEstimate().then(setEstimate)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'This session could not be removed.')
    } finally {
      setSelection(undefined)
      try {
        setReport(await projectStorage())
      } catch {
        setError((previous) => previous || 'The storage report could not be refreshed.')
      }
      setBusy(false)
    }
  }

  return (
    <Dialog title="Local storage" close={close}>
      <div className="storage-summary">
        <div>
          <strong>Project audio</strong>
          <span>{report ? sizeLabel(report.bytes) : '—'}</span>
        </div>
        {!!report?.kitCount && (
          <div>
            <strong>Sampler kit audio</strong>
            <span>{sizeLabel(report.kitBytes)}</span>
          </div>
        )}
        <div>
          <strong>Site usage estimate</strong>
          <span>
            {estimate?.usage !== undefined ? sizeLabel(estimate.usage) : 'Unavailable'}
            {estimate?.usage !== undefined &&
              estimate.quota !== undefined &&
              ' of ' + sizeLabel(estimate.quota)}
          </span>
        </div>
      </div>
      <p className="backup-note">
        Site usage includes the offline studio files.{' '}
        {report?.kitCount
          ? 'Projects and kits can share audio sources.'
          : 'Project audio may be shared by multiple sessions.'}
      </p>
      {!supported && (
        <p className="backup-note">
          Project deletion requires a browser that can check for open MeloDock tabs.
        </p>
      )}
      {!loaded && <p role="status">Reading project storage…</p>}
      {error && (
        <p className="storage-error" role="alert">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {report?.sessions.length === 0 && <p>No saved sessions.</p>}
      <ul className="storage-list">
        {report?.sessions.map((entry) => (
          <li key={entry.id}>
            <div className="storage-row">
              <div>
                <strong>{entry.name}</strong>
                <small>
                  {sizeLabel(entry.bytes)}
                  {entry.id === activeId && ' · Open in this tab'}
                </small>
              </div>
              {supported && entry.id !== activeId && (
                <IconButton
                  label={'Delete ' + entry.name}
                  disabled={busy}
                  onClick={() => {
                    setSelection(entry)
                    setError('')
                    setNotice('')
                  }}
                >
                  <Trash2 />
                </IconButton>
              )}
            </div>
            {selection?.id === entry.id && (
              <div className="storage-confirm">
                <p>
                  Delete <strong>{entry.name}</strong> and its unshared local audio? This cannot be
                  undone. To keep an editable copy, download a backup from that session first.
                </p>
                <div className="small-actions">
                  <button disabled={busy} onClick={() => setSelection(undefined)}>
                    Cancel
                  </button>
                  <button className="danger" disabled={busy} onClick={() => void remove(entry)}>
                    {busy ? 'Deleting…' : 'Delete permanently'}
                  </button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </Dialog>
  )
}
