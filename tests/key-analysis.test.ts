import { expect, test } from 'vitest'
import { estimateKey, keyWindowSize } from '../src/audio/key-analysis'
import { matchableKey, semitonesBetween } from '../src/project/musical-key'
import { cadence } from './fixtures/key-audio'

test.each([
  [44100, 48, false, 'C major'],
  [48000, 50, true, 'D minor'],
  [32000, 51, true, 'E♭ minor'],
  [48000, 55, false, 'G major'],
] as const)(
  'estimates a polyphonic cadence at %i Hz including opposite stereo polarity',
  (rate, root, minor, key) => {
    const audio = cadence(rate, root, minor)
    expect(estimateKey([audio, audio.map((value) => -value)], rate)[0]).toBe(key)
  },
)

test('rejects silence, broadband noise and a single note even with overtones', () => {
  const rate = 44100
  const samples = keyWindowSize(rate) * 10
  expect(estimateKey([new Float32Array(samples)], rate)).toEqual([])
  let seed = 17
  const noise = Float32Array.from({ length: samples }, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2 ** 31 - 1
  })
  expect(estimateKey([noise], rate)).toEqual([])
  const solo = Float32Array.from({ length: samples }, (_, i) => {
    const angle = (2 * Math.PI * 220 * i) / rate
    return 0.4 * (Math.sin(angle) + 0.6 * Math.sin(3 * angle) + 0.4 * Math.sin(5 * angle))
  })
  expect(estimateKey([solo], rate)).toEqual([])
})

test('matches modes via the relative key and calculates the shortest transposition', () => {
  expect(matchableKey('D minor', 'G major')).toBe('E minor')
  expect(semitonesBetween('D minor', matchableKey('D minor', 'G major'))).toBe(2)
  expect(matchableKey('C major', 'B minor')).toBe('D major')
  expect(matchableKey('A major', 'G major')).toBe('G major')
  expect(matchableKey('E minor', 'C major')).toBe('A minor')
})
