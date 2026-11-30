import { expect, test } from '@playwright/test'
import { submitWavExport } from '../fixtures/audio-export'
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
  await page.goto('http://127.0.0.1:4174/studio/?demo=night-signal')
  const saved = page.getByText('Saved locally', { exact: true })
  await expect(saved).toBeVisible()
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  await page.getByRole('button', { name: 'New session' }).click()
  await expect(saved).toBeVisible()

  await page.getByRole('button', { name: 'Add track', exact: true }).first().click()
  await page.getByRole('button', { name: /Instrument track Choose/ }).click()
  const library = page.getByRole('dialog', { name: 'Instrument library' })
  await expect(library.getByRole('status')).toHaveText('52 sounds')
  const art = await library
    .getByRole('listitem')
    .evaluateAll((rows) => rows.map((row) => getComputedStyle(row, '::before').backgroundImage))
  expect(art.every((image) => image.includes('.webp'))).toBe(true)
  expect(new Set(art).size).toBe(2)
  await library.getByRole('button', { name: 'Recorded', exact: true }).click()
  await expect(library.getByRole('status')).toHaveText('18 sounds')
  await library.getByRole('button', { name: 'Winds', exact: true }).click()
  await expect(library.getByRole('status')).toHaveText('4 sounds')
  await expect(
    library.getByRole('button', { name: 'Preview Concert Flute', exact: true }),
  ).toBeVisible()
  await library.getByRole('button', { name: 'All sounds', exact: true }).click()
  await library.getByRole('button', { name: 'Plucks', exact: true }).click()
  await expect(library.getByRole('status')).toHaveText('7 sounds')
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
  await submitWavExport(page)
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
  await page.goto('http://127.0.0.1:4174/studio/?demo=night-signal')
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
  const fluteBank = page.waitForResponse((response) =>
    new URL(response.url()).pathname.endsWith('/instruments/concert-flute.wav'),
  )
  await library.getByRole('button', { name: 'Preview Concert Flute', exact: true }).click()
  const response = await fluteBank
  expect(response.ok()).toBe(true)
  expect(await response.finished()).toBeNull()
  await expect
    .poll(played, { timeout: 15000, message: 'Flute preview starts after the bank loads' })
    .toBe(true)
  await expect(
    library.getByRole('button', { name: 'Preview Concert Flute', exact: true }),
  ).toBeVisible()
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
  await submitWavExport(page)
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
  expect(result.all).toHaveLength(30)
  expect(new Set(result.all.map(({ fingerprint }) => fingerprint)).size).toBe(30)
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

test('finds genre sounds and plays the selected instrument immediately from physical keys', async ({
  page,
  context,
}) => {
  await page.addInitScript(() => {
    const original = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args: Parameters<typeof original>) {
      if (this.context instanceof AudioContext)
        Reflect.set(window, 'liveSampleNotes', (Reflect.get(window, 'liveSampleNotes') ?? 0) + 1)
      return original.apply(this, args)
    }
  })
  const liveNotes = () =>
    page.evaluate(() => (Reflect.get(window, 'liveSampleNotes') ?? 0) as number)
  await page.goto('http://127.0.0.1:4174/studio/?demo=night-signal')
  const saved = page.getByText('Saved locally', { exact: true })
  await expect(saved).toBeVisible()
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller)
      await new Promise<void>((resolve) =>
        navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), {
          once: true,
        }),
      )
  })
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  await page.getByRole('button', { name: 'New session', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Untitled session' })).toBeVisible()
  await page.getByRole('button', { name: 'Add track', exact: true }).first().click()
  await page.getByRole('button', { name: /Instrument track Choose/ }).click()

  const library = page.getByRole('dialog', { name: 'Instrument library' })
  const genre = library.getByLabel('Genre', { exact: true })
  await genre.selectOption({ label: 'Trap' })
  await expect(library.getByRole('button', { name: 'Add Deep 808 Bass' })).toBeVisible()
  await expect(library.getByRole('button', { name: 'Add Clean Electric Guitar' })).toHaveCount(0)
  await genre.selectOption({ label: 'Rock' })
  await library.getByRole('button', { name: 'Drum kits', exact: true }).click()
  await expect(library.getByRole('status')).toHaveText('1 sound')
  await expect(library.getByRole('button', { name: 'Add Garage Room Kit' })).toBeVisible()
  await library.getByRole('button', { name: 'Recorded', exact: true }).click()
  const search = library.getByRole('searchbox')
  await genre.selectOption({ label: 'R&B' })
  await search.fill('rnb tenor')
  await expect(library.getByRole('status')).toHaveText('1 sound')
  await page.keyboard.press('a')
  expect(await liveNotes()).toBe(0)
  await search.fill('rnb electric guitar')
  await library.getByRole('button', { name: 'Add Clean Electric Guitar' }).click()
  const instrument = page.getByRole('button', { name: 'Change instrument, Clean Electric Guitar' })
  await expect(instrument).toBeVisible()
  await page.keyboard.press('a')
  await expect.poll(liveNotes).toBe(1)

  await page.getByRole('button', { name: 'Mixer', exact: true }).click()
  await page.getByRole('button', { name: 'Collapse editor' }).click()
  // Physical KeyA still triggers the C key when the OS reports Persian text.
  await page.evaluate(() => {
    const key = { key: 'ش', code: 'KeyA', bubbles: true, cancelable: true }
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', key))
    document.activeElement!.dispatchEvent(new KeyboardEvent('keyup', key))
  })
  await expect.poll(liveNotes).toBe(2)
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
  await page.getByRole('button', { name: 'Clean Electric Guitar clip', exact: true }).dblclick()
  await expect(instrument).toBeVisible()
  const downloaded = page.waitForEvent('download')
  await submitWavExport(page)
  const wav = await readFile((await (await downloaded).path())!)
  expect(wav.toString('ascii', 0, 4)).toBe('RIFF')
  expect(wav.subarray(44).some(Boolean)).toBe(true)
})

