import { expect, test, type Page } from '@playwright/test'
import { submitWavExport } from '../fixtures/audio-export'
import { readFile } from 'node:fs/promises'

const studio = 'http://127.0.0.1:4174/studio/?demo=night-signal'
const dev = 'http://127.0.0.1:4173'

async function browseStarters(page: Page) {
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  await page.getByRole('button', { name: 'Browse starters', exact: true }).click()
  const starters = page.getByRole('dialog', { name: 'Project starters' })
  await expect(starters).toBeVisible()
  return starters
}

test('keeps the current project when a starter needs an unavailable bank', async ({ page }) => {
  // The development entry has no service worker, so the failure applies in every browser.
  await page.route(`${dev}/instruments/*.wav`, (route) => route.fulfill({ status: 503 }))
  await page.goto(dev + '/studio/?demo=night-signal')
  await expect(page.getByText('Saved locally', { exact: true })).toBeVisible()
  const starters = await browseStarters(page)
  await expect(starters.getByRole('listitem')).toHaveCount(8)
  await starters.getByRole('button', { name: 'Create Garage Run' }).click()
  await expect(page.getByText(/Open it online to make it available offline/)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Night Signal', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  await expect(
    page
      .getByRole('dialog', { name: 'Local projects' })
      .getByRole('button', { name: /Garage Run/ }),
  ).toHaveCount(0)
})

test('creates, edits and exports a starter offline and reopens a cached recorded starter', async ({
  page,
  context,
}) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto(studio)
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
  await context.setOffline(true)
  const starters = await browseStarters(page)
  await starters.getByRole('button', { name: 'Create Midnight Tape' }).click()
  const name = page.getByRole('heading', { name: 'Midnight Tape', exact: true })
  await expect(name).toBeVisible()
  await expect(saved).toBeVisible()
  await expect(page.getByLabel('BPM', { exact: true })).toHaveValue('78')
  const phrase = page.getByRole('button', { name: 'Soft keys · A clip' })
  await phrase.dblclick()
  const notes = page.locator('.piano-grid .note')
  const before = await notes.count()
  await page.getByRole('button', { name: 'Add C4 note', exact: true }).press('Enter')
  await expect(notes).toHaveCount(before + 1)
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(notes).toHaveCount(before)
  await page.getByRole('button', { name: 'Redo', exact: true }).click()
  await expect(saved).toBeVisible()
  await page.reload()
  await expect(name).toBeVisible()
  await phrase.dblclick()
  await expect(notes).toHaveCount(before + 1)
  const exported = page.waitForEvent('download')
  await submitWavExport(page)
  const wav = await readFile((await (await exported).path())!)
  expect(wav.toString('ascii', 0, 4)).toBe('RIFF')
  expect(wav.subarray(44, 10000).some(Boolean)).toBe(true)
  await context.setOffline(false)
  await browseStarters(page)
  await starters.getByRole('button', { name: 'Create Garage Run' }).click()
  await expect(page.getByRole('heading', { name: 'Garage Run', exact: true })).toBeVisible()
  await expect(saved).toBeVisible()
  const cachedBanks = await page.evaluate(() =>
    Promise.all(
      ['garage-kit.flac', 'picked-electric-bass.wav', 'clean-electric-guitar.wav'].map(
        async (file) =>
          Boolean(await caches.match(new URL(`../instruments/${file}`, location.href))),
      ),
    ),
  )
  expect(cachedBanks).toEqual([true, true, true])
  await page.getByRole('button', { name: 'Play arrangement' }).click()
  await expect(page.getByLabel('Bar beat sixteenth')).not.toHaveText('01.01.01')
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Garage Run', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Play arrangement' }).click()
  await expect(page.getByLabel('Bar beat sixteenth')).not.toHaveText('01.01.01')
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  const menu = page.getByRole('dialog', { name: 'Local projects' })
  await expect(menu.getByRole('button', { name: /Night Signal/ })).toBeVisible()
  await expect(menu.getByRole('button', { name: /Midnight Tape/ })).toBeVisible()
  expect(errors).toEqual([])
})

test('renders every starter as a distinct four-bar mix with both phrases audible', async ({
  page,
}) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const audioPath = '/src/audio/engine.ts'
    const startersPath = '/src/project/starters.ts'
    const { renderMix }: typeof import('../../src/audio/engine') = await import(audioPath)
    const { makeStarterProject, projectStarters }: typeof import('../../src/project/starters') =
      await import(startersPath)
    const rate = 32000
    const mixes = []
    for (const starter of projectStarters) {
      const project = makeStarterProject(starter)
      const buffer = await renderMix(project, new Map(), rate)
      const left = buffer.getChannelData(0)
      const right = buffer.getChannelData(1)
      let peak = 0
      let stereoDifference = 0
      const power = [0, 0, 0, 0]
      for (let i = 0; i < buffer.length; i++) {
        peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]))
        stereoDifference += Math.abs(left[i] - right[i])
        power[Math.floor((i * 4) / buffer.length)] += left[i] ** 2 + right[i] ** 2
      }
      mixes.push({
        name: starter.name,
        expectedFrames: Math.ceil((rate * 60 * 16) / starter.bpm),
        actualFrames: buffer.length,
        peak,
        stereoDifference,
        barRms: power.map((energy) => Math.sqrt((energy * 4) / (2 * buffer.length))),
      })
    }
    return mixes
  })
  for (const mix of result) {
    expect(mix.actualFrames, mix.name).toBe(mix.expectedFrames)
    expect(mix.peak, mix.name).toBeGreaterThan(0.04)
    expect(mix.peak, mix.name).toBeLessThan(0.99)
    expect(mix.stereoDifference, mix.name).toBeGreaterThan(50)
    expect(Math.min(...mix.barRms), mix.name).toBeGreaterThan(0.005)
  }
  expect(new Set(result.map((mix) => mix.barRms.map((rms) => rms.toFixed(3)).join(','))).size).toBe(
    8,
  )
})
