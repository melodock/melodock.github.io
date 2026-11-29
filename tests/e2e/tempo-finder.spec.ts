import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { wav } from '../../src/audio/pcm'
import { readBackup } from '../../src/project/archive'
import { pulseTrain } from '../fixtures/tempo-audio'

const studio = 'http://127.0.0.1:4174/studio/?demo=night-signal'

test('detects tempo offline, applies it, and fits a clip with pitch-preserving audio', async ({
  page,
  context,
}) => {
  await page.goto(studio)
  const saved = page.getByText('Saved locally', { exact: true })
  await expect(saved).toBeVisible()
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  await page.getByRole('button', { name: 'New session', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Untitled session' })).toBeVisible()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  await context.setOffline(true)

  const rate = 22050
  await page.getByLabel('Audio files').setInputFiles({
    name: 'Tempo fixture.wav',
    mimeType: 'audio/wav',
    buffer: Buffer.from(wav([pulseTrain(120, rate)], rate)),
  })
  const region = page.getByRole('button', { name: 'Tempo fixture clip', exact: true })
  const finder = page.getByRole('dialog', { name: 'BPM Finder', exact: true })
  const bpm = page.getByLabel('BPM', { exact: true })
  await region.click({ button: 'right' })
  await page.locator('.context-menu').getByRole('button', { name: 'Detect tempo' }).click()
  await finder.getByRole('button', { name: 'Analyze clip', exact: true }).click()
  const clipBpm = finder.getByRole('spinbutton', { name: 'Clip BPM', exact: true })
  await expect
    .poll(async () => Math.abs(Number(await clipBpm.inputValue()) - 120))
    .toBeLessThan(0.8)
  await finder.getByLabel('Tempo range').selectOption({ label: 'Slow · 45–90 BPM' })
  await expect.poll(async () => Math.abs(Number(await clipBpm.inputValue()) - 60)).toBeLessThan(0.8)
  await clipBpm.fill('120')
  await finder.getByRole('button', { name: 'Use as project BPM', exact: true }).click()
  await expect(bpm).toHaveValue('120')
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(bpm).toHaveValue('108')

  await region.dblclick()
  const length = page.getByLabel('Length (beats)', { exact: true })
  await expect(length).toHaveValue('14.4')
  const fade = page.getByLabel('Fade out (s)', { exact: true })
  await fade.fill('0.18')
  await fade.press('Enter')
  await page.getByRole('button', { name: 'Detect tempo', exact: true }).click()
  await clipBpm.fill('120')
  await finder.getByRole('button', { name: 'Fit clip to project', exact: true }).click()
  await expect(finder).toHaveCount(0, { timeout: 20000 })
  await expect(length).toHaveValue('16')
  await expect(fade).toHaveValue('0.2')
  await expect(bpm).toHaveValue('108')
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(length).toHaveValue('14.4')
  await page.getByRole('button', { name: 'Redo', exact: true }).click()
  await expect(length).toHaveValue('16')
  await expect(saved).toBeVisible()
  await page.reload()
  await expect(saved).toBeVisible()
  await region.dblclick()
  await expect(length).toHaveValue('16')

  await page.getByRole('button', { name: 'Export', exact: true }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download backup', exact: true }).click()
  const backup = await readFile((await (await download).path())!)
  const { assets, project } = await readBackup(new Blob([new Uint8Array(backup)]))
  const clip = project.tracks[0].clips[0]
  if (clip.kind !== 'audio') throw new Error('Expected an audio clip in the backup.')
  const asset = Buffer.from(await assets.get(clip.asset)!.arrayBuffer())
  const fittedRate = asset.readUInt32LE(24)
  expect(asset.readUInt16LE(20)).toBe(3)
  expect(asset.readUInt32LE(44) / fittedRate).toBeCloseTo(80 / 9, 4)
  function magnitude(hertz: number) {
    let a = 0
    let b = 0
    for (let i = fittedRate; i < 2 * fittedRate; i += 4) {
      const sample = asset.readFloatLE(56 + i * 4)
      const phase = (2 * Math.PI * hertz * i) / fittedRate
      a += sample * Math.sin(phase)
      b += sample * Math.cos(phase)
    }
    return Math.hypot(a, b)
  }
  expect(magnitude(440)).toBeGreaterThan(5 * magnitude(396))

  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Restore backup', exact: true }).click()
  await (
    await chooser
  ).setFiles({
    name: 'Tempo fit.melodock',
    mimeType: 'application/octet-stream',
    buffer: backup,
  })
  await expect(saved).toBeVisible()
  await region.dblclick()
  await expect(length).toHaveValue('16')
  await expect(fade).toHaveValue('0.2')
})

test.describe('project loading screen', () => {
  test.use({ serviceWorkers: 'block' })

  test('covers startup and switching until audio is ready, then clears after success or failure', async ({
    page,
  }) => {
    let release!: () => void
    const startup = new Promise<void>((resolve) => {
      release = resolve
    })
    await page.route('**/demo/drums.wav', async (route) => {
      await startup
      await route.continue()
    })
    const loader = page.locator('.project-loading')
    try {
      await page.goto(studio, { waitUntil: 'domcontentloaded' })
      await expect(loader).toHaveText(/Opening studio.*Preparing your session/)
      await expect(page.getByRole('button', { name: 'Projects', exact: true })).toBeDisabled()
    } finally {
      release()
    }
    await expect(loader).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Night Signal', exact: true })).toBeVisible()

    const switching = new Promise<void>((resolve) => {
      release = resolve
    })
    const demoAudio = '**/demo/library/neon-relay-sweeps.wav'
    await page.route(demoAudio, async (route) => {
      await switching
      await route.abort('failed')
    })
    async function chooseDemo() {
      await page.getByRole('button', { name: 'Projects', exact: true }).click()
      await page.getByRole('button', { name: 'Browse demos', exact: true }).click()
      await page.getByRole('button', { name: 'Open Neon Relay', exact: true }).click()
    }
    try {
      await chooseDemo()
      await expect(loader).toHaveText(/Opening project.*Preparing your session/)
    } finally {
      release()
    }
    await expect(loader).toHaveCount(0)
    await expect(page.getByRole('alert')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Night Signal', exact: true })).toBeVisible()
    await page.unroute(demoAudio)
    await chooseDemo()
    await expect(page.getByRole('heading', { name: 'Neon Relay', exact: true })).toBeVisible()
    await expect(loader).toHaveCount(0)
  })
})
