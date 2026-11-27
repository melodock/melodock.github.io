import { expect, test } from '@playwright/test'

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
  for (const frame of [...values.aligned, values.stem[0]])
    expect(Math.abs(frame - 6000)).toBeLessThanOrEqual(1)
  expect(values.stem[1]).toBe(-1)
  expect(values.cut).toBeCloseTo(0.115, 2)
  expect(values.compressed).toBeLessThan(0.25)
  expect(values.driven).toBeGreaterThan(0.65)
})
