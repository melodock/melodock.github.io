import { Engine, renderMix } from '../audio/engine'
import { decode, prepareAudio, processPCM, type Wave } from '../audio/assets'
import { record, type Capture } from '../audio/record'
import { lastId, loadAsset, loadEntry, markActive, saveProject } from '../persistence/db'
import { nightSignal } from './demo'
import {
  endOf,
  makeTrack,
  midiClip,
  newProject,
  sourceIds,
  uid,
  type Clip,
  type Project,
} from './model'

export const engine = new Engine()
export const waves = new Map<string, Wave>()
const pending = new Map<string, Blob>()
let state = {
  project: newProject(),
  ready: false,
  busy: '',
  status: 'Opening session…',
  error: '',
  recording: false,
}
const listeners = new Set<() => void>()
const past: Project[] = [],
  future: Project[] = []
let revision: number | undefined
let saves: Promise<void> = Promise.resolve()
let capture: Capture | undefined
let recordBeat = 0
export const subscribe = (f: () => void) => {
  listeners.add(f)
  return () => {
    listeners.delete(f)
  }
}
export const snapshot = () => state
export function update(v: Partial<typeof state>) {
  state = { ...state, ...v }
  listeners.forEach((f) => f())
}
export function fail(e: unknown) {
  update({ error: e instanceof Error ? e.message : String(e) })
}
export const canUndo = () => !!past.length
export const canRedo = () => !!future.length
export function save() {
  const project = state.project
  const assets = new Map(pending)
  update({ status: 'Saving…' })
  const task = saves.then(async () => {
    revision = await saveProject(project, assets, revision)
    for (const key of assets.keys()) pending.delete(key)
    if (state.project === project) update({ status: 'Saved locally' })
  })
  saves = task.catch((e) => {
    update({ status: 'Unsaved changes' })
    fail(e)
  })
  return task
}
function apply(project: Project, mixOnly = false) {
  const pos = engine.position()
  if (engine.playing && !mixOnly) engine.play(project, Math.min(pos, endOf(project)))
  else engine.mix(project)
  update({ project })
  void save().catch(() => {})
}
export function edit(fn: (p: Project) => void, mixOnly = false) {
  const next = structuredClone(state.project)
  fn(next)
  past.push(state.project)
  // History holds metadata only. Source media stays shared.
  if (past.length > 100) past.shift()
  future.length = 0
  apply(next, mixOnly)
}
export function undo() {
  const p = past.pop()
  if (p) {
    future.push(state.project)
    apply(p)
  }
}
export function redo() {
  const p = future.pop()
  if (p) {
    past.push(state.project)
    apply(p)
  }
}

async function sourceBlob(id: string) {
  const unsaved = pending.get(id)
  if (unsaved) return unsaved
  if (id.startsWith('demo/')) {
    const res = await fetch('../' + id + '.wav')
    if (!res.ok)
      throw new Error('The demo sound could not be loaded. Reopen online once to cache it.')
    return res.blob()
  }
  const blob = await loadAsset(id)
  if (!blob) throw new Error('A source audio file is missing from browser storage.')
  return blob
}

function activate(p: Project, modified: number | undefined, sources: Set<string>) {
  engine.stop(0)
  for (const id of engine.buffers.keys())
    if (!sources.has(id)) {
      engine.buffers.delete(id)
      waves.delete(id)
    }
  past.length = future.length = 0
  pending.clear()
  revision = modified
  engine.mix(p)
  update({ project: p, ready: true, error: '' })
}

