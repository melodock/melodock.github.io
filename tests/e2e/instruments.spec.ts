import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'

test('find and preview a sound, change a MIDI track, reload and export the result', async ({
  page,
  context,
}) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.addInitScript(() => {
    const original = OscillatorNode.prototype.start
    const pitches: number[] = []
    Object.assign(window, { playedFrequencies: pitches })
    OscillatorNode.prototype.start = function (when) {
      pitches.push(this.frequency.value)
      return original.call(this, when)
    }
  })
  const frequencies = () =>
    page.evaluate(() => (window as unknown as { playedFrequencies: number[] }).playedFrequencies)
  await page.goto('http://127.0.0.1:4174/studio/')
  const saved = page.getByText('Saved locally', { exact: true })
  await expect(saved).toBeVisible()
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  await page.getByRole('button', { name: 'New session' }).click()
  await expect(saved).toBeVisible()

  await page.getByRole('button', { name: 'Add track', exact: true }).first().click()
  await page.getByRole('button', { name: /Instrument track Choose/ }).click()
  const library = page.getByRole('dialog', { name: 'Instrument library' })
  await expect(library.getByRole('status')).toHaveText('31 sounds')
  await library.getByRole('button', { name: 'Recorded', exact: true }).click()
  await expect(library.getByRole('status')).toHaveText('11 sounds')
  await library.getByRole('button', { name: 'Winds', exact: true }).click()
  await expect(library.getByRole('status')).toHaveText('2 sounds')
  await expect(
    library.getByRole('button', { name: 'Preview Concert Flute', exact: true }),
  ).toBeVisible()
  await library.getByRole('button', { name: 'All sounds', exact: true }).click()
  await library.getByRole('button', { name: 'Plucks', exact: true }).click()
  await expect(library.getByRole('status')).toHaveText('5 sounds')
  const search = library.getByRole('searchbox')
  await search.fill('nylon reed')
  await expect(library.getByRole('status')).toHaveText('1 sound')
  await library.getByRole('button', { name: 'Preview Nylon Reed', exact: true }).click()
  await expect.poll(async () => (await frequencies()).length).toBeGreaterThan(0)
  await expect(page.getByText('0 tracks', { exact: true })).toHaveCount(1)
  await library.getByRole('button', { name: 'Stop preview of Nylon Reed' }).click()
  await expect(
    library.getByRole('button', { name: 'Preview Nylon Reed', exact: true }),
  ).toBeVisible()
  await library.getByRole('button', { name: 'Add Nylon Reed', exact: true }).click()
  await expect(library).toBeHidden()
  const nylon = page.getByRole('button', { name: 'Change instrument, Nylon Reed' })
  await expect(nylon).toBeVisible()
  const note = page.getByRole('button', { name: 'C4 at beat 1', exact: true })
  await page.getByRole('button', { name: 'Add C4 note', exact: true }).press('Enter')
  await expect(note).toBeVisible()
  await expect(saved).toBeVisible()
  await nylon.click()
  await expect(library.getByText('Current', { exact: true })).toBeVisible()
  await search.fill('silver bell')
  await library.getByRole('button', { name: 'Use Silver Bell', exact: true }).click()
  const bell = page.getByRole('button', { name: 'Change instrument, Silver Bell' })
  await expect(bell).toBeVisible()
  await expect(note).toBeVisible()
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(nylon).toBeVisible()
  await page.getByRole('button', { name: 'Redo', exact: true }).click()
  await expect(bell).toBeVisible()
  await expect(saved).toBeVisible()
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller)
      await new Promise<void>((done) =>
        navigator.serviceWorker.addEventListener('controllerchange', () => done(), { once: true }),
      )
  })
  await context.setOffline(true)
  await page.reload()
  await expect(saved).toBeVisible()
  await page.getByRole('button', { name: 'Nylon Reed clip', exact: true }).dblclick()
  await expect(bell).toBeVisible()
  await expect(note).toBeVisible()
  await page.getByRole('button', { name: 'Play C4', exact: true }).press('Enter')
  const bellPartial = 440 * 2 ** ((60 - 69) / 12) * 2.41
  await expect
    .poll(async () => (await frequencies()).some((hz) => Math.abs(hz - bellPartial) < 0.01))
    .toBe(true)
  const previous = (await frequencies()).length
  await page.getByRole('button', { name: 'Play arrangement', exact: true }).click()
  await expect.poll(async () => (await frequencies()).length).toBeGreaterThan(previous)
  await page.getByRole('button', { name: 'Pause playback', exact: true }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export WAV' }).click()
  const bytes = await readFile((await (await download).path())!)
  const pcm = bytes.subarray(44, 44 + 4410 * 4)
  expect(bytes.toString('ascii', 0, 4)).toBe('RIFF')
  expect(pcm.some((byte) => byte !== 0)).toBe(true)
  expect(errors).toEqual([])
})

