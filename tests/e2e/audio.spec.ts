import { test, expect } from '@playwright/test'

test('volume and pan ramps agree between export, seeking and loop passes', async ({ page }) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const graphPath = '/src/audio/graph.ts'
    const modelPath = '/src/project/model.ts'
    const enginePath = '/src/audio/engine.ts'
    const transportPath = '/src/audio/transport.ts'
    const { makeStrip, setStrip }: typeof import('../../src/audio/graph') = await import(graphPath)
    const { newProject, makeTrack }: typeof import('../../src/project/model') = await import(
      modelPath
    )
    const { renderMix, renderStem }: typeof import('../../src/audio/engine') = await import(
      enginePath
    )
    const { makeTransport }: typeof import('../../src/audio/transport') = await import(
      transportPath
    )
    const rate = 48000
    const context = new OfflineAudioContext(2, rate * 2, rate)
    const source = context.createBuffer(1, rate * 2, rate)
    source.getChannelData(0).fill(0.25)
    const buffers = new Map([['source', source]])
    const project = newProject()
    project.bpm = 120
    project.master = 1
    project.loop = { start: 1, end: 3, enabled: true }
    const track = makeTrack('audio', 'Tone', 0)
    track.gain = 0
    track.pan = 1
    track.automation = {
      gain: [
        { beat: 0, value: 0.25 },
        { beat: 4, value: 1.25 },
      ],
      pan: [
        { beat: 0, value: -1 },
        { beat: 4, value: 1 },
      ],
    }
    track.clips = [
      { kind: 'audio', id: 'tone', name: 'Tone', asset: 'source', start: 0, seconds: 2, offset: 0 },
    ]
    project.tracks = [track]
    const strip = makeStrip(context, context.destination, track, 0, buffers, true)
    setStrip(strip, track, project, 0, false)
    const transport = makeTransport(
      context,
      project,
      buffers,
      new Map([[track.id, strip]]),
      { cue: 1.5, startsAt: 0 },
      () => {},
    )
    for (const horizon of [0.12, 0.35, 0.75, 0.87, 1.24, 1.75, 2]) transport.scheduleUntil(horizon)
    const live = await context.startRendering()
    const mix = await renderMix(project, buffers, rate)
    track.mute = true
    const muted = await renderMix(project, buffers, rate)
    const stem = await renderStem(project, track.id, buffers, rate)
    const read = (audio: AudioBuffer, at: number) => [
      audio.getChannelData(0)[at],
      audio.getChannelData(1)[at],
    ]
    return {
      mix: [0, 24000, 48000, 72000].map((frame) => read(mix, frame)),
      loop: [0, 12000, 35999, 36000, 60000, 84000].map((frame) => read(live, frame)),
      muted: read(muted, 48000),
      stem: read(stem, 48000),
    }
  })
  function compare(samples: number[][], beats: number[]) {
    for (const [index, beat] of beats.entries()) {
      const level = 0.25 * (0.25 + beat / 4)
      const angle = (beat * Math.PI) / 8
      expect(samples[index][0]).toBeCloseTo(level * Math.cos(angle), 4)
      expect(samples[index][1]).toBeCloseTo(level * Math.sin(angle), 4)
    }
  }
  compare(result.mix, [0, 1, 2, 3])
  compare(result.loop, [1.5, 2, 3 - 1 / 24000, 1, 2, 1])
  expect(result.muted).toEqual([0, 0])
  compare([result.stem], [2])
})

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
    const createSource = OfflineAudioContext.prototype.createBufferSource
    const scheduled: AudioBufferSourceNode[] = []
    OfflineAudioContext.prototype.createBufferSource = function () {
      const source = createSource.call(this)
      scheduled.push(source)
      return source
    }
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
      endedHandlers: scheduled.filter((source) => source.onended !== null).length,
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
    endedHandlers: 0,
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
    const schedule = makeSchedule(ctx, p, new Map([['take', data]]), strips)()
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

