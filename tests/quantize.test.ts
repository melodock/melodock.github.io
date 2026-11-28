import { expect, it } from 'vitest'
import type { MidiClip } from '../src/project/model'
import { quantizeNotes } from '../src/project/quantize'

const clip: MidiClip = {
  id: 'phrase',
  start: 0,
  kind: 'midi',
  name: 'Phrase',
  length: 4,
  notes: [
    { id: 'first', pitch: 60, beat: 0.38, length: 1, velocity: 0.7 },
    { id: 'last', pitch: 72, beat: 3.7, length: 0.29, velocity: 0.5 },
  ],
}

it('quantizes only the selected note and keeps its pitch, length and velocity', () => {
  const notes = quantizeNotes(clip, 0.5, 'first')
  expect(notes[0]).toEqual({ ...clip.notes[0], beat: 0.5 })
  expect(notes[1]).toBe(clip.notes[1])
})
it('quantizes the complete region and fits the last note without shortening it', () => {
  const notes = quantizeNotes(clip, 0.25)
  expect(notes.map(({ beat, length }) => [beat, length])).toEqual([
    [0.5, 1],
    [3.5, 0.29],
  ])
  expect(quantizeNotes({ ...clip, notes }, 0.25)).toEqual(notes)
})
