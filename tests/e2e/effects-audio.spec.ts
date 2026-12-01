import { expect, test } from '@playwright/test'

test('external sidechain ducks a mono track from a muted stereo trigger in mix, stem and launcher', async ({
  page,
}) => {
  await page.goto('/')
  const levels = await page.evaluate(async () => {
    const effectsPath = '/src/project/effects.ts'
    const processorsPath = '/src/audio/effects.ts'
    const enginePath = '/src/audio/engine.ts'
    const launcherPath = '/src/audio/launcher.ts'
    const modelPath = '/src/project/model.ts'
    const { makeEffect, compressorLatency }: typeof import('../../src/project/effects') =
      await import(effectsPath)
    const { prepareEffectProcessors }: typeof import('../../src/audio/effects') = await import(
      processorsPath
    )
    const { renderMix, renderStem }: typeof import('../../src/audio/engine') = await import(
      enginePath
    )
    const { createLoopLauncher }: typeof import('../../src/audio/launcher') = await import(
      launcherPath
    )
    const { newProject, makeTrack }: typeof import('../../src/project/model') = await import(
      modelPath
    )
    const rate = 48000
    const project = newProject()
    project.bpm = 120
    project.master = 1
    const program = makeTrack('audio', 'Bass', 0)
    program.gain = 1
    program.pan = -1
    const key = makeTrack('audio', 'Trigger', 1)
    key.mute = true
    key.gain = 0
    key.pan = 1
    const silent = makeTrack('audio', 'Silent trigger', 2)
    const clip = {
      kind: 'audio' as const,
      id: 'source',
      name: 'Source',
      asset: 'bass',
      start: 0,
      offset: 0,
      seconds: 2,
    }
    program.clips = [clip]
    key.clips = [{ ...clip, id: 'key', asset: 'key' }]
    const bass = new AudioBuffer({ length: rate * 2, numberOfChannels: 1, sampleRate: rate })
    bass.getChannelData(0).fill(0.3)
    const trigger = new AudioBuffer({ length: rate * 2, numberOfChannels: 2, sampleRate: rate })
    // Mono summing would cancel this detector completely.
    trigger.getChannelData(0).fill(0.8, rate / 4, rate * 0.75)
    trigger.getChannelData(1).fill(-0.8, rate / 4, rate * 0.75)
    const buffers = new Map([
      ['bass', bass],
      ['key', trigger],
    ])
    project.tracks = [program, key, silent]
    const compressor = makeEffect('compressor')
    compressor.params = { threshold: -24, ratio: 12, attack: 1, release: 50, makeup: 0 }
    compressor.sidechainTrackId = key.id
    program.effects = [compressor]

    function measure(buffer: AudioBuffer, lead = 0) {
      const samples = buffer.getChannelData(0)
      return {
        program: [0.1, 0.45, 1.3].map((time) => samples[Math.round((time + lead) * rate)]),
        onset: samples[Math.round((0.252 + lead) * rate)],
        detectorLeaked: buffer.getChannelData(1).some((sample) => Math.abs(sample) > 0.0001),
      }
    }

    const mix = measure(await renderMix(project, buffers, rate))
    key.mute = false
    key.gain = 1
    const stem = measure(await renderStem(project, program.id, buffers, rate))
    key.mute = true
    key.gain = 0
    const offline = new OfflineAudioContext(2, rate * 2, rate)
    await prepareEffectProcessors(offline)
    const launcher = createLoopLauncher(offline, offline.destination, project, buffers, () => 0)
    launcher.launchScene([
      { trackId: program.id, clipId: clip.id },
      { trackId: key.id, clipId: 'key' },
    ])
    launcher.scheduleUntil(2)
    const loop = measure(await offline.startRendering(), 0.045 + compressorLatency(rate))

    const first = makeEffect('compressor')
    first.params.ratio = 1
    program.effects = [first, compressor]
    const nested = measure(await renderMix(project, buffers, rate))
    program.effects = [compressor]
    compressor.sidechainTrackId = silent.id
    const noTrigger = measure(await renderMix(project, buffers, rate))
    delete compressor.sidechainTrackId
    const self = measure(await renderMix(project, buffers, rate))
    return { mix, stem, loop, nested, noTrigger, self }
  })
  for (const result of [levels.mix, levels.stem, levels.loop, levels.nested]) {
    expect(result.program[0]).toBeCloseTo(0.3, 4)
    expect(result.program[1]).toBeLessThan(0.045)
    expect(result.program[1]).toBeGreaterThan(0.015)
    expect(result.program[2]).toBeCloseTo(0.3, 3)
    expect(result.detectorLeaked).toBe(false)
  }
  for (let i = 0; i < levels.mix.program.length; i++) {
    expect(levels.stem.program[i]).toBeCloseTo(levels.mix.program[i], 5)
    expect(levels.nested.program[i]).toBeCloseTo(levels.mix.program[i], 5)
    expect(levels.noTrigger.program[i]).toBeCloseTo(0.3, 5)
    expect(levels.self.program[i]).toBeLessThan(0.09)
  }
  expect(levels.nested.onset).toBeCloseTo(levels.mix.onset, 4)
  expect(levels.stem.onset).toBeCloseTo(levels.mix.onset, 4)
})

