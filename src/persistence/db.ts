import { sourceIds, type Project } from '../project/model'

interface Entry {
  project: Project
  modified: number
  retained?: string[]
}
let opening: Promise<IDBDatabase> | undefined
function db() {
  return (opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open('melodock-studio', 2)
    r.onupgradeneeded = (event) => {
      if (event.oldVersion === 0) {
        for (const name of ['projects', 'assets', 'settings']) r.result.createObjectStore(name)
      }
      r.result.createObjectStore('assetSizes')
    }
    let blocked = false
    r.onblocked = () => {
      blocked = true
      opening = undefined
      reject(new Error('Close other MeloDock tabs to finish opening local storage.'))
    }
    r.onsuccess = () => {
      if (blocked) {
        r.result.close()
        return
      }
      r.result.onversionchange = () => {
        r.result.close()
        opening = undefined
      }
      resolve(r.result)
    }
    r.onerror = () => {
      if (!blocked) opening = undefined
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
    const tx = d.transaction(['projects', 'settings', 'assets', 'assetSizes'], 'readwrite')
    const projects = tx.objectStore('projects')
    let conflict = false
    const previous = projects.get(p.id)
    previous.onsuccess = () => {
      if (previous.result?.modified !== expectedRevision) {
        conflict = true
        tx.abort()
        return
      }
      const old = previous.result as Entry | undefined
      const retained = new Set(old ? retainedSources(old) : [])
      for (const id of sourceIds(p)) {
        if (!id.startsWith('demo/')) retained.add(id)
      }
      for (const [id, audio] of media) {
        retained.add(id)
        tx.objectStore('assets').put(audio, id)
        tx.objectStore('assetSizes').put(audio.bytes.byteLength, id)
      }
      projects.put({ project: p, modified: stamp, retained: [...retained] }, p.id)
      tx.objectStore('settings').put(p.id, 'active')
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

function retainedSources(entry: Entry) {
  const ids = sourceIds(entry.project)
  for (const id of entry.retained ?? []) ids.add(id)
  return [...ids].filter((id) => !id.startsWith('demo/'))
}

async function sourceSize(id: string) {
  const cached = await read<number>('assetSizes', id)
  if (cached !== undefined) return cached
  // Databases created before source sizes were tracked still contain the audio.
  const value = await read<Blob | StoredAudio>('assets', id)
  return value instanceof Blob ? value.size : (value?.bytes.byteLength ?? 0)
}

export async function projectStorage() {
  const entries = await library()
  const sourcesByProject = entries.map(retainedSources)
  const sizes = new Map<string, number>()
  for (const id of new Set(sourcesByProject.flat())) {
    sizes.set(id, await sourceSize(id))
  }
  const sessions = entries.map((entry, index) => ({
    id: entry.project.id,
    name: entry.project.name,
    modified: entry.modified,
    bytes: sourcesByProject[index].reduce((sum, id) => sum + sizes.get(id)!, 0),
  }))
  return {
    sessions,
    bytes: [...sizes.values()].reduce((sum, size) => sum + size, 0),
  }
}

export async function removeSavedProject(id: string, revision: number) {
  const d = await db()
  return new Promise<number>((resolve, reject) => {
    const tx = d.transaction(['projects', 'assets', 'assetSizes', 'settings'], 'readwrite')
    const projects = tx.objectStore('projects')
    let error: Error | undefined
    let removed = 0
    const request = projects.getAll()
    request.onsuccess = () => {
      const entries: Entry[] = request.result
      const target = entries.find((entry) => entry.project.id === id)
      if (!target || target.modified !== revision) {
        error = new Error('The session changed in another tab. Refresh storage and try again.')
        tx.abort()
        return
      }
      if (entries.some((entry) => entry.project.version !== 1)) {
        error = new Error(
          'A session uses a newer format. Update MeloDock before deleting projects.',
        )
        tx.abort()
        return
      }

      const retained = new Set(entries.filter((entry) => entry !== target).flatMap(retainedSources))
      const assets = tx.objectStore('assets')
      const sizes = tx.objectStore('assetSizes')
      for (const id of retainedSources(target)) {
        if (retained.has(id)) continue
        // Count only recordings actually present on disk.
        const exists = assets.getKey(id)
        exists.onsuccess = () => {
          if (exists.result !== undefined) removed++
          assets.delete(id)
          sizes.delete(id)
        }
      }

      projects.delete(id)
      const settings = tx.objectStore('settings')
      const active = settings.get('active')
      active.onsuccess = () => {
        if (active.result === id) settings.delete('active')
      }
    }
    tx.oncomplete = () => resolve(removed)
    tx.onabort = tx.onerror = () =>
      reject(error ?? tx.error ?? new Error('Could not delete the session.'))
  })
}
