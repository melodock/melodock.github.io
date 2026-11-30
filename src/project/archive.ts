import { clipGainLimit } from './regions'
import { automationRanges, mixParameters, type TrackAutomation } from './automation'
import { isEffectChain, isSidechainSource } from './effects'
import { isInstrumentId } from './instruments'
import { clipPitchLimit, isMusicalKey } from './musical-key'
import { drumPadFor } from './drums'
import { maximumSwing, straightSwing } from './swing'
import {
  audioClipIds,
  kitSources,
  lengthOf,
  minimumLoopLength,
  markerNameLimit,
  sampleCentLimit,
  sampleSemitoneLimit,
  samplerKitNameLimit,
  sceneNameLimit,
  sourceIds,
  type Clip,
  type FadeRamp,
  type KitPreset,
  type LoopRegion,
  type LoopScene,
  type Note,
  type Project,
  type SamplePad,
  type Track,
  type TimelineMarker,
} from './model'

const archiveMagic = {
  backup: new TextEncoder().encode('MDPROJ\r\n'),
  kit: new TextEncoder().encode('MDKITS\r\n'),
}
const archiveVersion = 1

type RecordValue = Record<string, unknown>
type ArchiveFormat = keyof typeof archiveMagic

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
      (value.pitchSemitones === undefined ||
        (inRange(value.pitchSemitones, -clipPitchLimit, clipPitchLimit) &&
          Number.isInteger(value.pitchSemitones))) &&
      (value.sourceKey === undefined || isMusicalKey(value.sourceKey)) &&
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
    inRange(value.gainDb, -clipGainLimit, clipGainLimit) &&
    (value.tuneSemitones === undefined ||
      (inRange(value.tuneSemitones, -sampleSemitoneLimit, sampleSemitoneLimit) &&
        Number.isInteger(value.tuneSemitones))) &&
    (value.tuneCents === undefined ||
      (inRange(value.tuneCents, -sampleCentLimit, sampleCentLimit) &&
        Number.isInteger(value.tuneCents)))
  )
}

function isSamplePadList(value: unknown): value is SamplePad[] {
  return (
    Array.isArray(value) &&
    value.every(isSamplePad) &&
    new Set(value.map((pad) => pad.pitch)).size === value.length
  )
}

