import { expect, test, type Page } from '@playwright/test'
import { submitWavExport } from '../fixtures/audio-export'
import { readFile } from 'node:fs/promises'
import { wav } from '../../src/audio/pcm'
import { readKitArchive, writeKitArchive } from '../../src/project/archive'

const origin = 'http://127.0.0.1:4174'
const saved = (page: Page) => page.getByText('Saved locally', { exact: true })
const projects = (page: Page) => page.getByRole('button', { name: 'Projects', exact: true })

async function addSampler(page: Page) {
  await page.getByRole('button', { name: 'Add track', exact: true }).first().click()
  await page.getByRole('button', { name: /Sampler Play and sequence/ }).click()
}

async function openKits(page: Page) {
  await page.getByRole('button', { name: 'Kits', exact: true }).click()
  return page.getByRole('dialog', { name: 'Sampler kits' })
}

async function assign(page: Page, slot: string, name: string, value = 0.32) {
  await page.getByRole('button', { name: 'Load sample on ' + slot, exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Sampler pads' })
  await dialog.getByLabel('Sample audio file').setInputFiles({
    name,
    mimeType: 'audio/wav',
    buffer: Buffer.from(
      wav([new Float32Array(12000).fill(value), new Float32Array(12000).fill(0.08)], 48000),
    ),
  })
  await expect(dialog.getByRole('button', { name: slot + ' pad', exact: true })).toContainText(name)
  return dialog
}

async function audioCount(page: Page) {
  return page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const open = indexedDB.open('melodock-studio')
        open.onsuccess = () => {
          const db = open.result
          const count = db.transaction('assets').objectStore('assets').count()
          count.onsuccess = () => {
            db.close()
            resolve(count.result)
          }
          count.onerror = () => {
            db.close()
            reject(count.error)
          }
        }
        open.onerror = () => reject(open.error)
      }),
  )
}