test('renders the factory radio chain and slapback preset with their intended filtering and timing', async ({
  page,
}) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const chainsPath = '/src/project/factory-effect-chains.ts'
    const presetsPath = '/src/project/factory-stage-presets.ts'
    const enginePath = '/src/audio/engine.ts'
    const modelPath = '/src/project/model.ts'
    const { factoryEffectPresets }: typeof import('../../src/project/factory-effect-chains') =
      await import(chainsPath)
    const { factoryStagePresets }: typeof import('../../src/project/factory-stage-presets') =
      await import(presetsPath)
    const { renderMix }: typeof import('../../src/audio/engine') = await import(enginePath)
    const { newProject, makeTrack }: typeof import('../../src/project/model') = await import(
      modelPath
    )
    const radio = factoryEffectPresets.find(({ name }) => name === 'Pocket radio')!
    const slapback = factoryStagePresets.delay.find(({ name }) => name === 'Slapback')!
    const sampleRate = 48000
    const project = newProject()
    const track = makeTrack('audio', 'Preset render', 0)
    project.tracks = [track]
    project.master = 1
    track.gain = 1
    track.pan = -1
    const clip = {
      kind: 'audio' as const,
      name: 'Fixture',
      asset: 'tones',
      id: 'clip',
      start: 0,
      offset: 0,
      seconds: 0.5,
    }
    track.clips = [clip]
    const frequencies = [100, 1500]
    const tones = new AudioBuffer({ length: sampleRate / 2, numberOfChannels: 1, sampleRate })
    const tone = tones.getChannelData(0)
    const angle = (frequency: number, frame: number) =>
      (2 * Math.PI * frequency * frame) / sampleRate
    for (let i = 0; i < tone.length; i++) {
      tone[i] = 0.04 * (Math.sin(angle(frequencies[0], i)) + Math.sin(angle(frequencies[1], i)))
    }
    const buffers = new Map([['tones', tones]])
    track.effects = radio.stages.map((stage) => stage.create())
    const radioSamples = (await renderMix(project, buffers, sampleRate)).getChannelData(0)
    const levels = frequencies.map((frequency) => {
      let sine = 0
      let cosine = 0
      for (let i = 12000; i < 21600; i++) {
        sine += radioSamples[i] * Math.sin(angle(frequency, i))
        cosine += radioSamples[i] * Math.cos(angle(frequency, i))
      }
      return (2 * Math.hypot(sine, cosine)) / (9600 * 0.04)
    })
    const impulse = new AudioBuffer({ length: sampleRate / 4, numberOfChannels: 1, sampleRate })
    const firstFrame = 480
    impulse.getChannelData(0)[firstFrame] = 0.8
    buffers.set('impulse', impulse)
    track.clips = [{ ...clip, asset: 'impulse', seconds: 0.25 }]
    track.effects = [slapback.stage.create()]
    const echo = (await renderMix(project, buffers, sampleRate)).getChannelData(0)
    return {
      levels,
      hits: Array.from(echo.entries()).filter(([, sample]) => Math.abs(sample) > 0.01),
    }
  })
  expect(result.levels[0]).toBeLessThan(0.06)
  expect(result.levels[1]).toBeGreaterThan(0.5)
  expect(result.hits).toHaveLength(2)
  expect(result.hits[0][0]).toBe(480)
  expect(result.hits[0][1]).toBeCloseTo(0.64, 3)
  expect(result.hits[1][0]).toBe(5520)
  expect(result.hits[1][1]).toBeCloseTo(0.16, 3)
})