test('the loop restarts on the boundary sample with no overhang or duplicate clicks', async ({
  page,
}) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const graphPath = '/src/audio/graph.ts'
    const transportPath = '/src/audio/transport.ts'
    const modelPath = '/src/project/model.ts'
    const enginePath = '/src/audio/engine.ts'
    const { makeStrip }: typeof import('../../src/audio/graph') = await import(graphPath)
    const { makeTransport }: typeof import('../../src/audio/transport') = await import(
      transportPath
    )
    const { newProject, makeTrack }: typeof import('../../src/project/model') = await import(
      modelPath
    )
    const { renderMix }: typeof import('../../src/audio/engine') = await import(enginePath)

    const rate = 48000
    const context = new OfflineAudioContext(2, 72000, rate)
    const data = context.createBuffer(1, 96000, rate)
    const input = data.getChannelData(0)
    input[30000] = 0.75
    input[42000] = 0.25
    input[53999] = 0.125
    input[54000] = 0.5

    const project = newProject()
    project.bpm = 120
    project.master = 1
    project.loop = { start: 1, end: 2, enabled: true }
    const audio = makeTrack('audio', 'Pulse', 0)
    audio.pan = -1
    audio.gain = 1
    audio.clips = [
      {
        kind: 'audio',
        id: 'region',
        asset: 'pulse',
        name: 'Pulse',
        start: 0,
        offset: 0.125,
        seconds: 1.5,
      },
    ]
    const synth = makeTrack('midi', 'Lead', 1)
    synth.pan = 1
    synth.clips = [
      {
        kind: 'midi',
        id: 'phrase',
        name: 'Lead',
        start: 1.75,
        length: 1,
        notes: [{ id: 'a', pitch: 69, beat: 0, length: 1, velocity: 1 }],
      },
    ]
    project.tracks = [audio, synth]
    const buffers = new Map([['pulse', data]])
    const strips = new Map(
      project.tracks.map((track) => {
        const strip = makeStrip(context, context.destination)
        strip.pan.pan.value = track.pan
        return [track.id, strip]
      }),
    )
    const transport = makeTransport(
      context,
      project,
      buffers,
      strips,
      { cue: 1.5, startsAt: 0.125 },
      () => {},
    )
    const clicks: number[][] = []
    // Queue irregular widths, including calls directly on wrap boundaries.
    for (const horizon of [0.2, 0.31, 0.375, 0.42, 0.74, 0.89, 1.28, 1.5]) {
      transport.scheduleUntil(horizon, (beat, when) => clicks.push([beat, when]))
    }
    const rendered = await context.startRendering()
    const arrangement = await renderMix(project, buffers, rate)
    const left = rendered.getChannelData(0),
      right = rendered.getChannelData(1)
    const recording = makeTransport(
      context,
      project,
      buffers,
      strips,
      { cue: 0, startsAt: 0, recording: true },
      () => {},
    )
    return {
      pulses: [6000, 17999, 18000, 30000, 41999, 42000, 54000, 65999, 66000].map(
        (index) => left[index],
      ),
      count: left.filter((sample) => Math.abs(sample) > 0.01).length,
      synthBeforeWrap: right.slice(12500, 17500).some((sample) => Math.abs(sample) > 0.01),
      synthAfterWrap: right.slice(18000, 22000).some((sample) => Math.abs(sample) > 0.000001),
      clicks,
      position: [0.1, 0.125, 0.375, 0.625, 0.875].map(transport.position),
      recordingPosition: recording.position(1.5),
      exportAtLoopEnd: arrangement.getChannelData(0)[48000],
      exportFrames: arrangement.length,
    }
  })
  expect(result).toEqual({
    pulses: [0.25, 0.125, 0.75, 0.25, 0.125, 0.75, 0.25, 0.125, 0.75],
    count: 9,
    synthBeforeWrap: true,
    synthAfterWrap: false,
    clicks: [
      [1, 0.375],
      [1, 0.875],
      [1, 1.375],
    ],
    position: [1.5, 1.5, 1, 1.5, 1],
    recordingPosition: 3,
    exportAtLoopEnd: 0.5,
    exportFrames: 72000,
  })
})