test('reuses a named kit offline after deleting its source session and retains shared audio', async ({
  page,
  context,
}) => {
  await page.goto(origin)
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('melodock-studio', 2)
        request.onupgradeneeded = () => {
          const db = request.result
          db.createObjectStore('assets')
          db.createObjectStore('assetSizes')
          db.createObjectStore('projects').put(
            {
              project: {
                version: 1,
                id: 'source',
                name: 'Source session',
                bpm: 108,
                master: 0.85,
                tracks: [],
              },
              modified: 1,
            },
            'source',
          )
          db.createObjectStore('settings').put('source', 'active')
        }
        request.onsuccess = () => {
          request.result.close()
          resolve()
        }
        request.onerror = () => reject(request.error)
      }),
  )
  await page.goto(origin + '/studio/?demo=night-signal')
  await expect(page.getByRole('heading', { name: 'Source session' })).toBeVisible()
  await addSampler(page)
  const samples = await assign(page, 'Kick', 'Original kick.wav')
  for (const [label, value] of [
    ['Start (s)', '0.05'],
    ['End (s)', '0.18'],
    ['Gain (dB)', '-6'],
  ]) {
    const field = samples.getByLabel(label, { exact: true })
    await field.fill(value)
    await field.press('Enter')
  }
  await samples.getByRole('button', { name: 'Close dialog' }).click()
  await assign(page, 'Snare', 'Original snare.wav')
  await samples.getByRole('button', { name: 'Close dialog' }).click()
  let kits = await openKits(page)
  await kits.getByLabel('New kit name').fill('Studio Taps')
  await kits.getByRole('button', { name: 'Save kit', exact: true }).click()
  await expect(kits.getByRole('status')).toHaveText('Kit saved.')
  await kits.getByLabel('New kit name').fill('studio taps')
  await kits.getByRole('button', { name: 'Save kit', exact: true }).click()
  await expect(kits.getByRole('alert')).toContainText('already saved')
  await kits.getByRole('button', { name: 'Rename Studio Taps', exact: true }).click()
  await kits.getByLabel('Rename kit', { exact: true }).fill('Pocket kit')
  await kits.getByRole('button', { name: 'Rename', exact: true }).click()
  await expect(kits.getByRole('button', { name: 'Use Pocket kit', exact: true })).toBeVisible()
  await kits.getByRole('button', { name: 'Close dialog' }).click()

  // Later edits to the sampler don't change the saved preset.
  await page.getByRole('button', { name: 'Samples', exact: true }).click()
  const gain = samples.getByLabel('Gain (dB)', { exact: true })
  await gain.fill('-12')
  await gain.press('Enter')
  await samples.getByRole('button', { name: 'Close dialog' }).click()
  await expect(saved(page)).toBeVisible()
  await projects(page).click()
  await page.getByRole('button', { name: 'New session', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Untitled session' })).toBeVisible()
  await addSampler(page)
  await assign(page, 'Kick', 'Temporary.wav')
  await samples.getByRole('button', { name: 'Close dialog' }).click()
  await page.getByRole('button', { name: 'Kick step 1', exact: true }).click()
  const clap = page.getByRole('button', { name: 'Clap step 3', exact: true })
  await clap.click()
  await expect(saved(page)).toBeVisible()
  expect(await audioCount(page)).toBe(3)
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
  await projects(page).click()
  await page.getByRole('button', { name: 'Manage storage', exact: true }).click()
  const storage = page.getByRole('dialog', { name: 'Local storage' })
  await expect(storage.getByText('Sampler kit audio', { exact: true })).toBeVisible()
  await storage.getByRole('button', { name: 'Delete Source session', exact: true }).click()
  await storage.getByRole('button', { name: 'Delete permanently', exact: true }).click()
  await expect(storage.getByRole('status')).toHaveText('Session removed.')
  expect(await audioCount(page)).toBe(3)
  await storage.getByRole('button', { name: 'Close dialog' }).click()
  await page.reload()
  await expect(saved(page)).toBeVisible()
  await page.getByRole('button', { name: 'Sampler clip', exact: true }).dblclick()

  kits = await openKits(page)
  await kits.getByRole('button', { name: 'Use Pocket kit', exact: true }).click()
  await expect(kits).toBeHidden()
  const kick = page.getByRole('button', { name: 'Play Kick', exact: true })
  await expect(kick).toHaveAttribute('title', 'Original kick.wav')
  await expect(clap).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(kick).toHaveAttribute('title', 'Temporary.wav')
  await page.getByRole('button', { name: 'Redo', exact: true }).click()
  await expect(kick).toHaveAttribute('title', 'Original kick.wav')
  await expect(saved(page)).toBeVisible()
  kits = await openKits(page)
  await kits.getByRole('button', { name: 'Delete Pocket kit', exact: true }).click()
  await kits.getByRole('button', { name: 'Delete kit', exact: true }).click()
  await expect(kits.getByText('No saved kits.', { exact: true })).toBeVisible()
  expect(await audioCount(page)).toBe(3)
  await kits.getByRole('button', { name: 'Close dialog' }).click()
  await page.reload()
  await expect(saved(page)).toBeVisible()
  await page.getByRole('button', { name: 'Sampler clip', exact: true }).dblclick()
  await expect(kick).toHaveAttribute('title', 'Original kick.wav')
  await expect(page.getByRole('button', { name: 'Play Snare', exact: true })).toHaveAttribute(
    'title',
    'Original snare.wav',
  )
  await expect(clap).toHaveAttribute('aria-pressed', 'true')
  const wavDownload = page.waitForEvent('download')
  await submitWavExport(page)
  const mix = await readFile((await (await wavDownload).path())!)
  const rate = mix.readUInt32LE(24)
  const left = (seconds: number) => mix.readInt16LE(44 + Math.round(seconds * rate) * 4) / 32767
  expect(left(0.02)).toBeCloseTo((0.32 * 10 ** (-6 / 20) * 0.8 * 0.85 * 100) / 127, 3)
  expect(left(0.15)).toBe(0)
})