test('parametric EQ response and offline audio agree on bell gain, bypass and Butterworth slope', async ({
  page,
}) => {
  await page.goto('/')
  const values = await page.evaluate(async () => {
    const effectsPath = '/src/project/effects.ts'
    const bandsPath = '/src/project/parametric-eq.ts'
    const processorPath = '/src/audio/parametric-eq.ts'
    const enginePath = '/src/audio/engine.ts'
    const modelPath = '/src/project/model.ts'
    const { makeEffect }: typeof import('../../src/project/effects') = await import(effectsPath)
    const { makeEqBand }: typeof import('../../src/project/parametric-eq') = await import(bandsPath)
    const { eqResponse }: typeof import('../../src/audio/parametric-eq') = await import(
      processorPath
    )
    const { renderMix }: typeof import('../../src/audio/engine') = await import(enginePath)
    const { newProject, makeTrack }: typeof import('../../src/project/model') = await import(
      modelPath
    )
    const rate = 48000
    const frequencies = [500, 1000, 8000]
    const project = newProject()
    project.master = 1
    const track = makeTrack('audio', 'EQ signal', 0)
    track.pan = -1
    track.gain = 1
    track.clips = [
      {
        kind: 'audio',
        name: 'Tones',
        asset: 'tones',
        id: 'clip',
        start: 0,
        offset: 0,
        seconds: 0.5,
      },
    ]
    project.tracks = [track]
    const source = new AudioBuffer({ length: rate / 2, numberOfChannels: 1, sampleRate: rate })
    const samples = source.getChannelData(0)
    for (let i = 0; i < samples.length; i++)
      samples[i] =
        0.1 *
        frequencies.reduce(
          (sum, frequency) => sum + Math.sin((2 * Math.PI * frequency * i) / rate),
          0,
        )
    const buffers = new Map([['tones', source]])
    const effect = makeEffect('parametric')
    const estimate = eqResponse(new OfflineAudioContext(1, 1, rate))
    const band = makeEqBand(1000, -12)
    band.q = 3
    effect.bands = [band]
    effect.params.output = -3
    track.effects = [effect]
    async function measure() {
      const plotted = estimate(Float32Array.from(frequencies), effect.bands, effect.params.output)
      const rendered = (await renderMix(project, buffers, rate)).getChannelData(0)
      const start = rate / 4
      const end = start + rate / 5
      const measured = frequencies.map((hz) => {
        let sine = 0
        let cosine = 0
        for (let frame = start; frame < end; frame++) {
          const time = (2 * Math.PI * hz * frame) / rate
          sine += rendered[frame] * Math.sin(time)
          cosine += rendered[frame] * Math.cos(time)
        }
        return 20 * Math.log10((2 * Math.hypot(sine, cosine)) / ((end - start) * 0.1))
      })
      return { plotted: Array.from(plotted), measured }
    }
    const bell = await measure()
    band.enabled = false
    const bypass = await measure()
    effect.params.output = 0
    effect.bands = [{ ...makeEqBand(1000, 0, 'highpass'), slope: 24 }]
    const cut = await measure()
    effect.bands[0].slope = 48
    const steep = await measure()
    return { bell, bypass, cut, steep }
  })
  expect(values.bell.measured[1]).toBeCloseTo(-15, 1)
  expect(values.bypass.measured[1]).toBeCloseTo(-3, 1)
  expect(values.cut.measured[0]).toBeLessThan(-24)
  expect(values.cut.measured[1]).toBeCloseTo(-3, 1)
  expect(values.steep.measured[0]).toBeLessThan(-48)
  expect(values.steep.measured[1]).toBeCloseTo(-3, 1)
  expect(Math.abs(values.cut.measured[2])).toBeLessThan(0.05)
  for (const value of Object.values(values))
    for (let i = 0; i < value.plotted.length; i++)
      expect(value.measured[i]).toBeCloseTo(value.plotted[i], 1)
})

