import { expect, test } from '@playwright/test'
import { submitWavExport } from '../fixtures/audio-export'
import { readFile } from 'node:fs/promises'
import { readBackup } from '../../src/project/archive'

test('plays and records both keyboard rows and shifts octaves without cutting held notes', async ({
  page,
}) => {
  await page.goto('http://127.0.0.1:4174/studio/?demo=night-signal')
  const saved = page.getByText('Saved locally', { exact: true })
  await expect(saved).toBeVisible()
  await page.getByRole('button', { name: /Signal synth.*Instrument/ }).click()
  // The track button keeps focus on selection. Its keys should play notes rather than zoom.
  await page.keyboard.press('=')
  await expect(page.getByRole('button', { name: 'Reset zoom from 100%' })).toBeVisible()
  const ruler = page.getByRole('slider', { name: 'Bar ruler' })
  await ruler.press('=')
  await expect(page.getByRole('button', { name: 'Reset zoom from 100%' })).toHaveCount(0)
  await ruler.press('0')
  await page.getByRole('button', { name: 'Mixer', exact: true }).click()
  const range = page.getByLabel('Computer keyboard range', { exact: true })
  await expect(range).toHaveText('C4–C6')
  await page.keyboard.press('x')
  await expect(range).toHaveText('C5–C7')
  await page.keyboard.press('z')
  await expect(range).toHaveText('C4–C6')

  await page.keyboard.press('r')
  await expect(page.getByText('Recording MIDI', { exact: true })).toBeVisible()
  const c4 = page.getByRole('button', { name: 'Play C4', exact: true })
  const cSharp5 = page.getByRole('button', { name: 'Play C♯5', exact: true })
  await page.keyboard.down('a')
  await page.keyboard.down('1')
  await expect(c4).toHaveAttribute('data-held', 'true')
  await expect(cSharp5).toHaveAttribute('data-held', 'true')

  await page.keyboard.press('x')
  await expect(range).toHaveText('C5–C7')
  await expect(cSharp5).toHaveAttribute('data-held', 'true')
  const c7 = page.getByRole('button', { name: 'Play C7', exact: true })
  await page.keyboard.down('=')
  await expect(c7).toHaveAttribute('data-held', 'true')
  await page.keyboard.up('=')
  await page.keyboard.up('1')
  await expect(cSharp5).toHaveAttribute('data-held', 'false')
  await page.keyboard.press('z')
  await expect(range).toHaveText('C4–C6')
  await expect(c4).toHaveAttribute('data-held', 'true')
  await page.keyboard.up('a')
  await expect(c4).toHaveAttribute('data-held', 'false')

  await page.keyboard.press('r')
  await expect(saved).toBeVisible()
  await expect(range).toHaveText('C4–C6')
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download backup', exact: true }).click()
  const file = await readFile((await (await download).path())!)
  const { project } = await readBackup(new Blob([new Uint8Array(file)]))
  const take = project.tracks
    .find(({ name }) => name === 'Signal synth')
    ?.clips.find(({ start }) => start === 0)
  if (take?.kind !== 'midi') throw new Error('Expected a MIDI take at the cue.')
  expect(take.notes.map(({ pitch }) => pitch).sort((a, b) => a - b)).toEqual([60, 73, 96])
  const [low, upper] = take.notes.slice().sort((a, b) => a.pitch - b.pitch)
  expect(low.length).toBeGreaterThan(upper.length)
  expect(upper.beat).toBeLessThan(low.beat + low.length)
})

