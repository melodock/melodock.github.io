import { clipGainLimit } from './regions'
import { isEffectChain } from './effects'
import { isInstrumentId } from './instruments'
import { drumPadFor } from './drums'
import { maximumSwing, straightSwing } from './swing'
import {
  lengthOf,
  minimumLoopLength,
  markerNameLimit,
  sourceIds,
  type Clip,
  type FadeRamp,
  type LoopRegion,
  type Note,
  type Project,
  type SamplePad,
  type Track,
  type TimelineMarker,
} from './model'

const magic = new TextEncoder().encode('MDPROJ\r\n')
const headerSize = magic.length + 4
const archiveVersion = 1

type RecordValue = Record<string, unknown>

function isRecord(value: unknown): value is RecordValue {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function inRange(value: unknown, min: number, max = Number.MAX_SAFE_INTEGER): value is number {
  return typeof value === 'number' && value >= min && value <= max
}

function isId(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0
}

function isNote(value: unknown, regionLength: number): value is Note {
  return (
    isRecord(value) &&
    isId(value.id) &&
    inRange(value.beat, 0, regionLength) &&
    inRange(value.pitch, 0, 127) &&
    Number.isInteger(value.pitch) &&
    inRange(value.length, Number.MIN_VALUE) &&
    value.beat + value.length <= regionLength + 1e-7 &&
    inRange(value.velocity, 0, 1)
  )
}

function uniqueIds(values: { id: string }[]) {
  return new Set(values.map(({ id }) => id)).size === values.length
}

function isFade(value: unknown): value is FadeRamp {
  return (
    isRecord(value) &&
    inRange(value.start, 0) &&
    inRange(value.end, value.start) &&
    value.end > value.start
  )
}

function validFades(value: unknown) {
  if (value === undefined) return true
  if (!isRecord(value)) return false
  const { low, high } = value
  if ((low !== undefined && !isFade(low)) || (high !== undefined && !isFade(high))) return false
  return low === undefined || high === undefined || low.end <= high.start
}

function isClip(value: unknown): value is Clip {
  if (
    !isRecord(value) ||
    !isId(value.id) ||
    typeof value.name !== 'string' ||
    !inRange(value.start, 0)
  )
    return false

  if (value.kind === 'audio') {
    return (
      isId(value.asset) &&
      inRange(value.offset, 0) &&
      inRange(value.seconds, Number.MIN_VALUE) &&
      (value.gainDb === undefined || inRange(value.gainDb, -clipGainLimit, clipGainLimit)) &&
      (value.reversed === undefined || typeof value.reversed === 'boolean') &&
      validFades(value.fades)
    )
  }

  const length = value.length
  return (
    value.kind === 'midi' &&
    inRange(length, Number.MIN_VALUE) &&
    (value.swing === undefined ||
      (inRange(value.swing, straightSwing, maximumSwing) && Number.isInteger(value.swing))) &&
    Array.isArray(value.notes) &&
    value.notes.every((note) => isNote(note, length)) &&
    uniqueIds(value.notes)
  )
}

function isSamplePad(value: unknown): value is SamplePad {
  return (
    isRecord(value) &&
    isId(value.asset) &&
    isId(value.name) &&
    typeof value.pitch === 'number' &&
    drumPadFor(value.pitch)?.pitch === value.pitch &&
    inRange(value.offset, 0) &&
    inRange(value.seconds, Number.MIN_VALUE) &&
    inRange(value.gainDb, -clipGainLimit, clipGainLimit)
  )
}

function isTrack(value: unknown): value is Track {
  if (!isRecord(value) || (value.kind !== 'audio' && value.kind !== 'midi')) return false
  const kind = value.kind
  return (
    isId(value.id) &&
    typeof value.name === 'string' &&
    typeof value.color === 'string' &&
    /^#[0-9a-f]{6}$/i.test(value.color) &&
    inRange(value.gain, 0, 1.5) &&
    inRange(value.pan, -1, 1) &&
    typeof value.mute === 'boolean' &&
    typeof value.solo === 'boolean' &&
    (value.effects === undefined || isEffectChain(value.effects)) &&
    (value.instrument === undefined || (kind === 'midi' && isInstrumentId(value.instrument))) &&
    (value.samplePads === undefined ||
      (kind === 'midi' &&
        Array.isArray(value.samplePads) &&
        value.samplePads.every(isSamplePad) &&
        new Set(value.samplePads.map((pad) => pad.pitch)).size === value.samplePads.length)) &&
    (value.midiChannel === undefined ||
      (kind === 'midi' &&
        inRange(value.midiChannel, 0, 15) &&
        Number.isInteger(value.midiChannel))) &&
    (value.midiProgram === undefined ||
      (kind === 'midi' &&
        inRange(value.midiProgram, 0, 127) &&
        Number.isInteger(value.midiProgram))) &&
    Array.isArray(value.clips) &&
    value.clips.every((clip) => isClip(clip) && clip.kind === kind) &&
    uniqueIds(value.clips)
  )
}

function isLoop(value: unknown): value is LoopRegion {
  return (
    isRecord(value) &&
    inRange(value.start, 0) &&
    inRange(value.end, 0) &&
    value.end - value.start >= minimumLoopLength - 1e-9 &&
    typeof value.enabled === 'boolean'
  )
}

function isMarker(value: unknown): value is TimelineMarker {
  return (
    isRecord(value) &&
    isId(value.id) &&
    typeof value.name === 'string' &&
    value.name.trim().length > 0 &&
    value.name.length <= markerNameLimit &&
    inRange(value.beat, 0, Number.MAX_SAFE_INTEGER - 1)
  )
}

function readProject(value: unknown): Project {
  if (!isRecord(value)) throw new Error('The backup does not contain a session.')
  if (value.version !== 1) throw new Error('This backup uses an unsupported session version.')
  const bpm = value.bpm
  if (
    !isId(value.id) ||
    typeof value.name !== 'string' ||
    !inRange(bpm, 20, 400) ||
    !inRange(value.master, 0, 1) ||
    !Array.isArray(value.tracks) ||
    !value.tracks.every(isTrack) ||
    !uniqueIds(value.tracks) ||
    !value.tracks.every((track) =>
      track.clips.every((clip) => inRange(clip.start + lengthOf(clip, bpm), 0)),
    )
  )
    throw new Error('The backup contains invalid session settings, clips, notes, or sample pads.')

  const loop = value.loop
  if (loop !== undefined && !isLoop(loop))
    throw new Error('The backup contains an invalid loop range.')
  const markers = value.markers
  if (
    markers !== undefined &&
    (!Array.isArray(markers) || !markers.every(isMarker) || !uniqueIds(markers))
  )
    throw new Error('The backup contains invalid timeline markers.')
  return {
    version: 1,
    id: value.id,
    name: value.name,
    bpm,
    master: value.master,
    tracks: value.tracks,
    ...(loop === undefined ? {} : { loop }),
    ...(markers === undefined ? {} : { markers }),
  }
}

export async function writeBackup(project: Project, load: (id: string) => Promise<Blob>) {
  const payload: Blob[] = []
  const sources: { id: string; type: string; size: number }[] = []
  for (const id of sourceIds(project)) {
    const blob = await load(id)
    if (!blob.size) throw new Error('An empty audio source cannot be backed up.')
    sources.push({ id, type: blob.type, size: blob.size })
    payload.push(blob)
  }
  const metadata = new TextEncoder().encode(JSON.stringify({ archiveVersion, project, sources }))
  if (metadata.length > 0xffffffff)
    throw new Error('The session metadata exceeds the backup format limit.')
  const header = new Uint8Array(headerSize)
  header.set(magic)
  new DataView(header.buffer).setUint32(magic.length, metadata.length, true)
  return new Blob([header, metadata, ...payload], { type: 'application/octet-stream' })
}

async function readMetadata(archive: Blob) {
  const header = await archive.slice(0, headerSize).arrayBuffer()
  const bytes = new Uint8Array(header)
  if (header.byteLength !== headerSize || !magic.every((byte, i) => bytes[i] === byte))
    throw new Error('Choose a MeloDock project backup (.melodock).')
  const end = headerSize + new DataView(header).getUint32(magic.length, true)
  if (end > archive.size) throw new Error('The backup is incomplete.')
  let metadata: unknown
  try {
    const bytes = await archive.slice(headerSize, end).arrayBuffer()
    metadata = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  } catch {
    throw new Error('The backup manifest could not be read.')
  }
  if (!isRecord(metadata)) throw new Error('The backup manifest is invalid.')
  if (metadata.archiveVersion !== archiveVersion)
    throw new Error('This MeloDock backup format version is unsupported.')
  return { metadata, end }
}

export async function readBackup(archive: Blob) {
  const { metadata, end } = await readMetadata(archive)
  const project = readProject(metadata.project)
  if (!Array.isArray(metadata.sources))
    throw new Error('The backup is missing its audio source table.')
  const expected = sourceIds(project)
  const assets = new Map<string, Blob>()
  let offset = end
  for (const source of metadata.sources) {
    if (
      !isRecord(source) ||
      typeof source.id !== 'string' ||
      !expected.delete(source.id) ||
      typeof source.type !== 'string' ||
      typeof source.size !== 'number' ||
      !Number.isSafeInteger(source.size) ||
      source.size < 1
    )
      throw new Error('The backup contains an invalid audio source entry.')

    if (source.size > archive.size - offset) throw new Error('The backup audio is incomplete.')
    const next = offset + source.size
    assets.set(source.id, archive.slice(offset, next, source.type))
    offset = next
  }
  if (expected.size || offset !== archive.size)
    throw new Error('The backup audio does not match the session.')
  return { project, assets }
}