async function open(p: Project, modified?: number) {
  engine.stop(0)
  update({ busy: 'Opening session' })
  const sources = sourceIds(p)
  for (const id of sources) {
    if (!engine.buffers.has(id)) await decode(engine, waves, id, await sourceBlob(id))
  }
  activate(p, modified, sources)
  if (modified === undefined) await save()
  else {
    await markActive(p.id)
    update({ status: 'Saved locally' })
  }
  update({ busy: '' })
}
export async function initialize() {
  try {
    const id = await lastId()
    const e = id && (await loadEntry(id))
    await open(e ? e.project : nightSignal(), e ? e.modified : undefined)
  } catch (e) {
    update({ ready: true, busy: '', status: 'Session needs attention' })
    fail(e)
  }
}
export async function run(label: string, fn: () => Promise<void>) {
  if (state.busy) return
  update({ busy: label, error: '' })
  try {
    await fn()
  } catch (e) {
    fail(e)
  } finally {
    update({ busy: '' })
  }
}
export async function switchProject(choice: 'new' | 'demo' | string) {
  if (state.recording) return
  await saves
  if (choice === 'new' || choice === 'demo')
    await open(choice === 'new' ? newProject() : nightSignal())
  else {
    const e = await loadEntry(choice)
    if (e) await open(e.project, e.modified)
  }
}
async function addAudio(blob: Blob, name: string, at: number, trackId?: string) {
  const asset = uid()
  const duration = await decode(engine, waves, asset, blob)
  pending.set(asset, blob)
  const track = makeTrack('audio', name, state.project.tracks.length)
  const clip: Clip = {
    kind: 'audio',
    id: uid(),
    asset,
    name,
    start: at,
    offset: 0,
    seconds: duration,
  }
  edit((p) => {
    const target = p.tracks.find((t) => t.id === trackId && t.kind === 'audio')
    if (target) target.clips.push(clip)
    else {
      track.clips.push(clip)
      p.tracks.push(track)
    }
  })
}
export async function importFiles(files: File[], at: number, trackId?: string) {
  for (const f of files) {
    try {
      await addAudio(
        f,
        f.name.replace(/\.[^.]+$/, '') || f.name,
        at,
        files.length === 1 ? trackId : undefined,
      )
    } catch {
      throw new Error(
        'Could not import “' + f.name + '”. Try a WAV file supported by this browser.',
      )
    }
  }
}
export function addTrack(kind: Clip['kind'], at: number) {
  const t = makeTrack(
    kind,
    kind === 'midi' ? 'Signal synth' : 'Audio track',
    state.project.tracks.length,
  )
  if (kind === 'midi') t.clips.push(midiClip(at))
  edit((p) => p.tracks.push(t))
  return t.id
}
export async function toggleRecord(at: number) {
  if (!capture) {
    await engine.init().resume()
    capture = await record()
    recordBeat = engine.playing ? engine.position() : at
    engine.play(state.project, recordBeat, true)
    update({ recording: true })
  } else {
    const active = capture
    capture = undefined
    engine.stop(recordBeat)
    update({ recording: false })
    const blob = await active.stop()
    await addAudio(
      blob,
      'Take ' + (state.project.tracks.filter((t) => t.name.startsWith('Take ')).length + 1),
      recordBeat,
    )
  }
}
export async function exportWav() {
  if (!endOf(state.project)) throw new Error('Add a clip before exporting.')
  const rendered = await renderMix(state.project, engine.buffers)
  const bytes = await processPCM(rendered, 'wav')
  download(new Blob([bytes], { type: 'audio/wav' }), state.project.name, 'wav')
}
function download(blob: Blob, name: string, extension: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = (name.replace(/[/\\]/g, '-').trim() || 'MeloDock') + '.' + extension
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}

export async function exportBackup() {
  const project = state.project
  const { writeBackup } = await import('./archive')
  const archive = await writeBackup(project, sourceBlob)
  download(archive, project.name, 'melodock')
}

export async function restoreBackup(file: File) {
  const { readBackup } = await import('./archive')
  const { project, assets } = await readBackup(file)
  const prepared = new Map<string, Awaited<ReturnType<typeof prepareAudio>>>()
  const localIds = new Map<string, string>()
  const media = new Map<string, Blob>()
  for (const [source, blob] of assets) {
    let audio
    try {
      audio = await prepareAudio(engine.init(), blob)
    } catch {
      throw new Error('This browser could not decode an audio source in the backup.')
    }
    const id = uid()
    localIds.set(source, id)
    media.set(id, blob)
    prepared.set(id, audio)
  }
  for (const track of project.tracks) {
    for (const clip of track.clips) {
      if (clip.kind !== 'audio') continue
      const id = localIds.get(clip.asset)!
      const { buffer } = prepared.get(id)!
      const tolerance = 2 / buffer.sampleRate
      if (
        clip.offset >= buffer.duration ||
        clip.offset + clip.seconds > buffer.duration + tolerance
      )
        throw new Error('An audio clip in the backup extends beyond its source.')
      clip.asset = id
    }
  }
  await saves
  project.id = uid()
  // Publish the restored session only once its media and metadata commit together.
  const stamp = await saveProject(project, media, undefined)
  for (const [id, { buffer, wave }] of prepared) {
    engine.buffers.set(id, buffer)
    waves.set(id, wave)
  }
  activate(project, stamp, new Set(media.keys()))
  update({ status: 'Saved locally' })
}
