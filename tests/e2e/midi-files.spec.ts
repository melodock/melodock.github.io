import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { readMidiFile } from '../../src/midi/file'
import { smf, twoPartMidi } from '../fixtures/midi'

const studio = 'http://127.0.0.1:4174/studio/?demo=night-signal'
const file = { name: 'Arrangement.mid', mimeType: 'audio/midi', buffer: Buffer.from(twoPartMidi) }

async function newSession(page: Page) {
  await page.goto(studio)
  const saved = page.getByText('Saved locally', { exact: true })
  await expect(saved).toBeVisible()
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  await page.getByRole('button', { name: 'New session' }).click()
  await expect(saved).toBeVisible()
}

async function downloadMidi(page: Page, action: string, name: string) {
  const file = page.waitForEvent('download')
  await page.getByRole('button', { name: action, exact: true }).click()
  const download = await file
  expect(download.suggestedFilename()).toBe(name + '.mid')
  return readMidiFile(await readFile((await download.path())!), name)
}

test('imports through the picker, undoes and restores all tracks, and exports MIDI offline', async ({
  page,
  context,
}) => {
  await newSession(page)
  await page.getByRole('button', { name: 'Add track', exact: true }).first().click()
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: /Import MIDI Open/ }).click()
  await (await chooser).setFiles(file)
  const keys = page.getByRole('button', { name: 'Keys clip', exact: true })
  const lead = page.getByRole('button', { name: 'Lead clip', exact: true })
  await expect(keys).toBeVisible()
  await expect(lead).toBeVisible()
  await expect(page.getByLabel('BPM', { exact: true })).toHaveValue('96')
  await expect(page.getByText('Playback uses the session tempo.', { exact: false })).toBeVisible()
  await expect(page.getByRole('button', { name: 'C4 at beat 1.5', exact: true })).toBeAttached()

  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(keys).toHaveCount(0)
  await expect(lead).toHaveCount(0)
  await expect(page.getByLabel('BPM', { exact: true })).toHaveValue('108')
  await page.getByRole('button', { name: 'Redo', exact: true }).click()
  await expect(keys).toHaveCount(1)
  await expect(lead).toHaveCount(1)
  await expect(page.getByText('Saved locally', { exact: true })).toBeVisible()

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
  await expect(lead).toBeVisible()
  await page.getByRole('button', { name: 'Play arrangement', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Pause playback', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Stop', exact: true }).click()

  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  const full = await downloadMidi(page, 'Export MIDI', 'Untitled session')
  expect(full.bpm).toBe(96)
  expect(full.parts.map(({ name, channel, program }) => [name, channel, program])).toEqual([
    ['Keys', 0, 4],
    ['Lead', 2, 80],
  ])
  expect(full.parts[0].notes[0]).toEqual({ pitch: 60, beat: 0.5, length: 0.5, velocity: 100 / 127 })
  await lead.click()
  await page.getByRole('button', { name: 'Inspector', exact: true }).click()
  const track = await downloadMidi(page, 'Export track MIDI', 'Lead')
  expect(track.parts).toHaveLength(1)
  expect(track.parts[0].notes[0]).toEqual({ pitch: 67, beat: 0, length: 1, velocity: 80 / 127 })
})

test('rejects a broken batch and drops a single-channel MIDI clip into an existing instrument lane', async ({
  page,
}) => {
  await newSession(page)
  const music = page.getByLabel('MIDI files', { exact: true })
  await music.setInputFiles([
    file,
    { name: 'Broken.mid', mimeType: 'audio/midi', buffer: Buffer.from([77, 84, 104, 100]) },
  ])
  await expect(page.getByRole('alert')).toContainText('Could not import “Broken.mid”')
  await expect(page.getByText('0 tracks', { exact: true })).toBeVisible()
  await music.setInputFiles(file)
  await expect(page.getByRole('button', { name: 'Keys clip', exact: true })).toBeAttached()
  await expect(page.getByText('2 tracks', { exact: true })).toBeVisible()
  await expect(page.getByText('Saved locally', { exact: true })).toBeVisible()
  const one = smf(0, [[0, 0x90, 127, 92, 0x83, 0x60, 0x80, 127, 0, 0, 0xff, 0x2f, 0]])

  const keysTrack = page.getByRole('button', { name: /Keys Instrument/ }).locator('xpath=../..')
  const lane = keysTrack.locator('[data-track]')
  await lane.evaluate(
    (node, bytes) => {
      const rect = node.getBoundingClientRect()
      const transfer = new DataTransfer()
      transfer.items.add(new File([Uint8Array.from(bytes)], 'Dropped.midi'))
      node.dispatchEvent(
        new DragEvent('drop', {
          bubbles: true,
          cancelable: true,
          dataTransfer: transfer,
          clientX: rect.left + 100,
          clientY: rect.top + 10,
        }),
      )
    },
    [...one],
  )
  const added = lane.getByRole('button', { name: 'Dropped clip', exact: true })
  await expect(added).toBeAttached()
  await expect(page.getByRole('button', { name: 'G9 at beat 1', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Raise octave', exact: true })).toBeDisabled()
  await expect(page.getByText('2 tracks', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Inspector', exact: true }).click()
  expect(Number(await page.getByLabel('Start beat', { exact: true }).inputValue())).toBeGreaterThan(
    1,
  )
  await expect(page.getByLabel('BPM', { exact: true })).toHaveValue('96')
})
