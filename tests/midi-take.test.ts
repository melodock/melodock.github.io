import { describe, expect, it } from 'vitest'
import { createMidiTake } from '../src/project/midi-take'
import { makeTrack, midiClip } from '../src/project/model'

describe('MIDI takes', () => {
  it('records overlapping key holds at their own onsets and keeps original notes immutable', () => {
    const track = makeTrack('midi', 'Piano', 0)
    const region = midiClip(4)
    region.length = 2
    region.notes.push({ id: 'original', beat: 0, length: 0.25, pitch: 72, velocity: 1 })
    track.clips.push(region)
    const take = createMidiTake(track, 4.5, region.id)
    take.press('a', 60, 0.75, 4.75)
    take.press('a', 66, 0.2, 5)
    take.press('f', 65, 0.5, 5)
    expect(take.release('f', 5.5)).toBe(true)
    expect(take.release('f', 6)).toBe(false)
    const result = take.finish(6.125)!
    expect(result.id).toBe(region.id)
    expect(region.notes).toHaveLength(1)
    expect(result.notes[0]).toEqual(region.notes[0])
    expect(result.notes[1]).toMatchObject({ beat: 1, length: 0.5, pitch: 65, velocity: 0.5 })
    expect(result.notes[2]).toMatchObject({ beat: 0.75, length: 1.375, pitch: 60, velocity: 0.75 })
    expect(result.length).toBe(2.25)
  })

  it('creates a new take outside a region and skips empty takes', () => {
    const track = makeTrack('midi', 'Piano', 0)
    const region = midiClip(0)
    track.clips.push(region)
    expect(createMidiTake(track, 20).finish(21)).toBeUndefined()
    const take = createMidiTake(track, 20, region.id)
    take.press('touch:1', 60, 0.6, 20.5)
    const result = take.finish(22)!
    expect(result.id).not.toBe(region.id)
    expect(result).toMatchObject({ start: 20, length: 2, name: 'Piano take' })
    expect(result.notes[0]).toMatchObject({ beat: 0.5, length: 1.5, pitch: 60 })
  })
})
