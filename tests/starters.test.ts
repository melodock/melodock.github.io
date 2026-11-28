import { expect, test } from 'vitest'
import { drumPadFor } from '../src/project/drums'
import { isDrumKit, isInstrumentId } from '../src/project/instruments'
import { endOf, sourceIds } from '../src/project/model'
import {
  makeStarterProject,
  projectStarters,
  starterBeats,
  starterUsesRecordings,
} from '../src/project/starters'

const ids = (project: ReturnType<typeof makeStarterProject>) => [
  project.id,
  ...(project.markers ?? []).map((marker) => marker.id),
  ...project.tracks.flatMap((track) => [
    track.id,
    ...(track.effects ?? []).map((effect) => effect.id),
    ...track.clips.flatMap((clip) => [
      clip.id,
      ...(clip.kind === 'midi' ? clip.notes.map((note) => note.id) : []),
    ]),
  ]),
]

test('materializes bounded, playable notes in each starter and gives every copy fresh IDs', () => {
  for (const starter of projectStarters) {
    const fresh = makeStarterProject(starter)
    const copy = makeStarterProject(starter)
    expect(endOf(fresh)).toBe(starterBeats)
    expect(fresh.markers?.map((marker) => marker.beat)).toEqual([0, 8])
    expect(sourceIds(fresh).size).toBe(0)
    const allIds = [...ids(fresh), ...ids(copy)]
    expect(new Set(allIds).size).toBe(allIds.length)
    for (const track of fresh.tracks) {
      expect(isInstrumentId(track.instrument)).toBe(true)
      for (const clip of track.clips) {
        if (clip.kind !== 'midi') throw new Error('A starter must be editable MIDI.')
        expect(clip.notes.length, clip.name).toBeGreaterThan(0)
        for (const note of clip.notes) {
          expect(note.beat).toBeGreaterThanOrEqual(0)
          expect(note.beat + note.length).toBeLessThanOrEqual(clip.length)
          expect(note.length * note.velocity).toBeGreaterThan(0)
          expect(note.velocity).toBeLessThanOrEqual(1)
          expect(note.pitch).toBeGreaterThanOrEqual(0)
          expect(note.pitch).toBeLessThanOrEqual(127)
          if (isDrumKit(track.instrument)) expect(drumPadFor(note.pitch)).toBeDefined()
        }
      }
    }
  }
})

test('catalog identifies the starters that need recorded banks', () => {
  expect(projectStarters.filter(starterUsesRecordings).map((starter) => starter.name)).toEqual([
    'After Hours',
    'Garage Run',
    'Cedar Trail',
  ])
})
