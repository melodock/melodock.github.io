import { describe, expect, it } from 'vitest'
import { makeTrack, midiClip, newProject, split } from '../src/project/model'
import { midiNoteTiming, straightBeat, swingBeat } from '../src/project/swing'
import { createMidiTake } from '../src/project/midi-take'
import { readMidiFile, writeMidiFile } from '../src/midi/file'

describe('clip swing', () => {
  it('keeps half-beat boundaries fixed and inverts a partial final pair', () => {
    const clip = midiClip(0, 'circuit')
    expect(swingBeat(clip, 0.25)).toBe(0.25)
    clip.swing = 70
    expect(swingBeat(clip, 0.25)).toBeCloseTo(0.35)
    expect(swingBeat(clip, 0.5)).toBe(0.5)
    clip.length = 1.4
    let previous = -1
    for (let i = 0; i <= 140; i++) {
      const beat = i / 100
      const swung = swingBeat(clip, beat)
      expect(swung).toBeGreaterThan(previous)
      expect(straightBeat(clip, swung)).toBeCloseTo(beat, 10)
      previous = swung
    }
    expect(swingBeat(clip, 1.4)).toBe(1.4)
  })

  it('preserves audible timing at arbitrary and aligned split points', () => {
    const clip = midiClip(3, 'warehouse')
    clip.swing = 70
    clip.notes.push({ id: 'a', pitch: 42, beat: 0.25, length: 0.4, velocity: 0.8 })
    const [left, right] = split(clip, 3.3, 120)
    if (left.kind !== 'midi' || right.kind !== 'midi') throw new Error('Expected MIDI clips.')
    expect(left.notes).toHaveLength(0)
    expect(right.swing).toBeUndefined()
    expect(right.start + midiNoteTiming(right, right.notes[0]).beat).toBeCloseTo(3.35)
    expect(right.start + midiNoteTiming(right, right.notes[0]).end).toBeCloseTo(
      3 + midiNoteTiming(clip, clip.notes[0]).end,
    )
    const [first, second] = split(clip, 3.5, 120)
    if (first.kind !== 'midi' || second.kind !== 'midi') throw new Error('Expected MIDI clips.')
    expect(first.swing).toBe(70)
    expect(second.swing).toBe(70)
    expect(midiNoteTiming(first, first.notes[0]).beat).toBeCloseTo(0.35)
    expect(midiNoteTiming(second, second.notes[0]).beat).toBe(0)
  })

  it('keeps recorded onsets and ends through a swung overdub even when the clip grows', () => {
    const track = makeTrack('midi', 'Kit', 0)
    const clip = midiClip(3, 'circuit')
    clip.swing = 70
    clip.length = 1.4
    track.clips.push(clip)
    const take = createMidiTake(track, 3, clip.id)
    take.press('a', 36, 0.7, 4.32)
    take.release('a', 4.38)
    take.press('b', 38, 0.8, 4.54)
    const result = take.finish(4.63)!
    expect(result.swing).toBe(70)
    expect(result.length).toBe(1.75)
    expect(clip.notes).toHaveLength(0)
    expect(midiNoteTiming(result, result.notes[0]).beat).toBeCloseTo(1.32)
    expect(midiNoteTiming(result, result.notes[0]).end).toBeCloseTo(1.38)
    expect(midiNoteTiming(result, result.notes[1]).beat).toBeCloseTo(1.54)
  })

  it('applies swing to exported notes while retaining the original MIDI data', () => {
    const project = newProject()
    const track = makeTrack('midi', 'Kit', 0)
    track.instrument = 'circuit'
    const clip = midiClip(0, track.instrument)
    clip.swing = 70
    clip.notes.push({ id: 'a', pitch: 42, beat: 0.25, length: 0.25, velocity: 100 / 127 })
    track.clips.push(clip)
    project.tracks.push(track)
    const { parts } = readMidiFile(writeMidiFile(project), 'Pattern')
    expect(parts[0].notes[0].beat).toBeCloseTo(0.35)
    expect(parts[0].notes[0].length).toBeCloseTo(0.15)
    expect(clip.notes[0].beat).toBe(0.25)
  })
})