test('keeps a kit load valid when its only saved owner is deleted during decoding', async ({
  page,
  context,
}) => {
  await page.goto(origin + '/studio/?demo=night-signal')
  await expect(saved(page)).toBeVisible()
  await projects(page).click()
  await page.getByRole('button', { name: 'New session', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Untitled session' })).toBeVisible()
  await addSampler(page)
  const pads = await assign(page, 'Kick', 'Shared kick.wav')
  await pads.getByRole('button', { name: 'Close dialog' }).click()
  let kits = await openKits(page)
  await kits.getByLabel('New kit name').fill('Original title')
  await kits.getByRole('button', { name: 'Save kit', exact: true }).click()
  await expect(kits.getByRole('status')).toHaveText('Kit saved.')
  await kits.getByRole('button', { name: 'Close dialog' }).click()
  await projects(page).click()
  await page.getByRole('button', { name: 'Browse demos', exact: true }).click()
  await page.getByRole('button', { name: 'Open Windowlight', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Windowlight' })).toBeVisible({ timeout: 20000 })
  // Opening a clip outside the demo's stored loop in the other tab would edit the session.
  await page.getByRole('button', { name: 'Clear loop range', exact: true }).click()
  await addSampler(page)
  await expect(saved(page)).toBeVisible()
  await projects(page).click()
  await page.getByRole('button', { name: 'Manage storage', exact: true }).click()
  const storage = page.getByRole('dialog', { name: 'Local storage' })
  await storage.getByRole('button', { name: 'Delete Untitled session', exact: true }).click()
  await storage.getByRole('button', { name: 'Delete permanently', exact: true }).click()
  await expect(storage.getByRole('status')).toHaveText('Session removed.')
  await storage.getByRole('button', { name: 'Close dialog' }).click()
  await page
    .getByRole('dialog', { name: 'Local projects' })
    .getByRole('button', { name: 'Close dialog' })
    .click()

  kits = await openKits(page)
  await expect(kits.getByRole('button', { name: 'Use Original title', exact: true })).toBeVisible()
  const other = await context.newPage()
  try {
    await other.goto(origin + '/studio/?demo=night-signal')
    await other.getByRole('button', { name: 'Sampler clip', exact: true }).dblclick()
    const remote = await openKits(other)
    await remote.getByRole('button', { name: 'Rename Original title', exact: true }).click()
    await remote.getByLabel('Rename kit', { exact: true }).fill('Renamed kit')
    await remote.getByRole('button', { name: 'Rename', exact: true }).click()
    await expect(remote.getByRole('button', { name: 'Use Renamed kit', exact: true })).toBeVisible()
    await kits.getByRole('button', { name: 'Use Original title', exact: true }).click()
    await expect(kits.getByRole('alert')).toContainText('changed in another tab')
    await kits.getByRole('button', { name: 'Close dialog' }).click()
    kits = await openKits(page)
    await page.evaluate(() => {
      const decode = AudioContext.prototype.decodeAudioData
      const gate = new Promise<void>((resolve) =>
        document.addEventListener('release-kit-decode', () => resolve(), { once: true }),
      )
      AudioContext.prototype.decodeAudioData = async function (bytes: ArrayBuffer) {
        document.documentElement.dataset.kitDecode = 'waiting'
        await gate
        return decode.call(this, bytes)
      }
    })
    await kits.getByRole('button', { name: 'Use Renamed kit', exact: true }).click()
    await expect(page.locator('html')).toHaveAttribute('data-kit-decode', 'waiting')
    await remote.getByRole('button', { name: 'Delete Renamed kit', exact: true }).click()
    await remote.getByRole('button', { name: 'Delete kit', exact: true }).click()
    await expect(remote.getByText('No saved kits.', { exact: true })).toBeVisible()
    expect(await audioCount(other)).toBe(0)
    await page.evaluate(() => document.dispatchEvent(new Event('release-kit-decode')))
    await expect(page.getByRole('button', { name: 'Play Kick', exact: true })).toHaveAttribute(
      'title',
      'Shared kick.wav',
    )
    await expect(saved(page)).toBeVisible()
    expect(await audioCount(page)).toBe(1)
  } finally {
    await other.close()
  }
  await page.reload()
  await page.getByRole('button', { name: 'Sampler clip', exact: true }).dblclick()
  await expect(page.getByRole('button', { name: 'Play Kick', exact: true })).toHaveAttribute(
    'title',
    'Shared kick.wav',
  )
})

test('moves a kit file between profiles offline and imports separate copies safely', async ({
  page,
  browser,
}) => {
  await page.goto(origin + '/studio/?demo=night-signal')
  await expect(saved(page)).toBeVisible()
  await projects(page).click()
  await page.getByRole('button', { name: 'New session', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Untitled session' })).toBeVisible()
  await addSampler(page)
  const pads = await assign(page, 'Kick', 'Portable kick.wav')
  await expect(pads.getByLabel('Pitch (semitones)', { exact: true })).toHaveValue('0')
  await expect(pads.getByLabel('Fine (cents)', { exact: true })).toHaveValue('0')
  for (const [label, value] of [
    ['Start (s)', '0.04'],
    ['End (s)', '0.17'],
    ['Gain (dB)', '-6'],
    ['Pitch (semitones)', '12'],
    ['Fine (cents)', '50'],
  ]) {
    const field = pads.getByLabel(label, { exact: true })
    await field.fill(value)
    await field.press('Enter')
  }
  await expect(pads.locator('.sampler-duration dd')).toHaveText('0.0631 s')
  await pads.getByRole('button', { name: 'Close dialog' }).click()
  const kits = await openKits(page)
  await kits.getByLabel('New kit name').fill('Transfer kit')
  await kits.getByRole('button', { name: 'Save kit', exact: true }).click()
  const firstDownload = page.waitForEvent('download')
  await kits.getByRole('button', { name: 'Download Transfer kit', exact: true }).click()
  const file = await firstDownload
  expect(file.suggestedFilename()).toBe('Transfer kit.melokit')
  const bytes = await readFile((await file.path())!)
  const original = await readKitArchive(new Blob([new Uint8Array(bytes)]))
  const sourcePad = original.kit.pads[0]
  expect(sourcePad.tuneSemitones).toBe(12)
  expect(sourcePad.tuneCents).toBe(50)
  const originalAudio = original.assets.get(sourcePad.asset)!
  const invalid = await writeKitArchive(
    { ...original.kit, pads: [{ ...sourcePad, seconds: 10 }] },
    async () => originalAudio,
  )

  const profile = await browser.newContext()
  try {
    const target = await profile.newPage()
    await target.goto(origin + '/studio/?demo=night-signal')
    await expect(saved(target)).toBeVisible()
    await projects(target).click()
    await target.getByRole('button', { name: 'New session', exact: true }).click()
    await expect(target.getByRole('heading', { name: 'Untitled session' })).toBeVisible()
    await addSampler(target)
    await target.evaluate(async () => {
      await navigator.serviceWorker.ready
      if (!navigator.serviceWorker.controller)
        await new Promise<void>((done) =>
          navigator.serviceWorker.addEventListener('controllerchange', () => done(), {
            once: true,
          }),
        )
    })
    await profile.setOffline(true)
    const library = await openKits(target)
    const input = library.getByLabel('Sampler kit file', { exact: true })
    const payload = {
      name: 'Transfer kit.melokit',
      mimeType: 'application/octet-stream',
      buffer: bytes,
    }
    await input.setInputFiles({ ...payload, buffer: Buffer.from(await invalid.arrayBuffer()) })
    await expect(library.getByRole('alert')).toContainText('extends beyond its audio source')
    await expect(library.getByText('No saved kits.', { exact: true })).toBeVisible()
    expect(await audioCount(target)).toBe(0)

    const chooser = target.waitForEvent('filechooser')
    await library.getByRole('button', { name: 'Import kit', exact: true }).click()
    await (await chooser).setFiles(payload)
    await expect(library.getByRole('status')).toHaveText('Imported Transfer kit.')
    await input.setInputFiles(payload)
    await expect(library.getByRole('status')).toHaveText('Imported Transfer kit (2).')
    expect(await audioCount(target)).toBe(2)
    const secondDownload = target.waitForEvent('download')
    await library.getByRole('button', { name: 'Download Transfer kit (2)', exact: true }).click()
    const copy = await readFile((await (await secondDownload).path())!)
    const restored = await readKitArchive(new Blob([new Uint8Array(copy)]))
    const copyPad = restored.kit.pads[0]
    expect(restored.kit.name).toBe('Transfer kit (2)')
    expect(copyPad.asset).not.toBe(sourcePad.asset)
    expect({ ...copyPad, asset: sourcePad.asset }).toEqual(sourcePad)
    expect(await restored.assets.get(copyPad.asset)?.arrayBuffer()).toEqual(
      await originalAudio.arrayBuffer(),
    )
    await library.getByRole('button', { name: 'Use Transfer kit (2)', exact: true }).click()
    await expect(library).toBeHidden()
    await target.getByRole('button', { name: 'Kick step 1', exact: true }).click()
    await expect(saved(target)).toBeVisible()
    await target.reload()
    await expect(saved(target)).toBeVisible()
    await target.getByRole('button', { name: 'Sampler clip', exact: true }).dblclick()
    await target.getByRole('button', { name: 'Samples', exact: true }).click()
    const restoredPads = target.getByRole('dialog', { name: 'Sampler pads' })
    await expect(restoredPads.getByLabel('Pitch (semitones)', { exact: true })).toHaveValue('12')
    await expect(restoredPads.getByLabel('Fine (cents)', { exact: true })).toHaveValue('50')
    await expect(restoredPads.locator('.sampler-duration dd')).toHaveText('0.0631 s')
    await restoredPads.getByRole('button', { name: 'Close dialog' }).click()
    const output = target.waitForEvent('download')
    await submitWavExport(target)
    const mix = await readFile((await (await output).path())!)
    const rate = mix.readUInt32LE(24)
    const left = (seconds: number) => mix.readInt16LE(44 + Math.round(seconds * rate) * 4) / 32767
    expect(left(0.02)).toBeCloseTo((0.32 * 10 ** (-6 / 20) * 0.8 * 0.85 * 100) / 127, 3)
    expect(left(0.08)).toBe(0)
  } finally {
    await profile.close()
  }
})
