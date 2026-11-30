import {
  clipBuffer,
  clipWave,
  peakOfRegion,
  prepareClipSource,
  prepareRegionSources,
} from '../audio/region-render'
import { clipPitchLimit, type MusicalKey } from './musical-key'
import type { AudioExportSettings } from './export-settings'
import { clipGainLimit, normalizationTarget } from './regions'
import { Engine, renderMix, renderStem } from '../audio/engine'
import {
  copyAudioChannels,
  decode,
  prepareAudio,
  prepareFloatWave,
  processPCM,
  type Wave,
} from '../audio/assets'
import { defaultRecordingInput, record, type Capture, type RecordingInput } from '../audio/record'
import { renderLoopTake, type LoopTake } from '../audio/loop-take'
import { prepareLibraryLoop } from '../audio/loop-library'
import { packLayers, type LibraryLoop, type LoopPack } from './loop-library'
import {
  lastId,
  library,
  loadAsset,
  loadEntry,
  loadSamplerKit,
  markActive,
  removeSavedProject,
  saveProject,
  saveSamplerKit,
  type SamplerKit,
} from '../persistence/db'
import { holdProject, withClosedProject } from '../persistence/project-lock'
import { demoProject } from './demo'
import {
  defaultDrumKit,
  defaultInstrument,
  getInstrument,
  isSampledInstrument,
  samplerInstrument,
  type InstrumentId,
} from './instruments'
import {
  clamp,
  endOf,
  makeTrack,
  midiClip,
  newProject,
  pruneLoopScenes,
  sourceIds,
  uid,
  type AudioClip,
  type Clip,
  type FadeRamp,
  type MidiClip,
  type Project,
  type SamplePad,
  type Track,
} from './model'
import { createMidiTake, withMidiTake } from './midi-take'
import { pruneSidechains } from './effects'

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
  recordingInput: defaultRecordingInput,
  midiRecording: null as { trackId: string; clip: MidiClip } | null,
}
const listeners = new Set<() => void>()
const past: Project[] = [],
  future: Project[] = []