test('track effects process real signals, preserve latency alignment and export isolated stems', async ({
  page,
}) => {
  await page.goto('/')
  const values = await page.evaluate(async () => {
    const enginePath = '/src/audio/engine.ts'
    const modelPath = '/src/project/model.ts'
    const effectsPath = '/src/project/effects.ts'
    const { renderMix, renderStem }: typeof import('../../src/audio/engine') = await import(
      enginePath
    )
    const { newProject, makeTrack }: typeof import('../../src/project/model') = await import(
      modelPath
    )
    const rate = 48000
    const { makeEffect }: typeof import('../../src/project/effects') = await import(effectsPath)
    const pcm = new AudioBuffer({ numberOfChannels: 1, length: rate, sampleRate: rate })
    pcm.getChannelData(0)[6000] = 0.8
    const tone = new AudioBuffer({ numberOfChannels: 1, length: rate, sampleRate: rate })
    for (let i = 0; i < tone.length; i++)
      tone.getChannelData(0)[i] = 0.65 * Math.sin((2 * Math.PI * 1000 * i) / rate)
    const buffers = new Map([
      ['pulse', pcm],
      ['tone', tone],
    ])
    const project = newProject()
    project.master = 1
    project.bpm = 120
    const track = makeTrack('audio', 'Test', 0)
    track.pan = -1
    track.gain = 1
    const clip = {
      kind: 'audio' as const,
      id: 'clip',
      asset: 'pulse',
      name: 'Clip',
      start: 0,
      offset: 0,
      seconds: 0.2,
    }
    track.clips = [clip]
    project.tracks = [track]

    const delay = makeEffect('delay')
    if (delay.kind !== 'delay') throw new Error('Expected echo')
    delay.params = { time: 100, feedback: 50, mix: 100 }
    track.effects = [delay]
    const delayed = await renderMix(project, buffers, rate)
    delay.enabled = false
    const bypassed = await renderMix(project, buffers, rate)

    const stereo = new AudioBuffer({ numberOfChannels: 2, length: rate, sampleRate: rate })
    stereo.getChannelData(1)[6000] = 0.8
    buffers.set('stereo', stereo)
    track.clips = [{ ...clip, asset: 'stereo' }]
    track.pan = 0
    delay.enabled = true
    const stereoEcho = await renderMix(project, buffers, rate)
    track.clips = [clip]
    track.pan = -1

    const reverb = makeEffect('reverb')
    if (reverb.kind !== 'reverb') throw new Error('Expected reverb')
    reverb.params = { decay: 0.5, mix: 100 }
    track.effects = [reverb]
    const room = await renderMix(project, buffers, rate)

    const dynamics = makeEffect('compressor')
    if (dynamics.kind !== 'compressor') throw new Error('Expected compressor')
    dynamics.params.ratio = 1
    track.effects = [dynamics]
    const other = { ...structuredClone(track), id: 'dry', effects: [], name: 'Dry', pan: 1 }
    project.tracks = [track, other]
    const aligned = await renderMix(project, buffers, rate)
    const stem = await renderStem(project, track.id, buffers, rate)
    const start = (buffer: AudioBuffer, channel: number) =>
      buffer.getChannelData(channel).findIndex((v) => Math.abs(v) > 0.05)

    project.tracks = [track]
    track.clips = [{ ...clip, asset: 'tone', seconds: 0.8 }]
    const eq = makeEffect('eq')
    if (eq.kind !== 'eq') throw new Error('Expected equalizer')
    eq.params.middle = -12
    track.effects = [eq]
    const cut = await renderMix(project, buffers, rate)
    const rms = (buffer: AudioBuffer) =>
      Math.sqrt(
        buffer
          .getChannelData(0)
          .slice(24000, 30000)
          .reduce((sum, value) => sum + value * value, 0) / 6000,
      )
    dynamics.params.threshold = -26
    dynamics.params.ratio = 8
    track.effects = [dynamics]
    const compressed = await renderMix(project, buffers, rate)
    const saturation = makeEffect('drive')
    if (saturation.kind !== 'drive') throw new Error('Expected saturation')
    saturation.params = { drive: 12, output: 0 }
    track.effects = [saturation]
    const driven = await renderMix(project, buffers, rate)
    return {
      stereoTail: [stereoEcho.getChannelData(0)[10800], stereoEcho.getChannelData(1)[10800]],
      echoDry: delayed.getChannelData(0)[6000],
      echoFirst: delayed.getChannelData(0)[10800],
      echoSecond: delayed.getChannelData(0)[15600],
      tailFrames: delayed.length,
      bypass: bypassed.getChannelData(0)[6000],
      bypassFrames: bypassed.length,
      roomFrames: room.length,
      roomTail: room
        .getChannelData(0)
        .slice(9600)
        .some((x) => Math.abs(x) > 0.0001),
      aligned: [start(aligned, 0), start(aligned, 1)],
      stem: [start(stem, 0), start(stem, 1)],
      cut: rms(cut),
      compressed: rms(compressed),
      driven: rms(driven),
    }
  })
  expect(values.stereoTail[0]).toBeCloseTo(0, 5)
  expect(values.stereoTail[1]).toBeCloseTo(0.8, 5)
  expect(values.echoDry).toBeCloseTo(0, 4)
  expect(values.echoFirst).toBeCloseTo(0.8, 4)
  expect(values.echoSecond).toBeCloseTo(0.4, 4)
  expect(values.tailFrames).toBeGreaterThan(values.bypassFrames)
  expect(values.bypass).toBeCloseTo(0.8, 5)
  expect(values.bypassFrames).toBe(9600)
  expect(values.roomFrames).toBe(33600)
  expect(values.roomTail).toBe(true)
  const frames = [...values.aligned, values.stem[0]]
  for (const frame of frames)
    expect(Math.abs(frame - 6000), `Mix left, mix right, stem left: ${frames}`).toBeLessThanOrEqual(
      1,
    )
  expect(values.stem[1]).toBe(-1)
  expect(values.cut).toBeCloseTo(0.115, 2)
  expect(values.compressed).toBeLessThan(0.25)
  expect(values.driven).toBeGreaterThan(0.65)
})

