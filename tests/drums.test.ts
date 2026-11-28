import { describe, expect, it } from 'vitest'
import {
  copyDrumBar,
  drumPadFor,
  drumSteps,
  editDrumStep,
  replaceDrumBar,
  stepsPerBar,
} from '../src/project/drums'
import { midiClip, makeTrack, newProject } from '../src/project/model'
import { readMidiFile, writeMidiFile } from '../src/midi/file'

describe('drum sequences', () => {
  it('copies bar-relative timing and replaces only the destination bar', () => {
    const source = midiClip(0, 'circuit')
    source.notes = [{ id: 'a', pitch: 42, beat: 0.259, length: 0.3, velocity: 0.49 }]
    const target = midiClip(0, 'warehouse')
    target.length = 4.35
    const outside = { id: 'b', pitch: 36, beat: 2, length: 0.25, velocity: 1 }
    target.notes = [outside, { ...outside, id: 'c', beat: 4 }]
    const copied = replaceDrumBar(target, 1, copyDrumBar(source, 0))
    expect(copied).toHaveLength(2)
    expect(copied[0]).toBe(outside)
    expect(copied[1]).toMatchObject({ beat: 4.259, pitch: 42, velocity: 0.49 })
    expect(copied[1].length).toBeCloseTo(0.091)
    expect(copied[1].id).not.toBe('a')
  })
  it('groups recognized aliases and unquantized hits by step without moving them', () => {
    const clip = midiClip(0, 'circuit')
    const hit = { id: 'a', pitch: 35, beat: 0.267, length: 0.125, velocity: 0.8 }
    const other = { id: 'b', pitch: 90, beat: 0.265, length: 0.125, velocity: 0.8 }
    clip.notes = [hit, other]
    const hits = drumSteps(clip, 0).get(36 * stepsPerBar + 1)!
    expect(hits).toEqual([hit])
    expect(editDrumStep(clip, hits, 36, 0.25, 0.5, true)).toEqual([
      { ...hit, velocity: 0.5 },
      other,
    ])
    expect(editDrumStep(clip, hits, 36, 0.25, 0.5, false)).toEqual([other])
    expect(hit.velocity).toBe(0.8)
    expect(drumPadFor(other.pitch)).toBeUndefined()
  })

  it('adds steps across bars and clips the stored final note to the region', () => {
    const clip = midiClip(8, 'warehouse')
    expect(clip.length).toBe(4)
    clip.length = 7.625
    clip.notes = editDrumStep(clip, [], 49, 7.5, 1, false)
    expect(clip.notes[0]).toMatchObject({ beat: 7.5, length: 0.125, pitch: 49, velocity: 1 })
    expect(drumSteps(clip, 0).size).toBe(0)
    expect(drumSteps(clip, 1).get(49 * stepsPerBar + 14)).toEqual(clip.notes)
  })

  it('exports a factory drum kit on MIDI channel 10 regardless of track order', () => {
    const project = newProject()
    const kit = makeTrack('midi', 'Groove', 0)
    kit.instrument = 'circuit'
    kit.midiProgram = 45
    kit.midiChannel = 2
    const clip = midiClip(0, kit.instrument)
    clip.notes = [{ id: 'd', beat: 1, pitch: 38, length: 0.25, velocity: 90 / 127 }]
    kit.clips.push(clip)
    project.tracks = [kit]
    expect(readMidiFile(writeMidiFile(project), 'Groove').parts[0]).toMatchObject({
      name: 'Groove',
      channel: 9,
      program: undefined,
      notes: [{ beat: 1, length: 0.25, pitch: 38, velocity: 90 / 127 }],
    })
  })
})
