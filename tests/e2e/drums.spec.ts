import { expect, test, type Page } from '@playwright/test'
import { submitWavExport } from '../fixtures/audio-export'
import { readFile } from 'node:fs/promises'
import { readMidiFile } from '../../src/midi/file'
import { smf } from '../fixtures/midi'

async function newSession(page: Page) {
  await page.goto('http://127.0.0.1:4174/studio/?demo=night-signal')
  const saved = page.getByText('Saved locally', { exact: true })
  await expect(saved).toBeVisible()
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  await page.getByRole('button', { name: 'New session' }).click()
  await expect(saved).toBeVisible()
}

test('writes and records a two-bar drum pattern, changes the kit and exports it after reload', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await newSession(page)
  await page.getByRole('button', { name: 'Add track', exact: true }).first().click()
  await page.getByRole('button', { name: /Drum machine Build/ }).click()
  const kit = page.getByRole('button', { name: 'Change kit, Circuit Kit', exact: true })
  await expect(kit).toBeVisible()
  const step = (pad: string, index: number) =>
    page.getByRole('button', { name: pad + ' step ' + index, exact: true })
  await step('Kick', 1).click()
  await expect(step('Kick', 1)).toHaveAttribute('aria-pressed', 'true')
  await step('Kick', 1).press('ArrowRight')
  await expect(step('Kick', 2)).toBeFocused()
  await step('Snare', 5).click()
  await step('Closed hat', 3).click()

  await page.getByLabel('Drum velocity').fill('64')
  const mode = page.getByRole('button', { name: 'Edit velocity', exact: true })
  await mode.click()
  await step('Kick', 1).click()
  await expect(step('Kick', 1)).toHaveAttribute('title', 'Velocity 64')
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(step('Kick', 1)).toHaveAttribute('title', 'Velocity 100')
  await page.getByRole('button', { name: 'Redo', exact: true }).click()
  await expect(step('Kick', 1)).toHaveAttribute('title', 'Velocity 64')
  await mode.click()

  await page.getByRole('button', { name: 'Add bar', exact: true }).click()
  await expect(page.getByLabel('Drum bar', { exact: true })).toHaveText('2 / 2')
  await step('Ride', 9).click()
  await page.getByRole('button', { name: 'Clear drum bar', exact: true }).click()
  await expect(step('Ride', 9)).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(step('Ride', 9)).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Previous drum bar', exact: true }).click()
  await expect(step('Snare', 5)).toHaveAttribute('aria-pressed', 'true')

  await kit.click()
  const library = page.getByRole('dialog', { name: 'Instrument library' })
  await expect(library.getByRole('status')).toHaveText('5 sounds')
  await library.getByRole('button', { name: 'Preview Warehouse Kit', exact: true }).click()
  await expect(library.getByRole('button', { name: 'Stop preview of Warehouse Kit' })).toBeVisible()
  await library.getByRole('button', { name: 'Use Warehouse Kit', exact: true }).click()
  const chosen = page.getByRole('button', { name: 'Change kit, Warehouse Kit', exact: true })
  await expect(chosen).toBeVisible()

  await page.getByRole('button', { name: 'Record MIDI', exact: true }).click()
  await expect(page.getByText('Recording MIDI', { exact: true })).toBeVisible()
  await page.keyboard.press('d')
  await page.getByRole('button', { name: 'Finish MIDI recording', exact: true }).click()
  const clap = page.locator('.drum-step[aria-label^="Clap step"][aria-pressed=true]')
  await expect(clap).toHaveCount(1)
  await expect(page.getByText('Saved locally', { exact: true })).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Circuit Kit clip', exact: true }).dblclick()
  await expect(chosen).toBeVisible()
  await expect(clap).toHaveCount(1)

  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  const file = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export MIDI', exact: true }).click()
  const midi = readMidiFile(await readFile((await (await file).path())!), 'Beat')
  expect(midi.parts[0].channel).toBe(9)
  expect(midi.parts[0].notes.map((note) => note.pitch).sort()).toEqual([36, 38, 39, 42, 51])
  expect(midi.parts[0].notes.find((note) => note.pitch === 51)?.beat).toBe(6)
  const audio = page.waitForEvent('download')
  await submitWavExport(page)
  const wav = await readFile((await (await audio).path())!)
  expect(wav.toString('ascii', 0, 4)).toBe('RIFF')
  expect(wav.subarray(44, 44 + 44100 * 4).some(Boolean)).toBe(true)
  expect(errors).toEqual([])
})

test('imports channel 10 into the drum machine and exposes the grid in the piano roll', async ({
  page,
}) => {
  await newSession(page)
  const percussion = smf(0, [[0, 0x99, 35, 102, 0x83, 0x60, 0x89, 35, 0, 0, 0xff, 0x2f, 0]])
  await page
    .getByLabel('MIDI files', { exact: true })
    .setInputFiles({ name: 'Beat.mid', mimeType: 'audio/midi', buffer: Buffer.from(percussion) })
  await expect(
    page.getByRole('button', { name: 'Change kit, Circuit Kit', exact: true }),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: 'Kick step 1', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(page.getByRole('button', { name: 'Kick step 5', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: 'Open piano roll', exact: true }).click()
  await expect(page.getByRole('button', { name: 'B1 at beat 1', exact: true })).toBeAttached()
  await page.getByRole('button', { name: 'Open drum machine', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Kick step 1', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
})

test('renders drums on beat with velocity, natural decay and clean region boundaries', async ({
  page,
}) => {
  await page.goto('/')
  const rendered = await page.evaluate(async () => {
    const enginePath = '/src/audio/engine.ts'
    const modelPath = '/src/project/model.ts'
    const { renderMix }: typeof import('../../src/audio/engine') = await import(enginePath)
    const { makeTrack, midiClip, newProject }: typeof import('../../src/project/model') =
      await import(modelPath)
    const project = newProject()
    project.bpm = 120
    const track = makeTrack('midi', 'Kit', 0)
    track.instrument = 'circuit'
    const clip = midiClip(0, 'circuit')
    const note = { id: 'kick', beat: 0.5, length: 1 / 64, pitch: 36, velocity: 0.8 }
    clip.notes.push(note)
    track.clips.push(clip)
    project.tracks.push(track)
    const signal = async () => (await renderMix(project, new Map(), 48000, 1)).getChannelData(0)
    const power = (samples: Float32Array, start: number, end: number) =>
      samples.subarray(start, end).reduce((sum, sample) => sum + sample * sample, 0)
    const full = await signal()
    note.velocity = 0.4
    const half = await signal()
    track.instrument = 'warehouse'
    const warehouse = await signal()
    clip.length = 0.6
    const cropped = await signal()
    return {
      onset: full.findIndex((sample) => Math.abs(sample) > 1e-5),
      tail: power(full, 15000, 17500),
      velocity: Math.sqrt(power(half, 12000, 17000) / power(full, 12000, 17000)),
      difference: warehouse
        .subarray(12000, 14500)
        .reduce((sum, sample, i) => sum + (sample - half[12000 + i]) ** 2, 0),
      remainder: power(cropped, 14402, cropped.length),
    }
  })
  expect(rendered.onset).toBeGreaterThanOrEqual(12000)
  expect(rendered.onset).toBeLessThan(12060)
  expect(rendered.tail).toBeGreaterThan(0.1)
  expect(rendered.velocity).toBeCloseTo(0.5, 4)
  expect(rendered.difference).toBeGreaterThan(0.3)
  expect(rendered.remainder).toBe(0)
})
