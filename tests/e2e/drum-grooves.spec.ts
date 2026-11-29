import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { readMidiFile } from '../../src/midi/file'

test('loads and copies a groove, then keeps swing in an offline MIDI export', async ({
  page,
  context,
}) => {
  await page.goto('http://127.0.0.1:4174/studio/?demo=night-signal')
  const saved = page.getByText('Saved locally', { exact: true })
  await expect(saved).toBeVisible()
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  await page.getByRole('button', { name: 'New session' }).click()
  await expect(saved).toBeVisible()
  await page.getByRole('button', { name: 'Add track', exact: true }).first().click()
  await page.getByRole('button', { name: /Drum machine Build/ }).click()
  const swing = page.getByRole('slider', { name: 'Drum swing', exact: true })
  await expect(swing).toHaveValue('50')
  const grooves = page.getByRole('button', { name: 'Grooves', exact: true })
  const dialog = page.getByRole('dialog', { name: 'Drum grooves' })
  await grooves.click()
  await expect(dialog.getByRole('button', { name: 'Paste bar', exact: true })).toBeDisabled()
  await dialog.getByRole('button', { name: 'Load Four on the Floor', exact: true }).click()
  const hat = page.getByRole('button', { name: 'Closed hat step 2', exact: true })
  await expect(hat).toHaveAttribute('title', 'Velocity 41')
  await grooves.click()
  await dialog.getByRole('button', { name: 'Copy bar', exact: true }).click()
  await page.getByRole('button', { name: 'Add bar', exact: true }).click()
  await expect(hat).toHaveAttribute('aria-pressed', 'false')
  await grooves.click()
  await dialog.getByRole('button', { name: 'Paste bar', exact: true }).click()
  await expect(hat).toHaveAttribute('title', 'Velocity 41')
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(hat).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('button', { name: 'Redo', exact: true }).click()

  await swing.fill('70')
  await expect(swing).toHaveValue('70')
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(swing).toHaveValue('50')
  await page.getByRole('button', { name: 'Redo', exact: true }).click()
  await expect(swing).toHaveValue('70')
  await expect(hat).toHaveAttribute('aria-pressed', 'true')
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
  await context.setOffline(true)
  await page.reload()
  await page.getByRole('button', { name: 'Circuit Kit clip', exact: true }).dblclick()
  await expect(swing).toHaveValue('70')
  await page.getByRole('button', { name: 'Open piano roll', exact: true }).click()
  await expect(page.getByRole('button', { name: 'F♯2 at beat 1.35', exact: true })).toBeAttached()
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export MIDI', exact: true }).click()
  const file = await readFile((await (await download).path())!)
  const hats = readMidiFile(file, 'Pattern').parts[0].notes.filter((note) => note.pitch === 42)
  expect(hats).toHaveLength(8)
  expect(hats[0].beat).toBeCloseTo(0.35)
  expect(hats[4].beat).toBeCloseTo(4.35)
  expect(hats[0].velocity).toBeCloseTo(41 / 127)
})

test('swing delays an offbeat in offline audio while leaving the downbeat in place', async ({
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
    const track = makeTrack('midi', 'Kit', 0)
    track.instrument = 'circuit'
    const clip = midiClip(0, track.instrument)
    clip.notes.push(
      { id: 'downbeat', pitch: 42, beat: 0, length: 0.25, velocity: 0.8 },
      { id: 'offbeat', pitch: 42, beat: 0.25, length: 0.25, velocity: 0.8 },
    )
    track.clips.push(clip)
    p.tracks.push(track)
    const render = async () => (await renderMix(p, new Map(), 48000)).getChannelData(0)
    const firstAfter = (samples: Float32Array, start: number) =>
      samples.subarray(start).findIndex((sample) => Math.abs(sample) > 1e-5) + start
    const dry = await render()
    clip.swing = 70
    const swung = await render()
    return {
      dry: firstAfter(dry, 5600),
      swing: firstAfter(swung, 5600),
      sameDownbeat: dry.subarray(0, 4400).every((sample, i) => sample === swung[i]),
    }
  })
  expect(result.dry).toBeGreaterThanOrEqual(6000)
  expect(result.dry).toBeLessThan(6025)
  expect(result.swing - result.dry).toBe(2400)
  expect(result.sameDownbeat).toBe(true)
})
