import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { readBackup } from '../../src/project/archive'

test('build, reorder and bypass an effect chain, reopen it, and download the stem', async ({
  page,
}) => {
  await page.goto('http://127.0.0.1:4174/studio/')
  const saved = page.getByText('Saved locally', { exact: true })
  await expect(saved).toBeVisible()
  await page.getByRole('button', { name: 'Effects', exact: true }).click()
  const chooser = page.getByRole('combobox', { name: 'Add effect' })
  const panel = page.getByRole('region', { name: 'Track effects' })
  await chooser.selectOption('eq')
  await chooser.selectOption('delay')
  const echo = panel.getByRole('region', { name: 'Echo' })
  await echo.getByLabel('Delay (ms)', { exact: true }).fill('100')
  await echo.getByLabel('Delay (ms)', { exact: true }).press('Enter')
  await echo.getByRole('button', { name: 'Move Echo earlier' }).click()
  await expect(panel.getByRole('heading')).toHaveText(['Echo', 'Three-band EQ'])
  await echo.getByRole('button', { name: 'Enable Echo' }).click()
  await expect(echo.getByRole('button', { name: 'Enable Echo' })).toHaveAttribute(
    'aria-pressed',
    'false',
  )
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(echo.getByRole('button', { name: 'Enable Echo' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(saved).toBeVisible()
  await page.reload()
  await expect(saved).toBeVisible()
  await page.getByRole('button', { name: 'Effects', exact: true }).click()
  await expect(panel.getByRole('heading')).toHaveText(['Echo', 'Three-band EQ'])
  await expect(echo.getByLabel('Delay (ms)', { exact: true })).toHaveValue('100')

  await page.getByRole('button', { name: 'Play arrangement' }).click()
  await expect(page.getByRole('button', { name: 'Pause playback' })).toBeVisible()
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  const stemReady = page.waitForEvent('download')
  await panel.getByRole('button', { name: 'Export stem' }).click()
  const stem = await stemReady
  expect(stem.suggestedFilename()).toBe('Night Signal — Pulse drums.wav')
  const audio = await readFile((await stem.path())!)
  expect(audio.toString('ascii', 0, 4)).toBe('RIFF')
  expect(audio.readUInt16LE(22)).toBe(2)
  expect(audio.subarray(44).some((byte) => byte !== 0)).toBe(true)
  expect(audio.length).toBeGreaterThan(44 + 4 * Math.ceil(((32 * 60) / 108) * 44100))

  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  const backupReady = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download backup', exact: true }).click()
  const backup = await readFile((await (await backupReady).path())!)
  const { project } = await readBackup(new Blob([new Uint8Array(backup)]))
  expect(project.tracks[0].effects?.map((e) => e.kind)).toEqual(['delay', 'eq'])
})

test('quantize a selected MIDI note without shifting the others and undo the edit', async ({
  page,
}) => {
  await page.goto('http://127.0.0.1:4174/studio/')
  await expect(page.getByText('Saved locally', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Piano roll', exact: true }).click()
  const lane = page.getByRole('button', { name: 'Add C4 note', exact: true })
  const bounds = (await lane.boundingBox())!
  await lane.click({ position: { x: (bounds.width * 0.8) / 16, y: 6 } })
  await expect(page.getByRole('button', { name: 'C4 at beat 1.75', exact: true })).toBeAttached()
  await expect(page.getByRole('button', { name: 'A4 at beat 1.5', exact: true })).toBeAttached()
  await page.getByLabel('Quantize grid').selectOption('1')
  await page.getByRole('button', { name: 'Quantize note', exact: true }).click()
  await expect(page.getByRole('button', { name: 'C4 at beat 2', exact: true })).toBeAttached()
  await expect(page.getByRole('button', { name: 'A4 at beat 1.5', exact: true })).toBeAttached()
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(page.getByRole('button', { name: 'C4 at beat 1.75', exact: true })).toBeAttached()
})
