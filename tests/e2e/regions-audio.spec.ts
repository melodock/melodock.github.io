import { expect, test } from '@playwright/test'

test('audio region gain, reverse and partial fades render from immutable source samples', async ({
  page,
}) => {
  await page.goto('/')
  const samples = await page.evaluate(async () => {
    const enginePath = '/src/audio/engine.ts'
    const graphPath = '/src/audio/graph.ts'
    const modelPath = '/src/project/model.ts'
    const regionsPath = '/src/project/regions.ts'
    const { renderMix }: typeof import('../../src/audio/engine') = await import(enginePath)
    const { makeSchedule, makeStrip, setStrip }: typeof import('../../src/audio/graph') =
      await import(graphPath)
    const { makeTrack, newProject, split }: typeof import('../../src/project/model') = await import(
      modelPath
    )
    const { setFade }: typeof import('../../src/project/regions') = await import(regionsPath)
    const rate = 48000
    const data = new AudioBuffer({ sampleRate: rate, length: rate, numberOfChannels: 1 })
    const input = data.getChannelData(0)
    input.fill(0.2, 12000, 36000)
    input[12000] = 0.1
    input[35999] = 0.8
    input[36000] = 0.9

    const project = newProject()
    project.bpm = 120
    project.master = 1
    const track = makeTrack('audio', 'Source', 0)
    track.gain = 1
    track.pan = -1
    project.tracks = [track]
    const buffers = new Map([['source', data]])
    const dry = {
      kind: 'audio' as const,
      name: 'Trim',
      id: 'a',
      asset: 'source',
      start: 0,
      offset: 0.25,
      seconds: 0.5,
    }
    const faded = setFade(
      setFade({ ...dry, gainDb: 20 * Math.log10(2) }, 'in', 0.125),
      'out',
      0.125,
    )
    track.clips = [faded]
    const forward = (await renderMix(project, buffers, rate)).getChannelData(0)
    track.clips = split(faded, 0.125, 120)
    const sliced = (await renderMix(project, buffers, rate)).getChannelData(0)
    track.clips = [faded]
    const context = new OfflineAudioContext(2, 12000, rate)
    const strip = makeStrip(context, context.destination, track)
    setStrip(strip, track, project, 0, false)
    makeSchedule(context, project, buffers, new Map([[track.id, strip]]))()(
      0.0625,
      0.3125,
      -0.0625,
      () => {},
    )
    const seek = (await context.startRendering()).getChannelData(0)

    track.clips = [{ ...dry, reversed: true }]
    const reversed = (await renderMix(project, buffers, rate)).getChannelData(0)
    const after = (
      await renderMix({ ...project, tracks: [{ ...track, clips: [dry] }] }, buffers, rate)
    ).getChannelData(0)
    return {
      levels: [0, 3000, 6000, 11999, 21000].map((i) => forward[i]),
      trimError: Math.max(
        ...[2800, 2999, 3000, 3300, 3700, 4200].map((i) => Math.abs(forward[i] - sliced[i])),
      ),
      seekError: Math.max(
        ...[0, 1500, 3000, 4500].map((i) => Math.abs(forward[3000 + i] - seek[i])),
      ),
      reverseBounds: [reversed[0], reversed[23999]],
      forwardBounds: [after[0], after[23999]],
      outside: data.getChannelData(0)[36000],
    }
  })
  for (const [actual, expected] of samples.levels.map((sample, i) => [
    sample,
    [0, 0.2, 0.4, 0.4, 0.2][i],
  ]))
    expect(actual).toBeCloseTo(expected, 5)
  expect(samples.trimError).toBeLessThan(1e-6)
  expect(samples.seekError).toBeLessThan(1e-6)
  expect(samples.reverseBounds[0]).toBeCloseTo(0.8, 5)
  expect(samples.reverseBounds[1]).toBeCloseTo(0.1, 5)
  expect(samples.forwardBounds[0]).toBeCloseTo(0.1, 5)
  expect(samples.forwardBounds[1]).toBeCloseTo(0.8, 5)
  expect(samples.outside).toBeCloseTo(0.9, 5)
})
