import type { TrackEffect } from './effects'
import { defaultInstrument, getInstrument, usesPadEditor, type InstrumentId } from './instruments'
import type { DrumPad } from './drums'
import type { MusicalKey } from './musical-key'
import { sliceMidiNotes } from './swing'
import type { TrackAutomation } from './automation'

export interface Note {
  id: string
  beat: number
  pitch: number
  length: number
  velocity: number
}
interface Region {
  id: string
  name: string
  start: number
}
export interface FadeRamp {
  start: number
  end: number
}
export interface AudioClip extends Region {
  kind: 'audio'
  asset: string
  offset: number
  seconds: number
  gainDb?: number
  reversed?: boolean
  pitchSemitones?: number
  sourceKey?: MusicalKey
  fades?: { low?: FadeRamp; high?: FadeRamp }
}
export interface MidiClip extends Region {
  kind: 'midi'
  length: number
  notes: Note[]
  swing?: number
}
export type Clip = AudioClip | MidiClip
export interface SamplePad {
  pitch: DrumPad['pitch']
  asset: string
  name: string
  offset: number
  seconds: number
  gainDb: number
  tuneSemitones?: number
  tuneCents?: number
}
export const sampleSemitoneLimit = 24
export const sampleCentLimit = 99

export interface KitPreset {
  name: string
  pads: SamplePad[]
}
export const samplerKitNameLimit = 80

export function kitSources(kit: KitPreset) {
  return new Set(kit.pads.map((pad) => pad.asset))
}

export interface Track {
  id: string
  name: string
  kind: Clip['kind']
  color: string
  gain: number
  pan: number
  automation?: TrackAutomation
  mute: boolean
  solo: boolean
  clips: Clip[]
  effects?: TrackEffect[]
  effectsBypassed?: boolean
  instrument?: InstrumentId
  samplePads?: SamplePad[]
  midiChannel?: number
  midiProgram?: number
}
export interface LoopRegion {
  start: number
  end: number
  enabled: boolean
}
export interface TimelineMarker {
  id: string
  name: string
  beat: number
}
export interface LoopScenePad {
  trackId: string
  clipId: string
}
export interface LoopScene {
  id: string
  name: string
  pads: LoopScenePad[]
}
export const sceneNameLimit = 80
export const markerNameLimit = 80
export const minimumLoopLength = 0.25
export interface Project {
  version: 1
  id: string
  name: string
  bpm: number
  master: number
  musicalKey?: MusicalKey
  tracks: Track[]
  loop?: LoopRegion
  markers?: TimelineMarker[]
  loopScenes?: LoopScene[]
}
export const colors = ['#bd9afa', '#f4a483', '#8bc9c4', '#8faee9', '#dfa7c7', '#d5c783']
export const uid = () => crypto.randomUUID()
export const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n))
export const beats = (seconds: number, bpm: number) => (seconds * bpm) / 60
export const seconds = (beat: number, bpm: number) => (beat * 60) / bpm
export const lengthOf = (clip: Clip, bpm: number) =>
  clip.kind === 'audio' ? beats(clip.seconds, bpm) : clip.length
export function endOf(p: Project) {
  return p.tracks.reduce(
    (end, track) =>
      track.clips.reduce((max, clip) => Math.max(max, clip.start + lengthOf(clip, p.bpm)), end),
    0,
  )
}
export function hasMidiNotes(track: Track) {
  return (
    track.kind === 'midi' &&
    track.clips.some((clip) => clip.kind === 'midi' && clip.notes.some((note) => note.velocity > 0))
  )
}
export const snapped = (beat: number, snap: boolean) =>
  Math.max(0, snap ? Math.round(beat * 4) / 4 : beat)
export function makeTrack(kind: Clip['kind'], name: string, index: number): Track {
  return {
    id: uid(),
    name,
    kind,
    color: colors[index % colors.length],
    gain: 0.8,
    pan: 0,
    mute: false,
    solo: false,
    clips: [],
  }
}
export function slice(clip: Clip, from: number, to: number, bpm: number): Clip {
  const start = clip.start + from
  if (clip.kind === 'audio')
    return {
      ...clip,
      start,
      offset:
        clip.offset +
        (clip.reversed ? Math.max(0, clip.seconds - seconds(to, bpm)) : seconds(from, bpm)),
      seconds: seconds(to - from, bpm),
    }
  const { notes, swing } = sliceMidiNotes(clip, from, to)
  const result = { ...clip, start, length: to - from, notes }
  if (swing === undefined) delete result.swing
  return result
}
export function split(clip: Clip, at: number, bpm: number): Clip[] {
  const pos = at - clip.start
  const length = lengthOf(clip, bpm)
  if (pos <= 0.0001 || pos >= length - 0.0001) return [clip]
  return [slice(clip, 0, pos, bpm), { ...slice(clip, pos, length, bpm), id: uid() }]
}
export function audible(track: Track, project: Project) {
  return !track.mute && (!project.tracks.some((t) => t.solo) || track.solo)
}
export function newProject(): Project {
  return { version: 1, id: uid(), name: 'Untitled session', bpm: 108, master: 0.85, tracks: [] }
}
export function midiClip(start: number, instrument: InstrumentId = defaultInstrument): MidiClip {
  return {
    id: uid(),
    name: getInstrument(instrument).name,
    start,
    kind: 'midi',
    length: usesPadEditor(instrument) ? 4 : 16,
    notes: [],
  }
}
export const pitchName = (pitch: number) =>
  ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'][pitch % 12] +
  (Math.floor(pitch / 12) - 1)

export function sourceIds(project: Project) {
  const sources = new Set<string>()
  for (const track of project.tracks) {
    for (const pad of track.samplePads ?? []) sources.add(pad.asset)
    for (const clip of track.clips) {
      if (clip.kind === 'audio') sources.add(clip.asset)
    }
  }
  return sources
}

export function orderedMarkers(project: Project) {
  return (project.markers ?? []).slice().sort((a, b) => a.beat - b.beat)
}

export function audioClipIds(tracks: Track[]) {
  return new Map(
    tracks.map((track) => [
      track.id,
      new Set(track.clips.filter((clip) => clip.kind === 'audio').map((clip) => clip.id)),
    ]),
  )
}

export function pruneLoopScenes(project: Project) {
  if (!project.loopScenes?.length) return
  const clipIds = audioClipIds(project.tracks)
  project.loopScenes = project.loopScenes
    .map((scene) => ({
      ...scene,
      pads: scene.pads.filter(({ trackId, clipId }) => clipIds.get(trackId)?.has(clipId)),
    }))
    .filter((scene) => scene.pads.length > 0)
}
