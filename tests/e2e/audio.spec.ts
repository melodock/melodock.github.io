import { test, expect } from '@playwright/test'

test('real Web Audio render preserves sample timing, summed gain, stereo placement, mute and WAV bytes', async ({
  page,
}) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    // Vite serves the same TypeScript modules used in the production studio.
    const enginePath = '/src/audio/engine.ts',
      modelPath = '/src/project/model.ts',
      pcmPath = '/src/audio/pcm.ts'
    const { renderMix }: typeof import('../../src/audio/engine') = await import(enginePath)
    const { newProject, makeTrack }: typeof import('../../src/project/model') = await import(
      modelPath
    )
    const { wav }: typeof import('../../src/audio/pcm') = await import(pcmPath)
    const rate = 48000
    const data = new AudioBuffer({ numberOfChannels: 1, length: rate, sampleRate: rate })
    data.getChannelData(0)[2400] = 0.5
    const p = newProject()
    p.bpm = 120
    p.master = 0.5
    const t = makeTrack('audio', 'Impulse', 0)
    t.gain = 0.5
    t.pan = -1
    t.clips = [
      {
        kind: 'audio',
        name: 'a',
        id: '1',
        asset: 'source',
        start: 0.5,
        offset: 0.05,
        seconds: 0.25,
      },
    ]
    const other = structuredClone(t)
    other.id = 'second'
    other.gain = 0.25
    p.tracks = [t, other]
    const buffers = new Map([['source', data]])
    const out = await renderMix(p, buffers, rate)
    const l = out.getChannelData(0),
      r = out.getChannelData(1)
    const encoded = new DataView(wav([l, r], rate))
    t.solo = true
    const solo = await renderMix(p, buffers, rate)
    t.mute = true
    const muted = await renderMix(p, buffers, rate)
    return {
      frames: out.length,
      first: l.findIndex((v) => v !== 0),
      sample: l[12000],
      right: r[12000],
      next: l[12001],
      solo: solo.getChannelData(0)[12000],
      muted: muted.getChannelData(0)[12000],
      pcm: encoded.getInt16(44 + 12000 * 4, true),
    }
  })
  expect(result).toEqual({
    frames: 24000,
    first: 12000,
    sample: 0.1875,
    right: 0,
    next: 0,
    solo: 0.125,
    muted: 0,
    pcm: 6144,
  })
})

test('seeking into trimmed audio plays the right source frame and schedules synth at its beat', async ({
  page,
}) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const graphPath = '/src/audio/graph.ts',
      modelPath = '/src/project/model.ts'
    const { makeSchedule, makeStrip }: typeof import('../../src/audio/graph') = await import(
      graphPath
    )
    const { newProject, makeTrack }: typeof import('../../src/project/model') = await import(
      modelPath
    )
    const ctx = new OfflineAudioContext(2, 24000, 48000)
    const data = ctx.createBuffer(1, 48000, 48000)
    data.getChannelData(0)[18000] = 0.5
    const p = newProject()
    p.bpm = 120
    const t = makeTrack('audio', 'trim', 0)
    t.clips = [
      {
        kind: 'audio',
        name: 'take',
        id: 'a',
        asset: 'take',
        offset: 0.125,
        seconds: 0.5,
        start: 0,
      },
    ]
    const m = makeTrack('midi', 'lead', 1)
    m.clips = [
      {
        kind: 'midi',
        name: 'notes',
        id: 'm',
        start: 1,
        length: 1,
        notes: [{ id: 'n', beat: 0, length: 0.25, pitch: 69, velocity: 0.7 }],
      },
    ]
    p.tracks = [t, m]
    const strips = new Map(p.tracks.map((tr) => [tr.id, makeStrip(ctx, ctx.destination)]))
    strips.get(t.id)!.pan.pan.value = -1
    strips.get(m.id)!.pan.pan.value = 1
    const schedule = makeSchedule(ctx, p, new Map([['take', data]]), strips)
    schedule(0.25, 0.5, -0.25, () => {})
    schedule(0.5, 0.75, -0.25, () => {})
    const out = await ctx.startRendering()
    const left = out.getChannelData(0),
      right = out.getChannelData(1)
    return {
      pulse: left[0],
      first: right.findIndex((v) => Math.abs(v) > 1e-6),
      last: right.findLastIndex((v) => Math.abs(v) > 1e-6),
      peak: right.reduce((v, s) => Math.max(v, Math.abs(s)), 0),
    }
  })
  expect(result.pulse).toBeCloseTo(0.5, 5)
  expect(result.first).toBeGreaterThanOrEqual(12000)
  expect(result.first).toBeLessThan(12010)
  expect(result.last).toBeLessThan(18000)
  expect(result.last).toBeGreaterThan(17960)
  expect(result.peak).toBeGreaterThan(0.08)
})