test('renders every new processor with measurable response, gain and stereo behavior', async ({
  page,
}) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const projectPath = '/src/project/effects.ts'
    const stagePath = '/src/audio/effects.ts'
    const { makeEffect }: typeof import('../../src/project/effects') = await import(projectPath)
    const { makeEffectStage, prepareEffectProcessors }: typeof import('../../src/audio/effects') =
      await import(stagePath)
    const rate = 48000
    const frames = rate / 2
    type FX = ReturnType<typeof makeEffect>
    const render = async (
      effect: FX,
      source: (t: number, channel: number) => number,
      channels = 1,
      worklet = false,
    ) => {
      const context = new OfflineAudioContext(
        channels === 1 && ['chorus', 'flanger'].includes(effect.kind) ? 2 : channels,
        frames,
        rate,
      )
      if (worklet) await prepareEffectProcessors(context)
      const clip = context.createBuffer(channels, frames, rate)
      for (let channel = 0; channel < channels; channel++) {
        const pcm = clip.getChannelData(channel)
        for (let i = 0; i < frames; i++) pcm[i] = source(i / rate, channel)
      }
      const input = context.createBufferSource()
      input.buffer = clip
      const stage = makeEffectStage(context, effect, channels)
      stage.apply(effect, (param, value) => {
        param.value = value
      })
      input.connect(stage.input)
      stage.output.connect(context.destination)
      input.start()
      return context.startRendering()
    }
    const tone = (hz: number, t: number) => 0.2 * Math.sin(t * hz * 2 * Math.PI)
    function rms(data: AudioBuffer, start: number, end: number) {
      const frames = data
        .getChannelData(0)
        .subarray(Math.round(start * rate), Math.round(end * rate))
      return Math.sqrt(frames.reduce((total, sample) => total + sample * sample, 0) / frames.length)
    }
    const pcm = (audio: AudioBuffer, t: number, channel = 0) =>
      audio.getChannelData(channel)[Math.round(t * rate)]
    const filter = makeEffect('filter')
    filter.params.highpass = 550
    filter.params.lowpass = 3200
    const low = rms(await render(filter, (t) => tone(65, t)), 0.2, 0.45)
    const mid = rms(await render(filter, (t) => tone(1000, t)), 0.2, 0.45)
    const high = rms(await render(filter, (t) => tone(16000, t)), 0.2, 0.45)
    const graphic = makeEffect('graphic')
    graphic.params.middle = 6
    const eqMid = rms(await render(graphic, (t) => tone(1000, t)), 0.2, 0.45)

    const gate = makeEffect('gate')
    Object.assign(gate.params, { threshold: -22, range: 40, hold: 40, release: 60 })
    const noisy = (t: number, channel: number) =>
      channel === 1 ? 0.023 : t > 0.14 && t < 0.28 ? 0.35 : 0.018
    const gated = await render(gate, noisy, 2, true)
    const noGate = await render(gate, noisy, 2)
    const limiter = makeEffect('limiter')
    Object.assign(limiter.params, { ceiling: -6, release: 35 })
    const hot = (t: number, ch: number) => (t < 0.15 ? 0.8 : 0.1) * (ch === 0 ? 1 : 0.25)
    const limited = await render(limiter, hot, 2, true)
    const bounded = await render(limiter, hot, 2)
    const stereo = makeEffect('width')
    stereo.params.width = 0
    const mono = await render(stereo, (_, channel) => (channel === 0 ? 0.6 : 0.2), 2)
    stereo.params.width = 170
    const wide = await render(stereo, (_, channel) => (channel === 0 ? 0.6 : 0.2), 2)
    const monoPreserved = await render(stereo, () => 0.3)
    const tremolo = makeEffect('tremolo')
    Object.assign(tremolo.params, { depth: 100, rate: 4 })
    const trem = await render(tremolo, () => 0.3)
    const phase = makeEffect('phaser')
    const phased = await render(phase, (t) => tone(675, t))
    const difference =
      phased
        .getChannelData(0)
        .subarray(4800)
        .reduce((sum, sample, i) => sum + Math.abs(sample - tone(675, (i + 4800) / rate)), 0) /
      (frames - 4800)
    const chorus = makeEffect('chorus')
    Object.assign(chorus.params, { depth: 0, mix: 100 })
    const impulse = (time: number) => (time === 0 ? 1 : 0)
    const delayed = await render(chorus, impulse)
    chorus.params.depth = 4
    const doubled = await render(chorus, (t) => tone(630, t))
    const separated = doubled
      .getChannelData(0)
      .reduce((sum, sample, i) => sum + Math.abs(sample - doubled.getChannelData(1)[i]), 0)
    const flange = makeEffect('flanger')
    Object.assign(flange.params, { depth: 0, mix: 100 })
    const comb = await render(flange, impulse)
    const distortion = makeEffect('distortion')
    Object.assign(distortion.params, { drive: 20, output: -6, mix: 100 })
    const clipped = await render(distortion, () => 0.45)
    return {
      low,
      mid,
      high,
      eqMid,
      gateQuiet: pcm(gated, 0.1),
      gateOpen: pcm(gated, 0.22),
      gateStereo: pcm(gated, 0.22, 1),
      gateHold: pcm(gated, 0.3),
      gateClosed: pcm(gated, 0.48),
      fallbackGate: pcm(noGate, 0.1),
      limiterPeak: pcm(limited, 0.02),
      limiterSide: pcm(limited, 0.02, 1),
      limiterRecovery: pcm(limited, 0.45),
      fallbackPeak: pcm(bounded, 0.02),
      mono: [pcm(mono, 0.15), pcm(mono, 0.15, 1)],
      wide: [pcm(wide, 0.15), pcm(wide, 0.15, 1)],
      monoPreserved: pcm(monoPreserved, 0.15),
      tremTop: pcm(trem, 0.0625),
      tremBottom: pcm(trem, 0.1875),
      difference,
      chorusDelay: delayed.getChannelData(0).findIndex((sample) => Math.abs(sample) > 0.09),
      flangeDelay: comb.getChannelData(0).findIndex((sample) => Math.abs(sample) > 0.09),
      stereoChorus: separated / frames,
      clipped: pcm(clipped, 0.15),
    }
  })
  expect(result.mid).toBeGreaterThan(0.1)
  expect(result.low).toBeLessThan(result.mid * 0.06)
  expect(result.high).toBeLessThan(result.mid * 0.06)
  expect(result.eqMid).toBeCloseTo((0.2 * 10 ** (6 / 20)) / Math.sqrt(2), 2)
  expect(result.gateQuiet).toBeLessThan(0.001)
  expect(result.gateOpen).toBeCloseTo(0.35, 2)
  expect(result.gateStereo).toBeCloseTo(0.023, 3)
  expect(result.gateHold).toBeCloseTo(0.018, 3)
  expect(result.gateClosed).toBeLessThan(0.001)
  expect(result.fallbackGate).toBeCloseTo(0.018, 4)
  expect(result.limiterPeak).toBeCloseTo(10 ** (-6 / 20), 4)
  expect(result.limiterSide / result.limiterPeak).toBeCloseTo(0.25, 4)
  expect(result.limiterRecovery).toBeCloseTo(0.1, 3)
  expect(result.fallbackPeak).toBeCloseTo(result.limiterPeak, 4)
  expect(result.mono[0]).toBeCloseTo(0.4, 4)
  expect(result.mono[1]).toBeCloseTo(0.4, 4)
  expect(result.wide[0]).toBeCloseTo(0.74, 4)
  expect(result.wide[1]).toBeCloseTo(0.06, 4)
  expect(result.monoPreserved).toBeCloseTo(0.3, 4)
  expect(result.tremTop).toBeCloseTo(0.3, 2)
  expect(result.tremBottom).toBeLessThan(0.015)
  expect(result.difference).toBeGreaterThan(0.01)
  expect(result.chorusDelay).toBe(720)
  expect(result.flangeDelay).toBeGreaterThanOrEqual(153)
  expect(result.flangeDelay).toBeLessThanOrEqual(155)
  expect(result.stereoChorus).toBeGreaterThan(0.007)
  expect(result.clipped).toBeCloseTo(10 ** (-6 / 20), 3)
})