function isAutomation(value: unknown): value is TrackAutomation {
  if (!isRecord(value)) return false
  return mixParameters.every((parameter) => {
    const points = value[parameter]
    const { min, max } = automationRanges[parameter]
    if (points === undefined) return true
    if (!Array.isArray(points)) return false
    let previous = -1
    return points.every((point) => {
      if (
        !isRecord(point) ||
        !inRange(point.beat, 0) ||
        point.beat <= previous ||
        !inRange(point.value, min, max)
      )
        return false
      previous = point.beat
      return true
    })
  })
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
    (value.automation === undefined || isAutomation(value.automation)) &&
    typeof value.mute === 'boolean' &&
    typeof value.solo === 'boolean' &&
    (value.effects === undefined || isEffectChain(value.effects)) &&
    (value.effectsBypassed === undefined || typeof value.effectsBypassed === 'boolean') &&
    (value.instrument === undefined || (kind === 'midi' && isInstrumentId(value.instrument))) &&
    (value.samplePads === undefined || (kind === 'midi' && isSamplePadList(value.samplePads))) &&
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

function isScene(value: unknown, clips: ReturnType<typeof audioClipIds>): value is LoopScene {
  if (
    !isRecord(value) ||
    !isId(value.id) ||
    typeof value.name !== 'string' ||
    !value.name.trim() ||
    value.name.length > sceneNameLimit ||
    !Array.isArray(value.pads) ||
    !value.pads.length
  )
    return false
  const usedTracks = new Set<string>()
  return value.pads.every((pad: unknown) => {
    if (
      !isRecord(pad) ||
      !isId(pad.trackId) ||
      !isId(pad.clipId) ||
      usedTracks.has(pad.trackId) ||
      !clips.get(pad.trackId)?.has(pad.clipId)
    )
      return false
    usedTracks.add(pad.trackId)
    return true
  })
}

function readProject(value: unknown): Project {
  if (!isRecord(value)) throw new Error('The backup does not contain a session.')
  if (value.version !== 1) throw new Error('This backup uses an unsupported session version.')
  const bpm = value.bpm
  const musicalKey = value.musicalKey
  if (
    !isId(value.id) ||
    typeof value.name !== 'string' ||
    !inRange(bpm, 20, 400) ||
    !inRange(value.master, 0, 1) ||
    (musicalKey !== undefined && !isMusicalKey(musicalKey)) ||
    !Array.isArray(value.tracks) ||
    !value.tracks.every(isTrack) ||
    !uniqueIds(value.tracks) ||
    !value.tracks.every((track) =>
      track.clips.every((clip) => inRange(clip.start + lengthOf(clip, bpm), 0)),
    )
  )
    throw new Error('The backup contains invalid session settings, clips, notes, or sample pads.')

  const trackIds = new Set(value.tracks.map(({ id }) => id))
  for (const track of value.tracks) {
    for (const effect of track.effects ?? []) {
      if (
        effect.kind === 'compressor' &&
        effect.sidechainTrackId !== undefined &&
        !isSidechainSource(track.id, effect.sidechainTrackId, trackIds)
      ) {
        throw new Error('The backup contains an invalid compressor sidechain source.')
      }
    }
  }

  const loop = value.loop
  if (loop !== undefined && !isLoop(loop))
    throw new Error('The backup contains an invalid loop range.')
  const markers = value.markers
  if (
    markers !== undefined &&
    (!Array.isArray(markers) || !markers.every(isMarker) || !uniqueIds(markers))
  )
    throw new Error('The backup contains invalid timeline markers.')
  const loopScenes = value.loopScenes
  if (loopScenes !== undefined) {
    const clips = audioClipIds(value.tracks)
    if (
      !Array.isArray(loopScenes) ||
      !loopScenes.every((scene) => isScene(scene, clips)) ||
      !uniqueIds(loopScenes)
    )
      throw new Error('The backup contains invalid loop scenes.')
  }
  return {
    version: 1,
    id: value.id,
    name: value.name,
    bpm,
    master: value.master,
    tracks: value.tracks,
    ...(musicalKey === undefined ? {} : { musicalKey }),
    ...(loop === undefined ? {} : { loop }),
    ...(markers === undefined ? {} : { markers }),
    ...(loopScenes === undefined ? {} : { loopScenes }),
  }
}

async function writeArchive(
  format: ArchiveFormat,
  content: { project: Project } | { kit: KitPreset },
  ids: Set<string>,
  load: (id: string) => Promise<Blob>,
) {
  const magic = archiveMagic[format]
  const payload: Blob[] = []
  const sources: { id: string; type: string; size: number }[] = []
  for (const id of ids) {
    const blob = await load(id)
    if (!blob.size) throw new Error('An empty audio source cannot be backed up.')
    sources.push({ id, type: blob.type, size: blob.size })
    payload.push(blob)
  }
  const metadata = new TextEncoder().encode(JSON.stringify({ archiveVersion, ...content, sources }))
  if (metadata.length > 0xffffffff)
    throw new Error('The metadata exceeds the ' + format + ' format limit.')
  const header = new Uint8Array(magic.length + 4)
  header.set(magic)
  new DataView(header.buffer).setUint32(magic.length, metadata.length, true)
  return new Blob([header, metadata, ...payload], { type: 'application/octet-stream' })
}

export function writeBackup(project: Project, load: (id: string) => Promise<Blob>) {
  return writeArchive('backup', { project }, sourceIds(project), load)
}

export function writeKitArchive({ name, pads }: KitPreset, load: (id: string) => Promise<Blob>) {
  const kit = { name, pads }
  return writeArchive('kit', { kit }, kitSources(kit), load)
}

async function readMetadata(archive: Blob, format: ArchiveFormat) {
  const magic = archiveMagic[format]
  const headerSize = magic.length + 4
  const header = await archive.slice(0, headerSize).arrayBuffer()
  const bytes = new Uint8Array(header)
  if (header.byteLength !== headerSize || !magic.every((byte, i) => bytes[i] === byte))
    throw new Error(
      format === 'backup'
        ? 'Choose a Melodock project backup (.melodock).'
        : 'Choose a Melodock sampler kit (.melokit).',
    )
  const end = headerSize + new DataView(header).getUint32(magic.length, true)
  if (end > archive.size) throw new Error('The ' + format + ' is incomplete.')
  let metadata: unknown
  try {
    const bytes = await archive.slice(headerSize, end).arrayBuffer()
    metadata = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  } catch {
    throw new Error('The ' + format + ' manifest could not be read.')
  }
  if (!isRecord(metadata)) throw new Error('The ' + format + ' manifest is invalid.')
  if (metadata.archiveVersion !== archiveVersion)
    throw new Error('This Melodock ' + format + ' format version is unsupported.')
  return { metadata, end }
}

function readArchiveAudio(
  archive: Blob,
  format: ArchiveFormat,
  sources: unknown,
  expected: Set<string>,
  end: number,
) {
  if (!Array.isArray(sources))
    throw new Error('The ' + format + ' is missing its audio source table.')
  const assets = new Map<string, Blob>()
  let offset = end
  for (const source of sources) {
    if (
      !isRecord(source) ||
      typeof source.id !== 'string' ||
      !expected.delete(source.id) ||
      typeof source.type !== 'string' ||
      typeof source.size !== 'number' ||
      !Number.isSafeInteger(source.size) ||
      source.size < 1
    )
      throw new Error('The ' + format + ' contains an invalid audio source entry.')

    if (source.size > archive.size - offset)
      throw new Error('The ' + format + ' audio is incomplete.')
    const next = offset + source.size
    assets.set(source.id, archive.slice(offset, next, source.type))
    offset = next
  }
  if (expected.size || offset !== archive.size)
    throw new Error(
      'The ' +
        format +
        ' audio does not match the ' +
        (format === 'backup' ? 'session.' : 'pad assignments.'),
    )
  return assets
}

export async function readBackup(archive: Blob) {
  const { metadata, end } = await readMetadata(archive, 'backup')
  const project = readProject(metadata.project)
  const assets = readArchiveAudio(archive, 'backup', metadata.sources, sourceIds(project), end)
  return { project, assets }
}

export async function readKitArchive(archive: Blob) {
  const { metadata, end } = await readMetadata(archive, 'kit')
  const content = metadata.kit
  if (!isRecord(content) || typeof content.name !== 'string')
    throw new Error('The kit is missing its name.')
  const name = content.name.trim()
  if (!name || name.length > samplerKitNameLimit)
    throw new Error('The kit contains an invalid name.')
  if (!isSamplePadList(content.pads) || !content.pads.length)
    throw new Error('The kit contains invalid sample pads.')
  const pads = content.pads.map(
    ({ pitch, asset, name, offset, seconds, gainDb, tuneSemitones, tuneCents }) => ({
      pitch,
      asset,
      name,
      offset,
      seconds,
      gainDb,
      ...(tuneSemitones === undefined ? {} : { tuneSemitones }),
      ...(tuneCents === undefined ? {} : { tuneCents }),
    }),
  )
  const kit = { name, pads }
  const assets = readArchiveAudio(archive, 'kit', metadata.sources, kitSources(kit), end)
  return { kit, assets }
}