test('renders the 808 pitch sweep, wobble motion and acoustic pad boundaries', async ({ page }) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const voicePath = '/src/audio/instrument.ts'
    const samplePath = '/src/audio/sample-instruments.ts'
    const { playInstrument }: typeof import('../../src/audio/instrument') = await import(voicePath)
    const { prepareInstrument }: typeof import('../../src/audio/sample-instruments') = await import(
      samplePath
    )
    const rate = 48000
    const render = async (
      id: 'deep-808' | 'pressure-wobble' | 'garage-kit',
      pitch: number,
      elapsed = 0,
      duration = 0.65,
    ) => {
      const ctx = new OfflineAudioContext(1, rate, rate)
      await prepareInstrument(ctx, id)
      playInstrument(ctx, ctx.destination, id, pitch, 0.82, 0.1, duration, elapsed)
      return (await ctx.startRendering()).getChannelData(0)
    }
    function period(samples: Float32Array, begin: number, end: number) {
      const crossings = []
      for (let i = Math.round(begin * rate); i < Math.round(end * rate); i++)
        if (samples[i] > 0 && samples[i - 1] <= 0) crossings.push(i)
      return ((crossings.at(-1) ?? 0) - (crossings[0] ?? 0)) / (crossings.length - 1) / rate
    }
    function brightness(samples: Float32Array, begin: number, end: number) {
      let sum = 0
      for (let i = Math.round(begin * rate); i < Math.round(end * rate); i++)
        sum += Math.abs(samples[i] - samples[i - 1])
      return sum / Math.round((end - begin) * rate)
    }
    const bass = await render('deep-808', 36)
    const seek = await render('deep-808', 36, 0.25)
    const wobble = await render('pressure-wobble', 36)
    const kick = await render('garage-kit', 36, 0, 0.08)
    const alias = await render('garage-kit', 35, 0, 0.08)
    const unmapped = await render('garage-kit', 60)
    return {
      initial: period(bass, 0.102, 0.146),
      settledFrequency: 1 / period(bass, 0.35, 0.68),
      seekPeriod: period(seek, 0.102, 0.146),
      bright: brightness(wobble, 0.14, 0.17),
      dark: brightness(wobble, 0.24, 0.27),
      containsKick: kick.subarray(4800, 8640).some((pcm) => Math.abs(pcm) > 0.02),
      aliasMatches: kick.every((pcm, frame) => pcm === alias[frame]),
      silentOutsidePadWindow:
        !kick.subarray(0, 4800).some(Boolean) && !kick.subarray(8640).some(Boolean),
      unmappedIsSilent: !unmapped.some(Boolean),
    }
  })
  expect(result.initial).toBeLessThan(result.seekPeriod * 0.93)
  expect(result.settledFrequency).toBeCloseTo(65.406, 0)
  expect(result.bright).toBeGreaterThan(result.dark * 1.5)
  expect(result.containsKick).toBe(true)
  expect(result.aliasMatches).toBe(true)
  expect(result.silentOutsidePadWindow).toBe(true)
  expect(result.unmappedIsSilent).toBe(true)
})
