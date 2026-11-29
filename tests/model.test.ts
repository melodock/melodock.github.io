import { describe, it, expect } from 'vitest'
import { nightSignal } from '../src/project/demo'
import {
  audible,
  endOf,
  lengthOf,
  slice,
  split,
  type AudioClip,
  type MidiClip,
} from '../src/project/model'
import { peaks, wav } from '../src/audio/pcm'

describe('immutable region editing', () => {
  const audio: AudioClip = {
    kind: 'audio',
    asset: 'a',
    offset: 0.2,
    seconds: 2,
    start: 4,
    id: 'r',
    name: 'Take',
  }
  it('splits on the grid without copying or changing source media', () => {
    const [a, b] = split(audio, 6, 120) as AudioClip[]
    expect(a.seconds).toBe(1)
    expect(b.offset).toBe(1.2)
    expect(b.start).toBe(6)
    expect(a.asset).toBe(b.asset)
    expect(audio.seconds).toBe(2)
  })
  it('preserves real audio duration when tempo changes', () => {
    expect(lengthOf(audio, 120)).toBe(4)
    expect(lengthOf(audio, 60)).toBe(2)
  })
  it('clips notes crossing a MIDI edit boundary', () => {
    const c: MidiClip = {
      kind: 'midi',
      id: 'm',
      name: 'm',
      start: 0,
      length: 4,
      notes: [{ id: 'n', beat: 1, pitch: 62, velocity: 0.7, length: 2 }],
    }
    expect(slice(c, 2, 4, 120)).toMatchObject({
      start: 2,
      length: 2,
      notes: [{ beat: 0, length: 1, pitch: 62 }],
    })
    expect(split(c, 4, 120)).toEqual([c])
  })
  it('constructs an eight-bar session with mute taking precedence over solo', () => {
    const p = nightSignal()
    expect(endOf(p)).toBeCloseTo(32)
    p.tracks[0].solo = true
    expect(audible(p.tracks[1], p)).toBe(false)
    p.tracks[0].mute = true
    expect(audible(p.tracks[0], p)).toBe(false)
  })
})
describe('PCM interchange', () => {
  it('stores float take sources without clipping or rounding the PCM', () => {
    const data = new DataView(
      wav(
        [new Float32Array([1.25, 0.000013]), new Float32Array([-1.5, -0.000017])],
        48000,
        'float32',
      ),
    )
    expect(data.getUint16(20, true)).toBe(3)
    expect(data.getUint16(34, true)).toBe(32)
    expect(data.getUint32(44, true)).toBe(2)
    expect(data.getUint32(52, true)).toBe(16)
    expect([56, 60, 64, 68].map((offset) => data.getFloat32(offset, true))).toEqual([
      1.25,
      -1.5,
      Math.fround(0.000013),
      Math.fround(-0.000017),
    ])
  })
  it('writes interleaved little-endian stereo with saturating quantization', () => {
    const data = new DataView(
      wav([new Float32Array([-2, 0.5]), new Float32Array([2, -0.5])], 48000),
    )
    expect(data.getUint32(24, true)).toBe(48000)
    expect(data.getUint32(40, true)).toBe(8)
    expect([44, 46, 48, 50].map((i) => data.getInt16(i, true))).toEqual([
      -32768, 32767, 16384, -16384,
    ])
  })
  it('packs signed 24-bit PCM and pads an odd-sized RIFF data chunk', () => {
    const bytes = wav([new Float32Array([-2, -1 / 32768, 2])], 44100, 24)
    const header = new DataView(bytes)
    expect(header.getUint32(4, true)).toBe(bytes.byteLength - 8)
    expect(header.getUint16(34, true)).toBe(24)
    expect(header.getUint32(40, true)).toBe(9)
    expect([...new Uint8Array(bytes, 44)]).toEqual([0, 0, 128, 0, 255, 255, 255, 255, 127, 0])
  })
  it('retains opposite-polarity and final partial-block peaks across channels', () => {
    const a = new Float32Array(257),
      b = a.slice()
    a[0] = 0.75
    b[5] = -0.5
    b[256] = 1
    expect(Array.from(peaks([a, b]))).toEqual([-0.5, 0.75, 0, 1])
  })
})