test('Half Speed preserves stereo and renders the selected pitch and frequency focus', async ({
  page,
}) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const enginePath = '/src/audio/engine.ts'
    const modelPath = '/src/project/model.ts'
    const effectsPath = '/src/project/effects.ts'
    const { renderMix }: typeof import('../../src/audio/engine') = await import(enginePath)
    const { newProject, makeTrack }: typeof import('../../src/project/model') = await import(
      modelPath
    )
    const { makeEffect }: typeof import('../../src/project/effects') = await import(effectsPath)
    const rate = 48000
    const buffer = new AudioBuffer({ length: rate, numberOfChannels: 2, sampleRate: rate })
    const left = buffer.getChannelData(0)
    const right = buffer.getChannelData(1)
    function tone(hz: number, i: number) {
      return Math.sin((2 * Math.PI * hz * i) / rate)
    }
    for (let i = 0; i < buffer.length; i++) {
      left[i] = 0.25 * tone(80, i)
      right[i] = 0.25 * tone(2400, i)
    }
    const project = newProject()
    project.master = 1
    project.bpm = 120
    const track = makeTrack('audio', 'Two tones', 0)
    track.gain = 1
    track.clips = [
      {
        kind: 'audio',
        id: 'source',
        name: 'Tones',
        start: 0,
        seconds: 1,
        offset: 0,
        asset: 'tones',
      },
    ]
    project.tracks = [track]
    const half = makeEffect('half-speed')
    half.params.window = 3
    half.params.smooth = 0
    track.effects = [half]
    const buffers = new Map([['tones', buffer]])

    function amplitude(data: AudioBuffer, channel: number, hz: number) {
      const samples = data.getChannelData(channel)
      let sin = 0
      let cos = 0
      for (let i = rate / 4; i < rate / 2; i++) {
        sin += samples[i] * tone(hz, i)
        cos += samples[i] * Math.cos((2 * Math.PI * hz * i) / rate)
      }
      return Math.hypot(sin, cos) / (rate / 8)
    }
    const matches = (data: AudioBuffer, low: number, high: number) => [
      amplitude(data, 0, low),
      amplitude(data, 1, high),
      amplitude(data, 1, low),
      amplitude(data, 0, high),
    ]
    const slowed = matches(await renderMix(project, buffers, rate), 40, 1200)
    half.params.rate = 2
    const quarter = matches(await renderMix(project, buffers, rate), 20, 600)
    half.params.rate = 1
    half.params.band = 2
    const focus = matches(await renderMix(project, buffers, rate), 80, 1200)
    half.params.mix = 0
    const dry = await renderMix(project, buffers, rate)
    half.enabled = false
    const bypass = await renderMix(project, buffers, rate)
    const unchanged =
      dry.length === bypass.length &&
      dry.getChannelData(1).every((sample, i) => sample === bypass.getChannelData(1)[i])
    return { slowed, quarter, focus, unchanged }
  })
  for (const measures of [result.slowed, result.quarter, result.focus]) {
    expect(measures[0]).toBeGreaterThan(0.22)
    expect(measures[1]).toBeGreaterThan(0.22)
    expect(measures[2]).toBeLessThan(1e-5)
    expect(measures[3]).toBeLessThan(1e-5)
  }
  expect(result.unchanged).toBe(true)
})

