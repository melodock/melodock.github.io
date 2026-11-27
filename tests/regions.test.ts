import { expect, it } from 'vitest'
import { peakOfRegion } from '../src/audio/region-render'
import { peakStride, peaks } from '../src/audio/pcm'
import { split, type AudioClip } from '../src/project/model'
import {
  fadeDuration,
  fadeLevel,
  resizeAudioClip,
  setFade,
  sourcePosition,
} from '../src/project/regions'

const clip: AudioClip = {
  asset: 'source',
  id: 'clip',
  kind: 'audio',
  name: 'Clip',
  start: 0,
  offset: 0.25,
  seconds: 0.5,
}

it('keeps fade anchors through splits and maps the ends to the reversed playback direction', () => {
  const faded = setFade(setFade(clip, 'in', 0.25), 'out', 0.125)
  const reversed = { ...faded, reversed: true }
  expect(fadeDuration(reversed, 'in')).toBe(0.125)
  expect(fadeDuration(reversed, 'out')).toBe(0.25)
  const [first, second] = split(reversed, 0.5, 120) as AudioClip[]
  expect(first.offset).toBe(0.5)
  expect(second.offset).toBe(0.25)
  expect(first.fades).toBe(second.fades)
  for (const elapsed of [0, 0.0625, 0.249, 0.25, 0.375, 0.499]) {
    const piece = elapsed < 0.25 ? first : second
    const local = elapsed - (piece === first ? 0 : 0.25)
    expect(fadeLevel(piece, sourcePosition(piece, local))).toBeCloseTo(
      fadeLevel(reversed, sourcePosition(reversed, elapsed)),
      8,
    )
  }
  expect(resizeAudioClip(reversed, 0.3).offset).toBeCloseTo(0.45)
  expect(setFade(faded, 'in', 0.5).fades?.low?.end).toBe(0.625)
  expect(setFade(faded, 'out', 0).fades?.high).toBeUndefined()
})

it('measures channel peaks within the trimmed source, including partial envelope blocks', () => {
  const a = new Float32Array(900),
    b = a.slice()
  a[2] = 1
  b[881] = -1
  a[512] = 0.4
  b[869] = -0.7
  const rate = 48000
  const source = {
    sampleRate: rate,
    length: a.length,
    numberOfChannels: 2,
    getChannelData: (i: number) => [a, b][i],
  } as AudioBuffer
  const wave = { data: peaks([a, b]), span: peakStride / rate, max: 1 }
  expect(
    peakOfRegion(source, wave, { ...clip, offset: 12 / rate, seconds: (877 - 12) / rate }),
  ).toBeCloseTo(0.7, 6)
  expect(
    peakOfRegion(source, wave, { ...clip, offset: 500 / rate, seconds: 20 / rate }),
  ).toBeCloseTo(0.4, 6)
})