let revision: number | undefined
let activeLease: { id: string; release: () => void } | undefined
let saves: Promise<void> = Promise.resolve()
interface ActiveCapture {
  input: Capture
  cue: number
  trackId?: string
  controller: AbortController
}
let capture: ActiveCapture | undefined
let midiTake: ReturnType<typeof createMidiTake> | undefined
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
  if (engine.playing && !mixOnly)
    engine.play(project, project.loop?.enabled ? pos : Math.min(pos, endOf(project)))
  else engine.mix(project)
  update({ project })
  void save().catch(() => {})
}
export function edit(fn: (p: Project) => void, mixOnly = false) {
  const next = structuredClone(state.project)
  fn(next)
  pruneLoopScenes(next)
  pruneSidechains(next)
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

async function takeWorkspace(id: string, setup: () => Promise<boolean>) {
  if (activeLease?.id === id) return setup()
  const release = await holdProject(id)
  try {
    if (await setup()) {
      activeLease?.release()
      activeLease = { id, release }
      return true
    }
  } catch (error) {
    release()
    throw error
  }
  release()
  return false
}

async function open(target: string | Project) {
  return takeWorkspace(typeof target === 'string' ? target : target.id, async () => {
    const entry =
      typeof target === 'string'
        ? await loadEntry(target)
        : { project: target, modified: undefined }
    if (!entry) return false
    const project = entry.project
    const sources = sourceIds(project)
    for (const id of sources) {
      if (!engine.buffers.has(id)) await decode(engine, waves, id, await sourceBlob(id))
    }
    if (engine.context) await prepareRegionSources(engine.context, project, engine.buffers)
    let stamp = entry.modified
    if (stamp === undefined) stamp = await saveProject(project, new Map(), undefined)
    else await markActive(project.id)

    activate(project, stamp, sources)
    update({ status: 'Saved locally' })
    return true
  })
}

export async function initialize(requestedDemo?: string | null) {
  try {
    const id = await lastId()
    if (id && (await open(id))) return
    const [recent] = await library()
    if (recent && (await open(recent.project.id))) return
    await open(demoProject(requestedDemo))
  } catch (e) {
    update({ ready: true, busy: '', status: 'Session needs attention' })
    fail(e)
  } finally {
    update({ busy: '' })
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
export async function switchProject(choice: string | Project) {
  if (state.recording || state.midiRecording) return
  await saves
  if (typeof choice !== 'string') {
    const banks = new Set(
      choice.tracks.map((track) => track.instrument).filter(isSampledInstrument),
    )
    await Promise.all([...banks].map((id) => engine.prepareInstrument(id)))
    await open(choice)
  } else if (choice === 'new') {
    await open(newProject())
  } else if (!(await open(choice))) {
    throw new Error('This session is no longer in the local library.')
  }
}
export async function deleteProject(id: string, revision: number) {
  if (state.project.id === id) throw new Error('Open a different session before deleting this one.')
  return withClosedProject(id, () => removeSavedProject(id, revision))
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

export async function addLibraryLoops(
  pack: LoopPack,
  loop: LibraryLoop | undefined,
  at: number,
  key: MusicalKey | undefined,
  signal: AbortSignal,
) {
  const project = state.project
  const context = engine.init()
  const tracks: Track[] = []
  const media = new Map<string, Awaited<ReturnType<typeof prepareLibraryLoop>>>()
  const prepared = await Promise.all(
    (loop ? [loop] : packLayers(pack)).map(async (item) => ({
      item,
      audio: await prepareLibraryLoop(context, item, pack, { bpm: project.bpm, key }, signal),
    })),
  )
  signal.throwIfAborted()
  for (const { item, audio } of prepared) {
    const asset = uid()
    media.set(asset, audio)
    const track = makeTrack('audio', item.name, project.tracks.length + tracks.length)
    track.gain = 1
    track.clips.push({
      kind: 'audio',
      id: uid(),
      asset,
      name: item.name,
      start: at,
      offset: 0,
      seconds: audio.buffer.duration,
      sourceKey: audio.sourceKey,
    })
    tracks.push(track)
  }
  if (state.project !== project)
    throw new Error('The project changed before the loops could be added.')
  for (const [asset, { blob, buffer, wave }] of media) {
    engine.buffers.set(asset, buffer)
    waves.set(asset, wave)
    pending.set(asset, blob)
  }
  const pads = tracks.map((track) => ({ trackId: track.id, clipId: track.clips[0].id }))
  edit((next) => {
    next.tracks.push(...tracks)
    if (!loop) {
      ;(next.loopScenes ??= []).push({
        id: uid(),
        name: pack.name,
        pads,
      })
    }
  })
  return { tracks, pads }
}

export function isMidiFile(file: File) {
  return /\.(mid|midi)$/i.test(file.name) || /^(audio|application)\/(x-)?midi$/i.test(file.type)
}

export async function importMidiFiles(
  files: File[],
  at: number,
  trackId?: string,
): Promise<{ selection?: { track: Track; clip: MidiClip }; tempoNotice: string }> {
  const { readMidiFile } = await import('../midi/file')
  const imports: ReturnType<typeof readMidiFile>[] = []
  for (const file of files) {
    try {
      imports.push(
        readMidiFile(
          new Uint8Array(await file.arrayBuffer()),
          file.name.replace(/\.(mid|midi)$/i, ''),
        ),
      )
    } catch (error) {
      throw new Error(
        'Could not import “' +
          file.name +
          '”. ' +
          (error instanceof Error ? error.message : String(error)),
        { cause: error },
      )
    }
  }
  const parts = imports.flatMap(({ parts }) => parts)
  let selection: { track: Track; clip: MidiClip } | undefined
  let tempoNotice = ''
  if (!parts.length) return { selection, tempoNotice }

  edit((project) => {
    if (project.tracks.length === 0) project.bpm = clamp(imports[0].bpm, 20, 400)
    if (imports.some((file) => file.tempoChanges || Math.abs(file.bpm - project.bpm) > 0.001))
      tempoNotice =
        'Imported notes at their original beat positions. Playback uses the session tempo.'

    const target =
      parts.length === 1
        ? project.tracks.find((track) => track.kind === 'midi' && track.id === trackId)
        : undefined
    for (const part of parts) {
      const track = target ?? makeTrack('midi', part.name, project.tracks.length)
      if (!target) {
        track.instrument = part.channel === 9 ? defaultDrumKit : defaultInstrument
        track.midiChannel = part.channel
        if (part.program !== undefined) track.midiProgram = part.program
        project.tracks.push(track)
      }
      const clip: MidiClip = {
        id: uid(),
        kind: 'midi',
        name: part.name,
        start: at,
        length: part.length,
        notes: part.notes.map((note) => ({ ...note, id: uid() })),
      }
      track.clips.push(clip)
      selection ??= { track, clip }
    }
  })
  return { selection, tempoNotice }
}
export function addTrack(
  kind: Clip['kind'],
  at: number,
  instrument: InstrumentId = defaultInstrument,
) {
  const t = makeTrack(
    kind,
    kind === 'midi' ? getInstrument(instrument).name : 'Audio track',
    state.project.tracks.length,
  )
  if (kind === 'midi') {
    t.instrument = instrument
    t.clips.push(midiClip(at, instrument))
  }
  edit((p) => p.tracks.push(t))
  return t.id
}

export function setInstrument(trackId: string, instrument: InstrumentId) {
  const current = state.project.tracks.find((t) => t.id === trackId)
  if (current?.kind !== 'midi' || (current.instrument ?? defaultInstrument) === instrument) return
  edit((project) => {
    const track = project.tracks.find((t) => t.id === trackId)!
    track.instrument = instrument
  })
}

export async function assignSamplePad(
  trackId: string,
  pitch: SamplePad['pitch'],
  file: File,
  signal?: AbortSignal,
) {
  const projectId = state.project.id
  signal?.throwIfAborted()
  let audio
  try {
    audio = await prepareAudio(engine.init(), file)
  } catch {
    throw new Error('This browser could not decode the sample. Try a WAV or another audio file.')
  }
  signal?.throwIfAborted()
  if (
    state.project.id !== projectId ||
    !state.project.tracks.some(
      (track) => track.id === trackId && track.instrument === samplerInstrument,
    )
  )
    return
  const asset = uid()
  const pad: SamplePad = {
    asset,
    pitch,
    name: file.name || 'Sample',
    offset: 0,
    seconds: audio.buffer.duration,
    gainDb: 0,
  }
  engine.buffers.set(asset, audio.buffer)
  waves.set(asset, audio.wave)
  pending.set(asset, file)
  edit((project) => {
    const track = project.tracks.find((t) => t.id === trackId)!
    track.samplePads = [...(track.samplePads ?? []).filter((slot) => slot.pitch !== pitch), pad]
  })
}

export async function assignPadRecording(
  trackId: string,
  pad: { pitch: SamplePad['pitch']; name: string },
  take: Blob,
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  if (!take.size) throw new Error('The take was empty. Record for a little longer.')
  let buffer
  try {
    buffer = await engine.init().decodeAudioData(await take.arrayBuffer())
  } catch {
    throw new Error('Could not read the recorded audio. Record another take.')
  }
  signal.throwIfAborted()
  const bytes = await processPCM(buffer, 'wav')
  signal.throwIfAborted()
  const file = new File([bytes], pad.name + ' recording.wav', { type: 'audio/wav' })
  await assignSamplePad(trackId, pad.pitch, file, signal)
}

export async function saveTrackKit(trackId: string, name: string, signal: AbortSignal) {
  const track = state.project.tracks.find((candidate) => candidate.id === trackId)
  if (track?.instrument !== samplerInstrument || !track.samplePads?.length)
    throw new Error('Load or record a sample before saving a kit.')
  await saves
  const builtinIds = new Map<string, string>()
  const newMedia = new Map<string, Blob>()
  for (const { asset } of track.samplePads) {
    if (!asset.startsWith('demo/') || builtinIds.has(asset)) continue
    signal.throwIfAborted()
    const localId = uid()
    newMedia.set(localId, await sourceBlob(asset))
    builtinIds.set(asset, localId)
  }
  const pads = track.samplePads.map((pad) => ({
    ...pad,
    asset: builtinIds.get(pad.asset) ?? pad.asset,
  }))
  await saveSamplerKit({ id: uid(), name, pads }, { newMedia, signal })
}

export async function useSamplerKit(trackId: string, saved: SamplerKit, signal: AbortSignal) {
  const projectId = state.project.id
  const { kit, media } = await loadSamplerKit(saved.id, saved.modified)
  const prepared = new Map<string, Awaited<ReturnType<typeof prepareAudio>>>()
  for (const [id, source] of media) {
    signal.throwIfAborted()
    if (engine.buffers.has(id)) continue
    try {
      prepared.set(id, await prepareAudio(engine.init(), source))
    } catch {
      throw new Error('This browser could not decode a sample in the kit.')
    }
  }
  signal.throwIfAborted()
  if (
    state.project.id !== projectId ||
    !state.project.tracks.some(
      (track) => track.id === trackId && track.instrument === samplerInstrument,
    )
  )
    return

  const owned = sourceIds(state.project)
  for (const [id, blob] of media) {
    // The kit may be deleted in another tab after our read transaction.
    // Commit any new media references with the bytes from that snapshot.
    if (!owned.has(id) && !pending.has(id)) pending.set(id, blob)
  }
  for (const [id, { buffer, wave }] of prepared) {
    engine.buffers.set(id, buffer)
    waves.set(id, wave)
  }
  edit((project) => {
    project.tracks.find((track) => track.id === trackId)!.samplePads = kit.pads
  })
}

export async function startMidiRecording(trackId: string, clipId?: string) {
  const project = state.project
  const track = project.tracks.find((candidate) => candidate.id === trackId)
  if (track?.kind !== 'midi' || state.recording || midiTake) return
  await engine.preparePlayback(trackId)
  const cue = engine.position()
  midiTake = createMidiTake(track, cue, clipId)
  engine.play(project, cue, true)
  update({ midiRecording: { trackId, clip: midiTake.snapshot() } })
}

export function captureMidiNote(
  trackId: string,
  key: string,
  pitch: number,
  velocity: number,
  time?: number,
) {
  if (state.midiRecording?.trackId === trackId)
    midiTake?.press(key, pitch, velocity, engine.position(time))
}

export function releaseMidiNote(trackId: string, key: string, time?: number) {
  const active = state.midiRecording
  if (active?.trackId === trackId && midiTake?.release(key, engine.position(time)))
    update({ midiRecording: { trackId, clip: midiTake.snapshot() } })
}

export function holdMidiInput(
  trackId: string,
  key: string,
  pitch: number,
  velocity: number,
  time?: number,
) {
  const audio = new AbortController()
  captureMidiNote(trackId, key, pitch, velocity, time)
  void engine.holdNote(trackId, pitch, velocity, audio.signal).catch(fail)
  return (releasedAt?: number) => {
    releaseMidiNote(trackId, key, releasedAt)
    audio.abort()
  }
}

export function finishMidiRecording() {
  const active = state.midiRecording
  if (!active || !midiTake) return
  const clip = midiTake.finish(engine.position())
  engine.stop(midiTake.cue)
  midiTake = undefined
  update({ midiRecording: null })
  if (!clip) return
  edit((project) => {
    const track = project.tracks.find((candidate) => candidate.id === active.trackId)!
    track.clips = withMidiTake(track.clips, clip)
  })
  return clip.id
}

export function configureRecordingInput(change: Partial<RecordingInput>) {
  const input = { ...state.recordingInput, ...change }
  capture?.input.configure?.(input)
  update({ recordingInput: input })
}

export const recordingPeak = () => capture?.input.peak?.() ?? 0

async function finishRecording(active: ActiveCapture) {
  capture = undefined
  engine.stop(active.cue)
  update({ recording: false })
  try {
    const blob = await active.input.stop()
    if (!blob.size) throw new Error('The microphone take is empty. Check the input and try again.')
    const clips = state.project.tracks.flatMap((track) => track.clips)
    const names = new Set(clips.map((clip) => clip.name))
    let number = 1
    while (names.has('Take ' + number)) number++
    await addAudio(blob, 'Take ' + number, active.cue, active.trackId)
  } finally {
    active.controller.abort()
  }
}

export async function toggleRecord(at: number, trackId?: string) {
  if (state.midiRecording) return
  if (capture) return finishRecording(capture)
  const controller = new AbortController()
  window.addEventListener(
    'pagehide',
    () => {
      controller.abort()
      if (capture?.controller === controller) {
        engine.stop(capture.cue)
        capture = undefined
        update({ recording: false })
        engine.onEnd?.()
      }
    },
    { signal: controller.signal },
  )
  try {
    await engine.preparePlayback()
    const input = await record(controller.signal, {
      context: engine.init(),
      input: state.recordingInput,
    })
    const cue = engine.playing ? engine.position() : at
    const active = { input, cue, trackId, controller }
    engine.play(state.project, cue, true)
    capture = active
    update({ recording: true })
    const finishAutomatically = () => {
      // Let the opening action release the busy state if the device ends immediately.
      setTimeout(() => {
        if (capture !== active || controller.signal.aborted) return
        void run('Finishing take', async () => {
          const finishing = finishRecording(active)
          engine.onEnd?.()
          await finishing
        })
      }, 0)
    }
    void input.finished.then(finishAutomatically, finishAutomatically)
  } catch (error) {
    controller.abort()
    throw error
  }
}

export async function saveLoopTake(projectId: string, take: LoopTake) {
  const project = state.project
  if (project.id !== projectId)
    throw new Error('The project changed before the take could be added.')
  const at = Math.ceil((endOf(project) - 1e-7) / 4) * 4
  const { assets, clips } = await renderLoopTake(take, project.bpm, at)
  if (state.project !== project)
    throw new Error('The project changed before the take could be added.')
  if (!clips.size) throw new Error('The take did not contain playable audio.')
  for (const [id, { blob, buffer, wave }] of assets) {
    engine.buffers.set(id, buffer)
    waves.set(id, wave)
    pending.set(id, blob)
  }
  edit((next) => {
    for (const track of next.tracks) track.clips.push(...(clips.get(track.id) ?? []))
  })
  return at
}

function findAudioClip(project: Project, trackId: string, clipId: string) {
  const clip = project.tracks
    .find((track) => track.id === trackId)
    ?.clips.find((item) => item.id === clipId)
  if (clip?.kind !== 'audio') throw new Error('Select an audio clip first.')
  return clip
}

function clipSource(clip: AudioClip) {
  const buffer = engine.buffers.get(clip.asset)
  if (!buffer) throw new Error('The source audio could not be read.')
  return buffer
}

export async function reverseClip(trackId: string, clipId: string) {
  const clip = findAudioClip(state.project, trackId, clipId)
  if (!clip.reversed)
    await prepareClipSource(engine.init(), clipSource(clip), { ...clip, reversed: true })
  edit((project) => {
    findAudioClip(project, trackId, clipId).reversed = !clip.reversed
  })
}

export function changeProjectKey(musicalKey: MusicalKey | undefined) {
  if (state.project.musicalKey === musicalKey) return
  edit((project) => {
    if (musicalKey) project.musicalKey = musicalKey
    else delete project.musicalKey
  }, true)
}

export function analyzeClipKey(trackId: string, clipId: string) {
  const clip = findAudioClip(state.project, trackId, clipId)
  return processPCM(clipSource(clip), 'key', clip)
}

export function analyzeClipTempo(trackId: string, clipId: string, signal: AbortSignal) {
  const clip = findAudioClip(state.project, trackId, clipId)
  return processPCM(clipSource(clip), 'tempo', clip, signal)
}

export function changeProjectTempo(bpm: number) {
  if (!Number.isFinite(bpm) || bpm < 20 || bpm > 400)
    throw new Error('Choose a tempo between 20 and 400 BPM.')
  if (state.project.bpm === bpm) return
  edit((project) => {
    project.bpm = bpm
  })
}

export async function fitClipTempo(
  trackId: string,
  clipId: string,
  bpm: number,
  signal: AbortSignal,
) {
  const project = state.project
  if (!Number.isFinite(bpm) || bpm < 20 || bpm > 400)
    throw new Error('Choose a tempo between 20 and 400 BPM.')
  if (bpm === project.bpm) return
  const clip = findAudioClip(project, trackId, clipId)
  const source = clipSource(clip)
  const frames = Math.max(1, Math.round((source.length * bpm) / project.bpm))
  if (frames === source.length) return
  if (frames * source.numberOfChannels * 4 + 48 > 0xffffffff)
    throw new Error('The fitted audio exceeds the RIFF WAV size limit.')
  const context = engine.init()
  const stretched = await processPCM(source, 'stretch', frames, signal)
  const buffer = copyAudioChannels(context, stretched, source.sampleRate)
  const scale = frames / source.length
  const scaleRamp = (ramp: FadeRamp | undefined) =>
    ramp && { start: ramp.start * scale, end: ramp.end * scale }
  const fitted: AudioClip = {
    ...clip,
    asset: uid(),
    offset: clip.offset * scale,
    seconds: clip.seconds * scale,
    fades: clip.fades && { low: scaleRamp(clip.fades.low), high: scaleRamp(clip.fades.high) },
  }
  const { blob, wave } = await prepareFloatWave(buffer)
  signal.throwIfAborted()
  await prepareClipSource(context, buffer, fitted)
  signal.throwIfAborted()
  if (state.project !== project)
    throw new Error('The project changed before the fitted clip was ready.')
  engine.buffers.set(fitted.asset, buffer)
  waves.set(fitted.asset, wave)
  pending.set(fitted.asset, blob)
  edit((next) => {
    Object.assign(findAudioClip(next, trackId, clipId), fitted)
  })
}

export function changeClipSourceKey(trackId: string, clipId: string, key: MusicalKey | undefined) {
  if (findAudioClip(state.project, trackId, clipId).sourceKey === key) return
  edit((project) => {
    const clip = findAudioClip(project, trackId, clipId)
    if (key) clip.sourceKey = key
    else delete clip.sourceKey
  }, true)
}

export async function transposeClip(trackId: string, clipId: string, semitones: number) {
  if (!Number.isInteger(semitones) || Math.abs(semitones) > clipPitchLimit)
    throw new Error(`Choose a pitch from −${clipPitchLimit} to +${clipPitchLimit} semitones.`)
  const project = state.project
  const clip = findAudioClip(project, trackId, clipId)
  if ((clip.pitchSemitones ?? 0) === semitones) return
  await prepareClipSource(engine.init(), clipSource(clip), { ...clip, pitchSemitones: semitones })
  if (state.project !== project) throw new Error('The clip changed before the new pitch was ready.')
  edit((next) => {
    const target = findAudioClip(next, trackId, clipId)
    if (semitones) target.pitchSemitones = semitones
    else delete target.pitchSemitones
  })
}

export function normalizeClip(trackId: string, clipId: string) {
  const clip = findAudioClip(state.project, trackId, clipId)
  const source = clipSource(clip)
  const wave = clipWave(source, clip.pitchSemitones) ?? waves.get(clip.asset)
  if (!wave) throw new Error('The source waveform is unavailable.')
  const peak = peakOfRegion(clipBuffer(source, { ...clip, reversed: false }), wave, clip)
  if (peak === 0) throw new Error('This clip has no signal to normalize.')
  const gain = normalizationTarget - 20 * Math.log10(peak)
  if (Math.abs(gain) > clipGainLimit)
    throw new Error('This clip needs more gain adjustment than the clip control allows.')
  const gainDb = Number(gain.toFixed(4))
  if (gainDb === (clip.gainDb ?? 0)) return
  edit((project) => {
    findAudioClip(project, trackId, clipId).gainDb = gainDb
  })
}

export async function exportAudio(settings: AudioExportSettings, trackId?: string) {
  const { project } = state
  const track = project.tracks.find((candidate) => candidate.id === trackId)
  if (
    trackId !== undefined &&
    !track?.clips.some((clip) => clip.kind === 'audio' || clip.notes.length)
  )
    throw new Error('Add recorded audio or notes before exporting this track.')
  if (!endOf(project)) throw new Error('Add a clip before exporting.')
  const rendered = track
    ? await renderStem(project, track.id, engine.buffers, settings.rate)
    : await renderMix(project, engine.buffers, settings.rate)
  const name = track ? `${project.name} — ${track.name}` : project.name
  if (settings.format === 'wav') {
    const bytes = await processPCM(rendered, 'wav', settings.depth)
    download(new Blob([bytes], { type: 'audio/wav' }), name, 'wav')
  } else {
    const bytes = await processPCM(rendered, 'mp3', settings.bitrate)
    download(new Blob([bytes], { type: 'audio/mpeg' }), name, 'mp3')
  }
}
export async function exportMidi(trackId?: string) {
  const { project } = state
  const { writeMidiFile } = await import('../midi/file')
  const midi = writeMidiFile(project, trackId)
  const name = project.tracks.find((track) => track.id === trackId)?.name ?? project.name
  download(new Blob([midi.buffer], { type: 'audio/midi' }), name, 'mid')
}
function download(blob: Blob, name: string, extension: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = (name.replace(/[/\\]/g, '-').trim() || 'Melodock') + '.' + extension
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}

export async function exportSamplerKit(saved: SamplerKit, signal: AbortSignal) {
  const [{ kit, media }, { writeKitArchive }] = await Promise.all([
    loadSamplerKit(saved.id, saved.modified),
    import('./archive'),
  ])
  const archive = await writeKitArchive(kit, async (id) => media.get(id)!)
  signal.throwIfAborted()
  download(archive, kit.name, 'melokit')
}

function regionFitsBuffer(region: { offset: number; seconds: number }, buffer: AudioBuffer) {
  return (
    region.offset < buffer.duration &&
    region.offset + region.seconds <= buffer.duration + 2 / buffer.sampleRate
  )
}

export async function importSamplerKit(file: File, signal: AbortSignal) {
  const { readKitArchive } = await import('./archive')
  const { kit, assets } = await readKitArchive(file)
  const importedMedia = new Map<string, Blob>()
  const localIds = new Map<string, string>()
  for (const [source, blob] of assets) {
    signal.throwIfAborted()
    let buffer
    try {
      const context = engine.init()
      buffer = await context.decodeAudioData(await blob.arrayBuffer())
    } catch {
      throw new Error('This browser could not decode a sample in the kit file.')
    }
    const id = uid()
    for (const pad of kit.pads) {
      if (pad.asset !== source) continue
      if (!regionFitsBuffer(pad, buffer))
        throw new Error('A pad in the kit extends beyond its audio source.')
    }
    localIds.set(source, id)
    importedMedia.set(id, blob)
  }
  signal.throwIfAborted()
  const pads = kit.pads.map((pad) => ({ ...pad, asset: localIds.get(pad.asset)! }))
  return saveSamplerKit(
    { id: uid(), name: kit.name, pads },
    { newMedia: importedMedia, useAvailableName: true, signal },
  )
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
    for (const pad of track.samplePads ?? []) {
      const id = localIds.get(pad.asset)!
      const { buffer } = prepared.get(id)!
      if (!regionFitsBuffer(pad, buffer))
        throw new Error('A sampler pad in the backup extends beyond its source.')
      pad.asset = id
    }
    for (const clip of track.clips) {
      if (clip.kind !== 'audio') continue
      const id = localIds.get(clip.asset)!
      const { buffer } = prepared.get(id)!
      if (!regionFitsBuffer(clip, buffer))
        throw new Error('An audio clip in the backup extends beyond its source.')
      clip.asset = id
    }
  }
  if (engine.context) {
    const sources = new Map([...prepared].map(([id, audio]) => [id, audio.buffer] as const))
    await prepareRegionSources(engine.context, project, sources)
  }
  await saves
  project.id = uid()
  await takeWorkspace(project.id, async () => {
    // Publish the restored session only after media and metadata commit together.
    const stamp = await saveProject(project, media, undefined)
    for (const [id, { buffer, wave }] of prepared) {
      engine.buffers.set(id, buffer)
      waves.set(id, wave)
    }
    activate(project, stamp, new Set(media.keys()))
    update({ status: 'Saved locally' })
    return true
  })
}
