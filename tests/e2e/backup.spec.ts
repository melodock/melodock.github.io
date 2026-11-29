import { expect, test, type Page } from '@playwright/test'
import { submitWavExport } from '../fixtures/audio-export'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { readBackup, writeBackup } from '../../src/project/archive'

const studio = 'http://127.0.0.1:4174/studio/?demo=night-signal'
async function saved(page: Page) {
  await expect(page.getByText('Saved locally', { exact: true })).toBeVisible()
}
async function downloaded(page: Page, button: string, path: string) {
  const event = page.waitForEvent('download')
  if (button === 'Export WAV') await submitWavExport(page)
  else await page.getByRole('button', { name: button, exact: true }).click()
  const download = await event
  expect(download.suggestedFilename()).toBe(path)
  return readFile((await download.path())!)
}
async function restore(page: Page, data: Buffer) {
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Restore backup', exact: true }).click()
  await (
    await chooser
  ).setFiles({ name: 'project.melodock', mimeType: 'application/octet-stream', buffer: data })
}

test('editable archive travels to another profile with original media and an equivalent mix', async ({
  page,
  browser,
}) => {
  await page.goto(studio)
  await saved(page)
  await page.getByLabel('Audio files').setInputFiles(resolve('public/demo/drums.wav'))
  await expect(page.getByRole('button', { name: 'drums clip', exact: true })).toBeAttached()
  await page.getByRole('button', { name: 'Mute Velvet keys', exact: true }).click()
  await page.getByLabel('BPM', { exact: true }).fill('124')
  await page.getByLabel('BPM', { exact: true }).press('Enter')
  await saved(page)
  const before = await downloaded(page, 'Export WAV', 'Night Signal.wav')
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Export project' })).toBeVisible()
  const backup = await downloaded(page, 'Download backup', 'Night Signal.melodock')
  const { project, assets } = await readBackup(new Blob([new Uint8Array(backup)]))
  expect(assets.size).toBe(5)
  expect(project.tracks.find((track) => track.name === 'Velvet keys')?.mute).toBe(true)
  expect(assets.get('demo/drums')).toBeDefined()

  const profile = await browser.newContext()
  try {
    const destination = await profile.newPage()
    await destination.goto(studio)
    await saved(destination)
    await destination.evaluate(async () => {
      await navigator.serviceWorker.ready
      if (!navigator.serviceWorker.controller) {
        await new Promise<void>((done) =>
          navigator.serviceWorker.addEventListener('controllerchange', () => done(), {
            once: true,
          }),
        )
      }
    })
    await profile.setOffline(true)
    await restore(destination, backup)
    await expect(
      destination.getByRole('button', { name: 'drums clip', exact: true }),
    ).toBeAttached()
    await saved(destination)
    await destination.reload()
    await expect(destination.getByLabel('BPM', { exact: true })).toHaveValue('124')
    await expect(
      destination.getByRole('button', { name: 'Mute Velvet keys', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true')
    await expect(destination.getByRole('button', { name: 'Night melody clip' })).toBeAttached()
    await saved(destination)
    const after = await downloaded(destination, 'Export WAV', 'Night Signal.wav')
    expect(after.length).toBe(before.length)
    expect(after.subarray(0, 44)).toEqual(before.subarray(0, 44))
    let maxPcmDifference = 0
    for (let i = 44; i < before.length; i += 2) {
      maxPcmDifference = Math.max(
        maxPcmDifference,
        Math.abs(after.readInt16LE(i) - before.readInt16LE(i)),
      )
    }
    // Browser DSP can round individual samples differently across render contexts.
    expect(maxPcmDifference).toBeLessThanOrEqual(1)

    await destination.getByRole('button', { name: 'Projects', exact: true }).click()
    const copy = await downloaded(destination, 'Download backup', 'Night Signal.melodock')
    const reexported = await readBackup(new Blob([new Uint8Array(copy)]))
    expect(reexported.project.id).not.toBe(project.id)
    expect(reexported.assets.size).toBe(assets.size)
    const restoredSources = Array.from(reexported.assets)
    let index = 0
    for (const [id, original] of assets) {
      const [restoredId, restored] = restoredSources[index++]
      expect(restoredId).not.toBe(id)
      expect(restored.type).toBe(original.type)
      expect(
        Buffer.from(await restored.arrayBuffer()).equals(Buffer.from(await original.arrayBuffer())),
      ).toBe(true)
      for (const track of reexported.project.tracks) {
        for (const clip of track.clips) {
          if (clip.kind === 'audio' && clip.asset === restoredId) clip.asset = id
        }
      }
    }
    expect({ ...reexported.project, id: project.id }).toEqual(project)
    await destination.getByRole('button', { name: 'Open Loop Launcher', exact: true }).click()
    const scene = destination.getByRole('button', { name: 'Launch scene Intro', exact: true })
    await scene.click()
    await expect(scene).toContainText('Playing')
    await destination.getByRole('button', { name: 'Arrangement', exact: true }).click()
    await destination.getByRole('button', { name: 'Projects', exact: true }).click()
    await expect(destination.getByRole('button', { name: /Night Signal.*108 BPM/ })).toBeVisible()
    await expect(destination.getByRole('button', { name: /Night Signal.*124 BPM/ })).toBeVisible()
  } finally {
    await profile.close()
  }
})

test('backs up and restores an empty session from Export', async ({ page }) => {
  await page.goto(studio)
  await saved(page)
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  await page.getByRole('button', { name: 'New session', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Untitled session' })).toBeVisible()
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Export WAV', exact: true })).toBeDisabled()
  const backup = await downloaded(page, 'Download backup', 'Untitled session.melodock')
  const { project, assets } = await readBackup(new Blob([new Uint8Array(backup)]))
  expect(project.tracks).toHaveLength(0)
  expect(assets.size).toBe(0)
  await restore(page, backup)
  await saved(page)
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  await expect(page.getByRole('button', { name: /Untitled session.*0 tracks/ })).toHaveCount(2)
})

test('unreadable backup source preserves the active project and the local library', async ({
  page,
}) => {
  await page.goto(studio)
  await saved(page)
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  const data = await downloaded(page, 'Download backup', 'Night Signal.melodock')
  const { project } = await readBackup(new Blob([new Uint8Array(data)]))
  project.name = 'Broken copy'
  const broken = await writeBackup(project, async () => new Blob(['this is not audio']))
  await restore(page, Buffer.from(await broken.arrayBuffer()))
  await expect(page.getByRole('alert')).toContainText('could not decode')
  await expect(page.getByRole('heading', { name: 'Night Signal' })).toBeVisible()
  await page.reload()
  await saved(page)
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  await expect(page.getByRole('button', { name: /Broken copy/ })).toHaveCount(0)
})
