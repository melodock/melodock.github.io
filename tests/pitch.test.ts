import { expect, test } from 'vitest'
import { pitchShiftChannels, stretchChannels } from '../src/audio/time-stretch'
import { semitonesBetween, transposeKey } from '../src/project/musical-key'

const rate = 16000
const tone = () =>
  Float32Array.from(
    { length: rate },
    (_, frame) => 0.4 * Math.sin((2 * Math.PI * 440 * frame) / rate),
  )
function frequency(pcm: Float32Array) {
  const crossings: number[] = []
  for (let i = rate * 0.25; i < rate * 0.7; i++)
    if (pcm[i - 1] <= 0 && pcm[i] > 0) crossings.push(i)
  return ((crossings.length - 1) * rate) / (crossings.at(-1)! - crossings[0])
}

test('transposes in both directions while preserving stereo alignment, frames and immutable media', () => {
  const raw = tone()
  const right = raw.map((sample) => -sample / 2)
  for (const semitones of [-12, -5, 3, 7, 12]) {
    const [left, processed] = pitchShiftChannels([raw, right], rate, semitones)
    expect(left.length).toBe(raw.length)
    expect(frequency(left)).toBeGreaterThan(440 * 2 ** (semitones / 12) - 2)
    expect(frequency(left)).toBeLessThan(440 * 2 ** (semitones / 12) + 2)
    expect(processed.every((sample, i) => Math.abs(sample + left[i] / 2) < 1e-6)).toBe(true)
  }
  expect(raw).toEqual(tone())
})

test('changes length without changing the fundamental, and maps the nearest key interval', () => {
  for (const duration of [0.75, 1.45]) {
    const [stretch] = stretchChannels([tone()], Math.round(rate * duration), rate)
    expect(stretch.length).toBe(Math.round(rate * duration))
    expect(frequency(stretch)).toBeGreaterThan(439)
    expect(frequency(stretch)).toBeLessThan(441)
  }
  expect(semitonesBetween('B major', 'C major')).toBe(1)
  expect(semitonesBetween('D minor', 'B minor')).toBe(-3)
  expect(transposeKey('D minor', -3)).toBe('B minor')
})

test('transposes a loop and changes its bar length in one pass', () => {
  const [fitted] = pitchShiftChannels([tone()], rate, 3, Math.round(rate * 0.88))
  expect(fitted.length).toBe(Math.round(rate * 0.88))
  expect(frequency(fitted)).toBeCloseTo(440 * 2 ** (3 / 12), 0)
})