test('records computer keys and piano taps into an editable take, then plays it offline', async ({
  page,
  context,
}) => {
  const requests: string[] = []
  const errors: string[] = []
  page.on('request', (request) => requests.push(request.url()))
  page.on('pageerror', (error) => errors.push(error.message))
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
  expect(requests.some((url) => url.includes('/instruments/'))).toBe(false)
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  await page.getByRole('button', { name: 'New session' }).click()
  await expect(saved).toBeVisible()
  await page.getByRole('button', { name: 'Add track', exact: true }).first().click()
  await page.getByRole('button', { name: /Instrument track Choose/ }).click()
  const library = page.getByRole('dialog', { name: 'Instrument library' })
  await library.getByRole('searchbox').fill('concert upright')
  await library.getByRole('button', { name: 'Add Concert Upright', exact: true }).click()
  await expect(library).toBeHidden()
  expect(requests.some((url) => url.endsWith('/instruments/concert-upright.flac'))).toBe(true)
  expect(requests.some((url) => /\/instruments\/classical-nylon\./.test(url))).toBe(false)

  await page.keyboard.press('r')
  const take = page.getByText('Recording MIDI', { exact: true })
  await expect(take).toBeVisible()
  const c = page.getByRole('button', { name: 'Play C4', exact: true })
  await page.keyboard.down('a')
  await expect(c).toHaveAttribute('data-held', 'true')
  await page.keyboard.down('e')
  await expect(page.getByRole('button', { name: 'Play D♯4', exact: true })).toHaveAttribute(
    'data-held',
    'true',
  )
  const clock = page.getByLabel('Bar beat sixteenth')
  await expect(clock).not.toHaveText('01.01.01')
  await page.keyboard.up('a')
  await expect(c).toHaveAttribute('data-held', 'false')
  await page.getByRole('button', { name: 'Play C5', exact: true }).click()
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  await page.keyboard.up('e')
  await expect(take).toBeHidden()
  await expect(saved).toBeVisible()

  const notes = page.locator('.piano-grid .note')
  await expect(notes).toHaveCount(3)
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(notes).toHaveCount(0)
  await page.getByRole('button', { name: 'Redo', exact: true }).click()
  await expect(notes).toHaveCount(3)
  await expect(saved).toBeVisible()

  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download backup', exact: true }).click()
  const file = await readFile((await (await download).path())!)
  const { project } = await readBackup(new Blob([new Uint8Array(file)]))
  const track = project.tracks[0]
  expect(track.instrument).toBe('concert-upright')
  const region = track.clips[0]
  expect(region.kind).toBe('midi')
  if (region.kind !== 'midi') throw new Error('Expected a MIDI region.')
  const byPitch = new Map(region.notes.map((note) => [note.pitch, note]))
  expect([...byPitch.keys()].sort()).toEqual([60, 63, 72])
  expect(byPitch.get(60)!.length).toBeGreaterThan(0.016)
  expect(byPitch.get(63)!.length).toBeGreaterThan(0.016)
  expect(byPitch.get(63)!.beat).toBeLessThan(byPitch.get(60)!.beat + byPitch.get(60)!.length)

  await context.setOffline(true)
  await page.reload()
  await expect(saved).toBeVisible()
  await page.getByRole('button', { name: 'Concert Upright clip', exact: true }).dblclick()
  await expect(notes).toHaveCount(3)
  await page.getByRole('button', { name: 'Play arrangement', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Pause playback', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Pause playback', exact: true }).click()
  const mix = page.waitForEvent('download')
  await submitWavExport(page)
  const wav = await readFile((await (await mix).path())!)
  expect(wav.toString('ascii', 0, 4)).toBe('RIFF')
  expect(wav.subarray(44, 44 + 44100 * 4).some(Boolean)).toBe(true)
  expect(errors).toEqual([])
})

