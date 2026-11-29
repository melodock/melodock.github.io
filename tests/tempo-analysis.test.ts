import { readFile } from 'node:fs/promises'
import { expect, test } from 'vitest'
import { estimateTempo } from '../src/audio/tempo-analysis'
import { pulseTrain } from './fixtures/tempo-audio'

test.each([76, 96.4, 120, 132, 179])(
  'estimates %s BPM with lead-in silence and stereo phase',
  (bpm) => {
    const rate = 22050
    const pulse = pulseTrain(bpm, rate, 16, true)
    const left = new Float32Array(pulse.length + rate / 2)
    left.set(pulse, rate / 2)
    const candidates = estimateTempo([left, left.map((sample) => -sample)], rate)
    expect(Math.abs(candidates[0] - bpm)).toBeLessThan(0.65)
  },
)

test.each([
  ['demo/drums.wav', 108],
  ['loops/dusk-tape/drums.wav', 86],
  ['loops/pulse-grid/drums.wav', 124],
])('detects tempo in an original drum loop %s', async (path, bpm) => {
  const bytes = await readFile(new URL('../public/' + path, import.meta.url))
  const source = Float32Array.from(
    { length: (bytes.length - 44) / 2 },
    (_, frame) => bytes.readInt16LE(44 + frame * 2) / 32768,
  )
  const candidates = estimateTempo([source], bytes.readUInt32LE(24))
  expect(Math.abs(candidates[0] - bpm)).toBeLessThan(1)
  if (bpm / 2 >= 45)
    expect(candidates.slice(1, 3).some((candidate) => Math.abs(candidate - bpm / 2) < 1)).toBe(true)
})

test('estimates tempo across separate windows and rejects silence or a steady tone', () => {
  const rate = 16000
  const pulse = pulseTrain(115, rate, 12)
  const combined = new Float32Array(pulse.length * 2)
  combined.set(pulse)
  combined.set(pulse.slice().reverse(), pulse.length)
  expect(Math.abs(estimateTempo([combined], rate, pulse.length)[0] - 115)).toBeLessThan(0.7)
  expect(estimateTempo([new Float32Array(rate * 4)], rate)).toEqual([])
  const tone = Float32Array.from(
    { length: rate * 5 },
    (_, i) => 0.5 * Math.sin((2 * Math.PI * 293 * i) / rate),
  )
  expect(estimateTempo([tone], rate)).toEqual([])
  expect(estimateTempo([pulse.slice(0, rate / 4)], rate)).toEqual([])
})
