import { describe, expect, it } from 'vitest'
import { readMidiFile, writeMidiFile } from '../src/midi/file'
import { makeTrack, midiClip, newProject } from '../src/project/model'
import { smf, splitChannelMidi, twoPartMidi } from './fixtures/midi'

describe('Standard MIDI File interchange', () => {
  it('splits format 0 by channel and applies sustain to running-status notes', () => {
    const result = readMidiFile(splitChannelMidi, 'Groove')
    expect(result.bpm).toBe(120)
    expect(result.tempoChanges).toBe(false)
    expect(result.parts).toEqual([
      {
        name: 'Groove · Ch 3',
        channel: 2,
        program: 12,
        length: 1,
        notes: [
          { beat: 0, length: 1, pitch: 60, velocity: 100 / 127 },
          { beat: 0, length: 1, pitch: 64, velocity: 70 / 127 },
        ],
      },
      {
        name: 'Groove · Ch 10',
        channel: 9,
        program: undefined,
        length: 1,
        notes: [{ beat: 0, length: 0.5, pitch: 36, velocity: 112 / 127 }],
      },
    ])
  })

  it('preserves format 1 track names, initial tempo, leading silence and later tempo notice', () => {
    const { parts, bpm, tempoChanges } = readMidiFile(twoPartMidi, 'Test')
    expect(bpm).toBe(96)
    expect(tempoChanges).toBe(true)
    expect(parts.map(({ name, channel, program }) => [name, channel, program])).toEqual([
      ['Keys', 0, 4],
      ['Lead', 2, 80],
    ])
    expect(parts[0].notes).toEqual([{ beat: 0.5, length: 0.5, pitch: 60, velocity: 100 / 127 }])
  })

  it('writes format 1 with alignment, velocity, Unicode names and assigned MIDI data', () => {
    const project = newProject()
    project.bpm = 96
    const first = makeTrack('midi', 'Pad 夜', 0)
    first.midiChannel = 13
    first.midiProgram = 89
    first.mute = true
    const region = midiClip(5)
    region.length = 4
    region.notes = [
      { id: 'a', beat: 0.125, length: 0.375, pitch: 61, velocity: 91 / 127 },
      { id: 'b', beat: 0.5, length: 0.5, pitch: 61, velocity: 1 },
      { id: 'c', beat: 2, length: 0.5, pitch: 61, velocity: 0 },
    ]
    first.clips.push(region)
    const second = makeTrack('midi', 'Bass', 1)
    const bass = midiClip(0)
    bass.notes.push({ id: 'd', beat: 0, length: 1, pitch: 46, velocity: 0.5 })
    second.clips.push(bass)
    project.tracks = [first, second, makeTrack('audio', 'Ignored', 2)]
    const encoded = writeMidiFile(project)
    expect([...encoded.subarray(8, 14)]).toEqual([0, 1, 0, 3, 3, 192])
    const full = readMidiFile(encoded, 'Export')
    expect(full.bpm).toBe(96)
    expect(full.parts[0]).toEqual({
      name: 'Pad 夜',
      channel: 13,
      program: 89,
      length: 9,
      notes: [
        { beat: 5.125, length: 0.375, pitch: 61, velocity: 91 / 127 },
        { beat: 5.5, length: 0.5, pitch: 61, velocity: 1 },
      ],
    })
    const single = readMidiFile(writeMidiFile(project, second.id), 'Bass')
    expect(single.parts).toHaveLength(1)
    expect(single.parts[0].notes[0]).toMatchObject({ pitch: 46, velocity: 64 / 127 })
  })

  it('rejects truncated tracks, invalid running status, unsupported timing and empty files', () => {
    expect(() => readMidiFile(twoPartMidi.subarray(0, -1), 'Broken')).toThrow('Truncated')
    expect(() => readMidiFile(smf(0, [[0, 60, 127, 0, 0xff, 0x2f, 0]]), 'Broken')).toThrow(
      'running status',
    )
    expect(() => readMidiFile(smf(2, [[0, 0xff, 0x2f, 0]]), 'Patterns')).toThrow('formats 0 and 1')
    expect(() => readMidiFile(smf(0, [[0, 0xff, 0x2f, 0]], 0xe728), 'Frames')).toThrow('SMPTE')
    expect(() => readMidiFile(smf(0, [[0, 0xff, 0x2f, 0]]), 'Empty')).toThrow('no playable notes')
  })
})
