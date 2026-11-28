import { describe, expect, it, vi } from 'vitest'
import { midiInput } from '../src/midi/input'

function setup() {
  const press = vi.fn()
  const release = vi.fn()
  const input = midiInput({ press, release })
  return {
    press,
    release,
    reset: input.reset,
    send: (time: number, ...bytes: number[]) => input.message(Uint8Array.from(bytes), time),
  }
}

describe('hardware MIDI note gates', () => {
  it('maps note velocities and treats zero-velocity note-on as a release', () => {
    const { send, press, release } = setup()
    send(1, 0xf8)
    send(2, 0x90, 62)
    send(3, 0x90, 132, 119)
    send(4, 0x91, 64, 93)
    send(5, 0x91, 64, 0)
    expect(press.mock.calls).toEqual([['midi:1:64', 64, 93 / 127, 4]])
    expect(release.mock.calls).toEqual([['midi:1:64', 5]])
  })

  it('extends notes under sustain on their own channel and releases pedal-held gates', () => {
    const { send, release } = setup()
    send(0, 0x90, 60, 55)
    send(1, 0x91, 60, 83)
    send(2, 0xb0, 64, 127)
    send(3, 0x80, 60, 22)
    send(4, 0x81, 60, 25)
    send(5, 0x90, 62, 60)
    expect(release.mock.calls).toEqual([['midi:1:60', 4]])
    send(6, 0xb0, 64, 0)
    expect(release.mock.calls).toEqual([
      ['midi:1:60', 4],
      ['midi:0:60', 6],
    ])
    send(7, 0xb0, 123, 0)
    expect(release.mock.calls.at(-1)).toEqual(['midi:0:62', 7])
  })

  it('rearticulates repeated pitches and clears notes and sustain when detached', () => {
    const { send, press, release, reset } = setup()
    send(1, 0x90, 60, 50)
    send(2, 0xb0, 64, 127)
    send(3, 0x80, 60, 50)
    send(4, 0x90, 60, 100)
    expect(press).toHaveBeenCalledTimes(2)
    expect(release.mock.calls).toEqual([['midi:0:60', 4]])
    reset()
    send(5, 0x80, 60, 0)
    send(6, 0x90, 65, 90)
    send(7, 0x80, 65, 0)
    expect(release.mock.calls).toEqual([
      ['midi:0:60', 4],
      ['midi:0:60', undefined],
      ['midi:0:65', 7],
    ])
  })
})
