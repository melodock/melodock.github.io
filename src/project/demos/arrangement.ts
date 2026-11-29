import type { InstrumentId } from '../instruments'
import type { MusicalKey } from '../musical-key'
import { makeTrack, midiClip, newProject, seconds, uid, type Project, type Track } from '../model'

export type Demo = {
  name: string
  style: string
  bpm: number
  key: MusicalKey
  bars: number
  description: string
  create: () => Project
}

export type Song = Omit<Demo, 'create'>
export type Event = [beat: number, pitch: number, duration: number, velocity: number]
type Chord = { root: number; notes: number[] }
export type Section = { label: string; start: number; harmony: readonly Chord[] }
export type Rhythm = [beat: number, duration: number, velocity: number]

export const chord = (root: number, ...notes: number[]): Chord => ({ root, notes })

export function makeSong(info: Song, sections: readonly Section[]) {
  const project = newProject()
  project.name = info.name
  project.bpm = info.bpm
  project.musicalKey = info.key
  project.master = 0.88
  project.markers = sections.map(({ label, start }) => ({ id: uid(), name: label, beat: start }))
  project.loop = { start: sections[1].start, end: sections[2].start, enabled: false }
  return project
}

export function channel(
  project: Project,
  name: string,
  gain: number,
  pan = 0,
  instrument?: InstrumentId,
) {
  const track = makeTrack(instrument ? 'midi' : 'audio', name, project.tracks.length)
  track.instrument = instrument
  track.gain = gain
  track.pan = pan
  project.tracks.push(track)
  return track
}

export function phrase(track: Track, section: Section, notes: Event[], swing?: number) {
  track.clips.push({
    ...midiClip(section.start, track.instrument),
    name: section.label,
    length: section.harmony.length * 4,
    notes: notes.map(([beat, pitch, length, velocity]) => ({
      id: uid(),
      beat,
      pitch,
      length,
      velocity,
    })),
    ...(swing === undefined ? {} : { swing }),
  })
}

export function keys(section: Section, rhythm: Rhythm[], spread: number) {
  return section.harmony.flatMap(({ notes }, bar) =>
    rhythm.flatMap(([beat, duration, velocity]) =>
      notes.map((pitch, index): Event => [
        bar * 4 + beat + spread * index,
        pitch,
        duration - spread * index,
        velocity + (index % 2 ? 0.035 : 0),
      ]),
    ),
  )
}

export function bassNotes(section: Section, rhythms: readonly Event[][]) {
  return section.harmony.flatMap(({ root }, bar) =>
    rhythms[bar % rhythms.length].map(([beat, semitones, length, velocity]): Event => [
      bar * 4 + beat,
      root + semitones,
      length,
      velocity,
    ]),
  )
}

export function audioBed(
  project: Project,
  track: Track,
  asset: string,
  sections: readonly Section[],
) {
  track.clips = sections.map(({ label, start, harmony }, index) => {
    const length = seconds(harmony.length * 4, project.bpm)
    return {
      kind: 'audio',
      id: uid(),
      asset: 'demo/library/' + asset,
      name: label + ' · texture',
      start,
      offset: 0,
      seconds: length,
      gainDb: index === 2 ? 0 : -3,
      fades: index === 3 ? { high: { start: length - 1, end: length } } : undefined,
    }
  })
  project.loopScenes = [sections[1].label, sections[2].label].map((name, index) => ({
    id: uid(),
    name,
    pads: [{ trackId: track.id, clipId: track.clips[index + 1].id }],
  }))
}
