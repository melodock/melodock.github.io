import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { makeTrack, newProject, uid } from '../../src/project/model'
import { submitWavExport } from '../fixtures/audio-export'

const studio = 'http://127.0.0.1:4174/studio/?demo=night-signal'

async function readyToGoOffline(page: Page) {
  await page.goto(studio)
  await expect(page.getByText('Saved locally', { exact: true })).toBeVisible()
  await expect
    .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 20000 })
    .toBe(true)
}

async function browseDemos(page: Page) {
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  await page.getByRole('button', { name: 'Browse demos', exact: true }).click()
  const catalog = page.getByRole('dialog', { name: 'Demo projects' })
  await expect(catalog.getByRole('listitem')).toHaveCount(2)
  return catalog
}

test('opens both demo choices offline and renders the original Night Signal', async ({
  page,
  context,
}) => {
  test.setTimeout(120000)
  await readyToGoOffline(page)
  await context.setOffline(true)

  let catalog = await browseDemos(page)
  const windowlight = catalog.getByRole('button', { name: 'Open Windowlight', exact: true })
  await expect(windowlight).toContainText('20 bars')
  await windowlight.click()
  await expect(page.getByRole('heading', { name: 'Windowlight', exact: true })).toBeVisible({
    timeout: 20000,
  })

  catalog = await browseDemos(page)
  const night = catalog.getByRole('button', { name: 'Open Night Signal', exact: true })
  await expect(night).toContainText('108 BPM')
  await expect(night).toContainText('8 bars')
  await night.click()
  await expect(page.getByRole('heading', { name: 'Night Signal', exact: true })).toBeVisible()
  await expect(page.locator('.status-bar')).toContainText('5 tracks')
  await expect(page.locator('.status-bar')).toContainText('8 bars')
  await expect(page.getByRole('button', { name: 'Night melody clip', exact: true })).toBeAttached()
  await page.getByRole('button', { name: 'Play arrangement' }).click()
  await expect(page.getByLabel('Bar beat sixteenth')).not.toHaveText('01.01.01')
  await page.getByRole('button', { name: 'Stop', exact: true }).click()

  const event = page.waitForEvent('download')
  await submitWavExport(page)
  const download = await event
  expect(download.suggestedFilename()).toBe('Night Signal.wav')
  const wav = await readFile((await download.path())!)
  expect(wav.subarray(0, 4).toString()).toBe('RIFF')
  expect(wav.readUInt16LE(22)).toBe(2)
  expect(wav.readUInt16LE(34)).toBe(16)
  const rate = wav.readUInt32LE(24)
  const frames = wav.readUInt32LE(40) / 4
  expect(Math.abs(frames - (rate * 8 * 4 * 60) / 108)).toBeLessThanOrEqual(1)
  let peak = 0
  let stereoDifference = 0
  for (let frame = 0; frame < frames; frame++) {
    const left = wav.readInt16LE(44 + frame * 4) / 32768
    const right = wav.readInt16LE(46 + frame * 4) / 32768
    peak = Math.max(peak, Math.abs(left), Math.abs(right))
    stereoDifference += Math.abs(left - right)
  }
  expect(peak).toBeGreaterThan(0.13)
  expect(peak).toBeLessThan(0.98)
  expect(stereoDifference).toBeGreaterThan(50)

  await page.reload()
  await expect(page.getByRole('heading', { name: 'Night Signal', exact: true })).toBeVisible()
  await expect(page.locator('.status-bar')).toContainText('8 bars')
  catalog = await browseDemos(page)
  await catalog.getByRole('button', { name: 'Local projects', exact: true }).click()
  const library = page.getByRole('dialog', { name: 'Local projects' })
  await expect(library.getByRole('button', { name: /Night Signal/ })).toHaveCount(2)
  await expect(library.getByRole('button', { name: /Windowlight/ })).toBeVisible()
})

test('local sessions with earlier demo audio still reopen and play offline', async ({
  page,
  context,
}) => {
  await readyToGoOffline(page)
  const project = newProject()
  project.name = 'Earlier demo edits'
  const track = makeTrack('audio', 'Saved textures', 0)
  track.clips = [
    'neon-relay',
    'neon-relay-sweeps',
    'amber-hours',
    'amber-hours-tape-room',
    'over-the-pines',
    'over-the-pines-open-air',
  ].map((name, index) => ({
    kind: 'audio',
    id: uid(),
    name,
    asset: 'demo/library/' + name,
    start: index,
    offset: 0,
    seconds: 0.4,
  }))
  project.tracks = [track]
  await page.evaluate(
    (previous) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('melodock-studio')
        request.onsuccess = () => {
          const db = request.result
          const tx = db.transaction('projects', 'readwrite')
          tx.objectStore('projects').put({ project: previous, modified: 1 }, previous.id)
          tx.oncomplete = () => {
            db.close()
            resolve()
          }
          tx.onabort = () => {
            db.close()
            reject(tx.error)
          }
        }
        request.onerror = () => reject(request.error)
      }),
    project,
  )

  await context.setOffline(true)
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  await page.getByRole('button', { name: /Earlier demo edits.*108 BPM/ }).click()
  await expect(page.getByRole('heading', { name: project.name, exact: true })).toBeVisible()
  for (const clip of track.clips)
    await expect(
      page.getByRole('button', { name: clip.name + ' clip', exact: true }),
    ).toBeAttached()
  await page.getByRole('button', { name: 'Play arrangement' }).click()
  await expect(page.getByLabel('Bar beat sixteenth')).not.toHaveText('01.01.01')
})