test('lossless demo banks decode to the same samples and recover through WAV on a decode error', async ({
  page,
}) => {
  await page.goto('/')
  const bankList: string[] = JSON.parse(
    await readFile(new URL('../../src/project/demo-banks.json', import.meta.url), 'utf8'),
  )
  const comparisons = await page.evaluate(async (banks) => {
    const context = new OfflineAudioContext(1, 1, 32000)
    async function decode(path: string) {
      const response = await fetch(path)
      if (!response.ok) throw new Error('Missing bank ' + path)
      return context.decodeAudioData(await response.arrayBuffer())
    }
    const result = []
    for (const instrument of banks) {
      const prefix = '/instruments/' + instrument
      const [wav, flac] = await Promise.all([decode(prefix + '.wav'), decode(prefix + '.flac')])
      const original = wav.getChannelData(0)
      const delivery = flac.getChannelData(0)
      let difference = 0
      for (let i = 0; i < original.length; i++)
        difference = Math.max(difference, Math.abs(original[i] - delivery[i]))
      result.push({ original: original.length, compressed: delivery.length, difference })
    }
    return result
  }, bankList)
  for (const { original, compressed, difference } of comparisons) {
    expect(compressed).toBe(original)
    expect(difference).toBeLessThanOrEqual(1 / 32768)
  }

  await page.route('**/instruments/classical-nylon.flac', (route) =>
    route.fulfill({ contentType: 'audio/flac', body: 'Invalid audio' }),
  )
  const fallback = page.waitForResponse('**/instruments/classical-nylon.wav')
  const ready = await page.evaluate(async () => {
    const path = '/src/audio/sample-instruments.ts'
    const {
      prepareInstrument,
      instrumentReady,
    }: typeof import('../../src/audio/sample-instruments') = await import(path)
    await prepareInstrument(new OfflineAudioContext(1, 1, 32000), 'classical-nylon')
    return instrumentReady('classical-nylon')
  })
  expect((await fallback).ok()).toBe(true)
  expect(ready).toBe(true)
})

test('recorded acoustic banks render on time and switch their source by velocity', async ({
  page,
}) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const enginePath = '/src/audio/engine.ts'
    const modelPath = '/src/project/model.ts'
    const { renderMix }: typeof import('../../src/audio/engine') = await import(enginePath)
    const { makeTrack, midiClip, newProject }: typeof import('../../src/project/model') =
      await import(modelPath)
    const p = newProject()
    p.bpm = 120
    const track = makeTrack('midi', 'Reference', 0)
    const clip = midiClip(0)
    clip.length = 2
    const note = { id: 'n', beat: 0.5, length: 1, pitch: 62, velocity: 0.85 }
    clip.notes.push(note)
    track.clips.push(clip)
    p.tracks.push(track)
    const render = async () => (await renderMix(p, new Map(), 48000)).getChannelData(0)
    const outlines = []
    const recordings = [
      ['concert-upright', 62, true],
      ['classical-nylon', 62, true],
      ['acoustic-steel', 62, true],
      ['solo-violin', 67, true],
      ['cello-ensemble', 57, true],
      ['concert-flute', 69, true],
      ['chamber-clarinet', 65, true],
      ['studio-trumpet', 67, true],
      ['pizzicato-bass', 40, true],
      ['pizzicato-bass', 52, false],
      ['concert-harp', 62, false],
      ['rosewood-marimba', 65, false],
      ['finger-electric-bass', 35, false],
      ['picked-electric-bass', 35, false],
      ['clean-electric-guitar', 59, false],
      ['tenor-sax', 62, true],
      ['chromatic-harmonica', 60, true],
      ['fm-stage-keys', 60, true],
      ['garage-kit', 38, true],
    ] as const
    for (const [id, pitch, layered] of recordings) {
      track.instrument = id
      note.pitch = pitch
      note.velocity = 0.85
      const hard = await render()
      note.velocity = 0.5
      const soft = await render()
      const section = soft.subarray(12000, 29400)
      const power = section.reduce((sum, value) => sum + value * value, 0)
      const hardPower = section.reduce((sum, _, i) => sum + hard[12000 + i] ** 2, 0)
      const match =
        section.reduce((sum, value, i) => sum + value * hard[12000 + i], 0) /
        Math.sqrt(power * hardPower)
      outlines.push({
        id,
        layered,
        match,
        hardPower,
        power,
        onset: hard.findIndex((value) => Math.abs(value) > 0.0002),
        tail: hard.subarray(36150).some((value) => Math.abs(value) > 1e-5),
      })
    }
    return outlines
  })
  for (const item of result) {
    expect(item.onset, item.id).toBeGreaterThanOrEqual(12000)
    expect(item.onset, item.id).toBeLessThan(13000)
    expect(item.hardPower, item.id).toBeGreaterThan(0.06)
    expect(item.power, item.id).toBeGreaterThan(0.002)
    if (item.layered) expect(Math.abs(item.match), item.id).toBeLessThan(0.995)
    else expect(item.match, item.id).toBeCloseTo(1, 4)
    expect(item.tail, item.id).toBe(false)
  }
})
