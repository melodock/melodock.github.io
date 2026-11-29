import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { readKitArchive } from '../../src/project/archive'
import { submitWavExport } from '../fixtures/audio-export'

test('the new default demo plays and renders with its original instruments offline', async ({
  page,
  context,
}) => {
  test.setTimeout(90000)
  await page.goto('http://127.0.0.1:4174/studio/')
  const saved = page.getByText('Saved locally', { exact: true })
  await expect(saved).toBeVisible({ timeout: 25000 })
  await expect(page.getByRole('heading', { name: 'Windowlight', exact: true })).toBeVisible()
  await expect(page.getByLabel('BPM', { exact: true })).toHaveValue('76')

  await page.getByRole('button', { name: 'Markers', exact: true }).click()
  const markers = page.getByRole('dialog', { name: 'Timeline markers' })
  await expect(markers.getByRole('button', { name: 'Go to Tape break', exact: true })).toBeVisible()
  await markers.getByRole('button', { name: 'Close dialog', exact: true }).click()
  await page.getByRole('button', { name: 'Effects for Upright bass', exact: true }).click()
  const effects = page.getByRole('region', { name: 'Track effects', exact: true })
  await effects.getByRole('button', { name: 'Compressor', exact: true }).click()
  await expect(effects.getByLabel('Sidechain source').locator('option:checked')).toHaveText(
    'Soft kick',
  )

  await expect
    .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), {
      timeout: 25000,
    })
    .toBe(true)
  await context.setOffline(true)
  await page.reload()
  await expect(saved).toBeVisible({ timeout: 25000 })
  await page.getByRole('button', { name: 'Play arrangement', exact: true }).click()
  const pause = page.getByRole('button', { name: 'Pause playback', exact: true })
  await expect(pause).toBeVisible({ timeout: 15000 })
  await expect(page.getByLabel('Bar beat sixteenth')).not.toHaveText('01.01.01')
  await pause.click()

  const ready = page.waitForEvent('download')
  await submitWavExport(page)
  const file = await ready
  expect(file.suggestedFilename()).toBe('Windowlight.wav')
  const data = await readFile((await file.path())!)
  expect(data.toString('ascii', 0, 4)).toBe('RIFF')
  expect(data.readUInt16LE(22)).toBe(2)
  const rate = data.readUInt32LE(24)
  expect(data.readUInt32LE(40) / (rate * data.readUInt16LE(32))).toBeCloseTo(64, 0)
  let peak = 0
  for (let frame = rate * 8; frame < rate * 13; frame++) {
    peak = Math.max(peak, Math.abs(data.readInt16LE(44 + frame * 4)))
  }
  expect(peak).toBeGreaterThan(0.25 * 32768)
  expect(peak).toBeLessThan(0.85 * 32768)

  await page.getByRole('button', { name: 'Resampled chords clip', exact: true }).dblclick()
  await page.getByRole('button', { name: 'Kits', exact: true }).click()
  const kits = page.getByRole('dialog', { name: 'Sampler kits' })
  await kits.getByLabel('New kit name').fill('Windowlight chops')
  await kits.getByRole('button', { name: 'Save kit', exact: true }).click()
  await expect(kits.getByRole('status')).toHaveText('Kit saved.')
  const kitDownload = page.waitForEvent('download')
  await kits.getByRole('button', { name: 'Download Windowlight chops', exact: true }).click()
  const kitFile = await kitDownload
  const kitBytes = await readFile((await kitFile.path())!)
  const { kit, assets } = await readKitArchive(new Blob([new Uint8Array(kitBytes)]))
  expect(assets.size).toBe(1)
  expect(kit.pads).toMatchObject([
    { name: 'Fm chord', tuneCents: -8 },
    { name: 'D♭ chord', tuneSemitones: 12 },
  ])
})