test('Beat Remap repeats, reverses, stutters, slows and gates sample-aligned slices', async ({
  page,
}) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const enginePath = '/src/audio/engine.ts'
    const modelPath = '/src/project/model.ts'
    const effectsPath = '/src/project/effects.ts'
    const pcmPath = '/src/audio/pcm.ts'
    const { wav }: typeof import('../../src/audio/pcm') = await import(pcmPath)
    const { renderMix, renderStem }: typeof import('../../src/audio/engine') = await import(
      enginePath
    )
    const { newProject, makeTrack }: typeof import('../../src/project/model') = await import(
      modelPath
    )
    const { makeEffect }: typeof import('../../src/project/effects') = await import(effectsPath)
    const rate = 48000
    const step = 6000
    const pickup = 600
    const buffer = new AudioBuffer({ length: step * 16, numberOfChannels: 2, sampleRate: rate })
    buffer.getChannelData(0)[pickup] = 0.8
    buffer.getChannelData(1)[pickup] = -0.4
    buffer.getChannelData(0)[step * 5 + pickup] = 0.8
    const track = makeTrack('audio', 'Remap pulses', 0)
    track.gain = 1
    track.clips = [
      {
        kind: 'audio',
        id: 'source',
        name: 'Pulses',
        asset: 'pulses',
        start: 0,
        seconds: buffer.duration,
        offset: 0,
      },
    ]
    const project = newProject()
    project.master = 1
    project.bpm = 120
    project.tracks = [track]
    const compressor = makeEffect('compressor')
    compressor.params.ratio = 1
    const remap = makeEffect('beat-remap')
    remap.params.smooth = 0
    remap.steps[1] = { mode: 'repeat', lookback: 1, gain: 50 }
    remap.steps[2] = { mode: 'reverse', lookback: 2, gain: 100 }
    remap.steps[3] = { mode: 'stutter', lookback: 3, gain: 100 }
    remap.steps[4] = { mode: 'slow', lookback: 4, gain: 100 }
    remap.steps[5].gain = 0
    track.effects = [compressor, remap]
    const buffers = new Map([['pulses', buffer]])
    const output = await renderMix(project, buffers, rate)
    const stem = await renderStem(project, track.id, buffers, rate)
    const frames = [
      pickup,
      step + pickup,
      3 * step - 1 - pickup,
      3 * step + pickup,
      3 * step + step / 4 + pickup,
      4 * step + 2 * pickup,
      5 * step + pickup,
    ]
    const at = (audio: AudioBuffer, channel: number) => {
      const data = audio.getChannelData(channel)
      return frames.map((frame) => data[frame])
    }
    const encoded = new DataView(wav([output.getChannelData(0), output.getChannelData(1)], rate))
    return {
      left: at(output, 0),
      right: at(output, 1),
      stem: at(stem, 0),
      wav: frames.map((frame) => encoded.getInt16(44 + frame * 4, true) / 32767),
    }
  })
  const prediction = [0.8, 0.4, 0.8, 0.8, 0.8, 0.8, 0]
  for (const [i, expected] of prediction.entries()) {
    expect(result.left[i]).toBeCloseTo(expected, 5)
    expect(result.right[i]).toBeCloseTo(-expected / 2, 5)
    expect(result.stem[i]).toBeCloseTo(expected, 5)
    expect(result.wav[i]).toBeCloseTo(expected, 4)
  }
})

