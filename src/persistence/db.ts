import {
  kitSources,
  samplerKitNameLimit,
  sourceIds,
  type KitPreset,
  type Project,
} from '../project/model'

interface Entry {
  project: Project
  modified: number
  retained?: string[]
}
export interface SamplerKit extends KitPreset {
  id: string
  modified: number
}

let opening: Promise<IDBDatabase> | undefined
function db() {
  return (opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open('melodock-studio', 3)
    r.onupgradeneeded = (event) => {
      if (event.oldVersion === 0) {
        for (const name of ['projects', 'assets', 'settings']) r.result.createObjectStore(name)
      }
      if (event.oldVersion < 2) r.result.createObjectStore('assetSizes')
      r.result.createObjectStore('samplerKits')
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
function audioBlob(value: Blob | StoredAudio | undefined) {
  if (!value || value instanceof Blob) return value
  return new Blob([value.bytes], { type: value.type })
}
export async function loadAsset(id: string) {
  return audioBlob(await read<Blob | StoredAudio>('assets', id))
}
function encodeAssets(assets: Map<string, Blob>) {
  // Some WebKit storage modes reject Blobs. Finish reading them before the transaction.
  return Promise.all(
    Array.from(
      assets,
      async ([id, blob]) => [id, { bytes: await blob.arrayBuffer(), type: blob.type }] as const,
    ),
  )
}
export async function saveProject(
  p: Project,
  assets: Map<string, Blob>,
  expectedRevision: number | undefined,
) {
  const d = await db()
  const media = await encodeAssets(assets)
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

export async function samplerKits(): Promise<SamplerKit[]> {
  const d = await db()
  return new Promise((resolve, reject) => {
    const r = d.transaction('samplerKits').objectStore('samplerKits').getAll()
    r.onsuccess = () => resolve((r.result as SamplerKit[]).sort((a, b) => b.modified - a.modified))
    r.onerror = () => reject(r.error)
  })
}

function availableKitName(name: string, taken: Set<string>) {
  let candidate = name
  let count = 2
  while (taken.has(candidate.toLowerCase())) {
    const suffix = ' (' + count++ + ')'
    candidate = name.slice(0, samplerKitNameLimit - suffix.length).trimEnd() + suffix
  }
  return candidate
}

export async function saveSamplerKit(
  draft: Omit<SamplerKit, 'modified'>,
  options: {
    expectedRevision?: number
    importedMedia?: Map<string, Blob>
    signal?: AbortSignal
  } = {},
) {
  const { expectedRevision, importedMedia, signal } = options
  const name = draft.name.trim()
  if (!name || name.length > samplerKitNameLimit) throw new Error('Enter a valid kit name.')
  if (!draft.pads.length) throw new Error('Load or record a sample before saving a kit.')
  const sources = kitSources(draft)
  if (
    importedMedia &&
    (importedMedia.size !== sources.size || [...sources].some((id) => !importedMedia.has(id)))
  )
    throw new Error('The kit audio does not match the pad assignments.')
  const kit = { ...draft, name, modified: Math.max(Date.now(), (expectedRevision ?? 0) + 1) }
  const d = await db()
  const media = importedMedia && (await encodeAssets(importedMedia))
  signal?.throwIfAborted()
  return new Promise<SamplerKit>((resolve, reject) => {
    const tx = d.transaction(['samplerKits', 'assets', 'assetSizes'], 'readwrite')
    const kits = tx.objectStore('samplerKits')
    const assets = tx.objectStore('assets')
    let error: Error | undefined
    const previous = kits.getAll()
    previous.onsuccess = () => {
      const all: SamplerKit[] = previous.result
      if (all.find((item) => item.id === kit.id)?.modified !== expectedRevision) {
        error = new Error('The kit changed in another tab. Reopen the library and try again.')
        tx.abort()
        return
      }
      const names = new Set(
        all.filter((item) => item.id !== kit.id).map((item) => item.name.toLowerCase()),
      )
      if (!media && names.has(name.toLowerCase())) {
        error = new Error('A kit with that name is already saved.')
        tx.abort()
        return
      }
      if (media) {
        kit.name = availableKitName(name, names)
        const sizes = tx.objectStore('assetSizes')
        for (const [id, audio] of media) {
          assets.add(audio, id)
          sizes.put(audio.bytes.byteLength, id)
        }
      } else {
        for (const id of sources) {
          const source = assets.getKey(id)
          source.onsuccess = () => {
            if (source.result === undefined) {
              error = new Error('A kit sample is missing from local storage.')
              tx.abort()
            }
          }
        }
      }
      kits.put(kit, kit.id)
    }
    tx.oncomplete = () => resolve(kit)
    tx.onabort = tx.onerror = () =>
      reject(error ?? tx.error ?? new Error('Could not save the kit.'))
  })
}

export async function loadSamplerKit(id: string, expectedRevision: number) {
  const d = await db()
  return new Promise<{ kit: SamplerKit; media: Map<string, Blob> }>((resolve, reject) => {
    const tx = d.transaction(['samplerKits', 'assets'])
    const assets = tx.objectStore('assets')
    const media = new Map<string, Blob>()
    let error: Error | undefined
    const found = tx.objectStore('samplerKits').get(id)
    found.onsuccess = () => {
      const kit: SamplerKit | undefined = found.result
      if (!kit || kit.modified !== expectedRevision) {
        error = new Error('The kit changed in another tab. Reopen the library and try again.')
        tx.abort()
        return
      }
      for (const id of kitSources(kit)) {
        const source = assets.get(id)
        source.onsuccess = () => {
          const blob = audioBlob(source.result)
          if (blob) media.set(id, blob)
          else {
            error = new Error('A kit sample is missing from local storage.')
            tx.abort()
          }
        }
      }
      tx.oncomplete = () => resolve({ kit, media })
    }
    tx.onabort = tx.onerror = () =>
      reject(error ?? tx.error ?? new Error('Could not read the kit.'))
  })
}

async function sourceSize(id: string) {
  const cached = await read<number>('assetSizes', id)
  if (cached !== undefined) return cached
  // Databases created before source sizes were tracked still contain the audio.
  const value = await read<Blob | StoredAudio>('assets', id)
  return value instanceof Blob ? value.size : (value?.bytes.byteLength ?? 0)
}

export async function projectStorage() {
  const [entries, kits] = await Promise.all([library(), samplerKits()])
  const sourcesByProject = entries.map(retainedSources)
  const projectSources = new Set(sourcesByProject.flat())
  const savedKitSources = new Set(kits.flatMap((kit) => [...kitSources(kit)]))
  const sizes = new Map<string, number>()
  for (const id of new Set([...projectSources, ...savedKitSources])) {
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
    bytes: [...projectSources].reduce((sum, id) => sum + sizes.get(id)!, 0),
    kitBytes: [...savedKitSources].reduce((sum, id) => sum + sizes.get(id)!, 0),
    kitCount: kits.length,
  }
}

function removeUnusedSources(
  tx: IDBTransaction,
  candidates: Iterable<string>,
  retained: Set<string>,
  count?: () => void,
) {
  const assets = tx.objectStore('assets')
  const sizes = tx.objectStore('assetSizes')
  for (const id of candidates) {
    if (retained.has(id)) continue
    if (count) {
      const exists = assets.getKey(id)
      exists.onsuccess = () => {
        if (exists.result !== undefined) count()
      }
    }
    assets.delete(id)
    sizes.delete(id)
  }
}

export async function removeSavedProject(id: string, revision: number) {
  const d = await db()
  return new Promise<number>((resolve, reject) => {
    const tx = d.transaction(
      ['projects', 'assets', 'assetSizes', 'settings', 'samplerKits'],
      'readwrite',
    )
    const projects = tx.objectStore('projects')
    let error: Error | undefined
    let removed = 0
    const request = projects.getAll()
    const kits = tx.objectStore('samplerKits').getAll()
    kits.onsuccess = () => {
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
      for (const kit of kits.result as SamplerKit[])
        for (const source of kitSources(kit)) retained.add(source)
      removeUnusedSources(tx, retainedSources(target), retained, () => removed++)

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

export async function removeSamplerKit(id: string, revision: number) {
  const d = await db()
  return new Promise<void>((resolve, reject) => {
    const tx = d.transaction(['samplerKits', 'projects', 'assets', 'assetSizes'], 'readwrite')
    const kits = tx.objectStore('samplerKits')
    const projects = tx.objectStore('projects').getAll()
    const request = kits.getAll()
    let error: Error | undefined
    request.onsuccess = () => {
      const all: SamplerKit[] = request.result
      const target = all.find((kit) => kit.id === id)
      if (!target || target.modified !== revision) {
        error = new Error('The kit changed in another tab. Reopen the library and try again.')
        tx.abort()
        return
      }
      const entries: Entry[] = projects.result
      if (entries.some((entry) => entry.project.version !== 1)) {
        error = new Error('A session uses a newer format. Update MeloDock before deleting kits.')
        tx.abort()
        return
      }
      const retained = new Set(entries.flatMap(retainedSources))
      for (const kit of all) {
        if (kit === target) continue
        for (const source of kitSources(kit)) retained.add(source)
      }
      removeUnusedSources(tx, kitSources(target), retained)
      kits.delete(id)
    }
    tx.oncomplete = () => resolve()
    tx.onabort = tx.onerror = () =>
      reject(error ?? tx.error ?? new Error('Could not delete the kit.'))
  })
}
