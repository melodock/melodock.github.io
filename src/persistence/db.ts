import type { Project } from '../project/model'

interface Entry {
  project: Project
  modified: number
}
let opening: Promise<IDBDatabase> | undefined
function db() {
  return (opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open('melodock-studio', 1)
    r.onupgradeneeded = () => {
      for (const name of ['projects', 'assets', 'settings']) r.result.createObjectStore(name)
    }
    r.onblocked = () =>
      reject(new Error('Close other MeloDock tabs to finish opening local storage.'))
    r.onsuccess = () => {
      r.result.onversionchange = () => {
        r.result.close()
        opening = undefined
      }
      resolve(r.result)
    }
    r.onerror = () => {
      opening = undefined
      reject(r.error)
    }
  }))
}
async function read<T>(store: string, key: string): Promise<T | undefined> {
  const d = await db()
  return new Promise((resolve, reject) => {
    const r = d.transaction(store).objectStore(store).get(key)
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
}
export async function library(): Promise<Entry[]> {
  const d = await db()
  return new Promise((resolve, reject) => {
    const r = d.transaction('projects').objectStore('projects').getAll()
    r.onsuccess = () => resolve((r.result as Entry[]).sort((a, b) => b.modified - a.modified))
    r.onerror = () => reject(r.error)
  })
}
export const lastId = () => read<string>('settings', 'active')
export async function markActive(id: string) {
  const d = await db()
  return new Promise<void>((resolve, reject) => {
    const tx = d.transaction('settings', 'readwrite')
    tx.objectStore('settings').put(id, 'active')
    tx.oncomplete = () => resolve()
    tx.onabort = tx.onerror = () => reject(tx.error)
  })
}
interface StoredAudio {
  bytes: ArrayBuffer
  type: string
}
export async function loadAsset(id: string) {
  const value = await read<Blob | StoredAudio>('assets', id)
  if (!value || value instanceof Blob) return value
  return new Blob([value.bytes], { type: value.type })
}
export async function saveProject(
  p: Project,
  assets: Map<string, Blob>,
  expectedRevision: number | undefined,
) {
  const d = await db()
  // Some WebKit storage modes reject File/Blob objects in IndexedDB. Read the
  // bytes before opening the transaction so it cannot auto-commit mid-read.
  const media = await Promise.all(
    Array.from(
      assets,
      async ([id, blob]) => [id, { bytes: await blob.arrayBuffer(), type: blob.type }] as const,
    ),
  )
  const stamp = Math.max(Date.now(), (expectedRevision ?? 0) + 1)
  return new Promise<number>((resolve, reject) => {
    const tx = d.transaction(['projects', 'settings', 'assets'], 'readwrite')
    const projects = tx.objectStore('projects')
    let conflict = false
    const previous = projects.get(p.id)
    previous.onsuccess = () => {
      if (previous.result?.modified !== expectedRevision) {
        conflict = true
        tx.abort()
        return
      }
      projects.put({ project: p, modified: stamp }, p.id)
      tx.objectStore('settings').put(p.id, 'active')
      for (const [key, audio] of media) tx.objectStore('assets').put(audio, key)
    }
    tx.oncomplete = () => resolve(stamp)
    tx.onabort = tx.onerror = () =>
      reject(
        conflict
          ? new Error(
              'Another tab saved this session. Reopen it from Projects before editing further.',
            )
          : tx.error || new Error('Local save failed. Check available storage.'),
      )
  })
}
export async function loadEntry(id: string) {
  const e = await read<Entry>('projects', id)
  if (e && e.project.version !== 1) throw new Error('Unsupported project version.')
  return e
}