test('rhythm grid follows non-bar playback cues, loop wraps and Launcher starts', async ({
  page,
}) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const effectsPath = '/src/project/effects.ts'
    const workletPath = '/src/audio/effects.ts'
    const modelPath = '/src/project/model.ts'
    const graphPath = '/src/audio/graph.ts'
    const transportPath = '/src/audio/transport.ts'
    const launcherPath = '/src/audio/launcher.ts'
    const { makeEffect }: typeof import('../../src/project/effects') = await import(effectsPath)
    const { prepareEffectProcessors }: typeof import('../../src/audio/effects') = await import(
      workletPath
    )
    const { newProject, makeTrack }: typeof import('../../src/project/model') = await import(
      modelPath
    )
    const { makeStrip, setStrip }: typeof import('../../src/audio/graph') = await import(graphPath)
    const { makeTransport }: typeof import('../../src/audio/transport') = await import(
      transportPath
    )
    const { createLoopLauncher }: typeof import('../../src/audio/launcher') = await import(
      launcherPath
    )
    const rate = 48000
    const project = newProject()
    project.bpm = 120
    project.master = 1
    project.loop = { enabled: true, start: 0.5, end: 1.25 }
    const track = makeTrack('audio', 'Grid', 0)
    track.gain = 1
    track.pan = -1
    track.clips = [
      {
        kind: 'audio',
        id: 'constant',
        name: 'Constant',
        start: 0,
        offset: 0,
        seconds: 2,
        asset: 'constant',
      },
    ]
    const remap = makeEffect('beat-remap')
    remap.params.smooth = 0
    remap.steps[2].gain = 0
    remap.steps[4].gain = 0
    remap.steps[0].gain = 0
    track.effects = [remap]
    project.tracks = [track]
    const source = new AudioBuffer({ length: rate * 2, numberOfChannels: 1, sampleRate: rate })
    source.getChannelData(0).fill(0.4)
    const buffers = new Map([['constant', source]])
    const context = new OfflineAudioContext(2, rate, rate)
    await prepareEffectProcessors(context)
    const strip = makeStrip(context, context.destination, track, 0, buffers, true, project.bpm)
    setStrip(strip, track, project, 0, false)
    const transport = makeTransport(
      context,
      project,
      buffers,
      new Map([[track.id, strip]]),
      {
        cue: 0.75,
        startsAt: 0.0625,
      },
      () => {},
    )
    transport.scheduleUntil(1)
    const mixed = await context.startRendering()
    const pcm = (audio: AudioBuffer, times: number[]) =>
      times.map((time) => audio.getChannelData(0)[Math.round(time * rate)])
    const launchContext = new OfflineAudioContext(2, rate, rate)
    await prepareEffectProcessors(launchContext)
    const launcher = createLoopLauncher(
      launchContext,
      launchContext.destination,
      project,
      buffers,
      () => 0,
    )
    launcher.launchScene([{ trackId: track.id, clipId: 'constant' }])
    launcher.scheduleUntil(1)
    const launched = await launchContext.startRendering()
    return {
      arrangement: pcm(mixed, [0.1, 0.24, 0.36, 0.48, 0.61, 0.74, 0.85, 0.98]),
      launcher: pcm(launched, [0.1, 0.24, 0.34, 0.48]),
    }
  })
  const arrangement = [0.4, 0, 0, 0.4, 0, 0, 0.4, 0]
  for (const [i, expected] of arrangement.entries())
    expect(result.arrangement[i]).toBeCloseTo(expected, 5)
  for (const [i, expected] of [0, 0.4, 0, 0.4].entries())
    expect(result.launcher[i]).toBeCloseTo(expected, 5)
})