test('plays and records a new orchestral instrument from the computer keyboard', async ({
  page,
  context,
}) => {
  const bankRequests: string[] = []
  page.on('request', (request) => {
    if (request.url().includes('/instruments/')) bankRequests.push(request.url())
  })
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args: Parameters<typeof start>) {
      if (this.context instanceof AudioContext) Reflect.set(window, 'playedRecording', true)
      return start.apply(this, args)
    }
  })
  const played = () => page.evaluate(() => Reflect.get(window, 'playedRecording') === true)
  await page.goto('http://127.0.0.1:4174/studio/')
  const saved = page.getByText('Saved locally', { exact: true })
  await expect(saved).toBeVisible()
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller)
      await new Promise<void>((done) =>
        navigator.serviceWorker.addEventListener('controllerchange', () => done(), { once: true }),
      )
  })
  expect(bankRequests).toEqual([])
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  await page.getByRole('button', { name: 'New session', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Untitled session', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Add track', exact: true }).first().click()
  await page.getByRole('button', { name: /Instrument track Choose/ }).click()
  const library = page.getByRole('dialog', { name: 'Instrument library', exact: true })
  await library.getByRole('button', { name: 'Winds', exact: true }).click()
  await library.getByRole('button', { name: 'Preview Concert Flute', exact: true }).click()
  await expect.poll(played).toBe(true)
  await library.getByRole('button', { name: 'Stop preview of Concert Flute', exact: true }).click()
  await library.getByRole('button', { name: 'Add Concert Flute', exact: true }).click()
  const track = page.getByRole('button', { name: 'Change instrument, Concert Flute', exact: true })
  await expect(track).toBeVisible()
  expect(bankRequests.map((url) => new URL(url).pathname)).toEqual([
    '/instruments/concert-flute.wav',
  ])
  await page.keyboard.press('r')
  await expect(page.getByText('Recording MIDI', { exact: true })).toBeVisible()
  await page.keyboard.down('a')
  await expect(page.getByRole('button', { name: 'Play C4', exact: true })).toHaveAttribute(
    'data-held',
    'true',
  )
  await page.keyboard.up('a')
  await page.keyboard.press('r')
  await expect(page.getByRole('button', { name: /^C4 at beat / })).toHaveCount(1)
  await expect(saved).toBeVisible()
  await context.setOffline(true)
  await page.reload()
  await expect(saved).toBeVisible()
  await page.getByRole('button', { name: 'Concert Flute clip', exact: true }).dblclick()
  await expect(track).toBeVisible()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export WAV', exact: true }).click()
  const bytes = await readFile((await (await download).path())!)
  expect(bytes.subarray(44).some((byte) => byte !== 0)).toBe(true)
})

test('factory patches render distinct tones at the scheduled beat and honor note velocity', async ({
  page,
}) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const enginePath = '/src/audio/engine.ts'
    const modelPath = '/src/project/model.ts'
    const instrumentsPath = '/src/project/instruments.ts'
    const { renderMix }: typeof import('../../src/audio/engine') = await import(enginePath)
    const { makeTrack, midiClip, newProject }: typeof import('../../src/project/model') =
      await import(modelPath)
    const {
      instrumentIds,
      defaultInstrument,
      isSampledInstrument,
      isDrumKit,
    }: typeof import('../../src/project/instruments') = await import(instrumentsPath)

    const rate = 48000
    const project = newProject()
    const track = makeTrack('midi', 'Reference', 0)
    const clip = midiClip(0)
    clip.length = 4
    clip.notes = [{ id: 'a', beat: 0.5, pitch: 57, length: 2, velocity: 0.8 }]
    track.clips = [clip]
    project.bpm = 120
    project.tracks = [track]
    const rms = (samples: Float32Array, from: number, to: number) =>
      Math.sqrt(
        samples.subarray(from, to).reduce((sum, value) => sum + value * value, 0) / (to - from),
      )
    const render = async () => (await renderMix(project, new Map(), rate)).getChannelData(0)
    const legacy = await render()
    const all = []
    for (const id of instrumentIds.filter((id) => !isSampledInstrument(id) && !isDrumKit(id))) {
      track.instrument = id
      const samples = await render()
      all.push({
        id,
        first: samples.findIndex((sample) => Math.abs(sample) > 1e-5),
        peak: samples.reduce((peak, value) => Math.max(peak, Math.abs(value)), 0),
        tail: rms(samples, 61000, 64000),
        fingerprint: Array.from({ length: 15 }, (_, i) =>
          Math.round(rms(samples, 12000 + i * 3000, 15000 + i * 3000) * 10000),
        ).join(','),
        legacyDifference:
          id === defaultInstrument
            ? samples.reduce((peak, value, i) => Math.max(peak, Math.abs(value - legacy[i])), 0)
            : null,
      })
    }
    track.instrument = 'silver-bell'
    const full = rms(await render(), 12000, 22000)
    clip.notes[0].velocity = 0.4
    const half = rms(await render(), 12000, 22000)
    clip.notes[0].velocity = 0
    const silent = rms(await render(), 12000, 22000)
    clip.notes[0].velocity = Number.MIN_VALUE
    const quiet = rms(await render(), 12000, 22000)
    return { all, gain: half / full, silent, quiet }
  })
  expect(result.all).toHaveLength(18)
  expect(new Set(result.all.map(({ fingerprint }) => fingerprint)).size).toBe(18)
  for (const patch of result.all) {
    expect(patch.first, patch.id).toBeGreaterThanOrEqual(12000)
    expect(patch.first, patch.id).toBeLessThan(12150)
    expect(patch.peak, patch.id).toBeGreaterThan(0.015)
    expect(patch.peak, patch.id).toBeLessThan(0.5)
    expect(patch.tail, patch.id).toBeLessThan(1e-5)
  }
  expect(result.all.find(({ id }) => id === 'signal')?.legacyDifference).toBe(0)
  expect(result.gain).toBeCloseTo(0.5, 4)
  expect(result.silent).toBe(0)
  expect(result.quiet).toBe(0)
})
