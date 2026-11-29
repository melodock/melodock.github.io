import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { submitWavExport } from '../fixtures/audio-export'

const studio = 'http://127.0.0.1:4174/studio/?demo=night-signal'

async function browseDemos(page: Page) {
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  await page.getByRole('button', { name: 'Browse demos', exact: true }).click()
  const catalog = page.getByRole('dialog', { name: 'Demo projects' })
  await expect(catalog.getByRole('listitem')).toHaveCount(5)
  return catalog
}

test('opens and renders the four revised demos as distinct stereo arrangements offline', async ({
  page,
  context,
}) => {
  test.setTimeout(120000)
  await page.goto(studio)
  await expect(page.getByText('Saved locally', { exact: true })).toBeVisible()
  await expect
    .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), {
      timeout: 20000,
    })
    .toBe(true)
  await context.setOffline(true)
  const profiles = new Set<string>()
  for (const [name, bpm, bars, ending] of [
    ['Neon Relay', 132, 32, 'Last transmission'],
    ['Amber Hours', 88, 16, 'Soft landing'],
    ['Night Signal', 108, 32, 'Last light'],
    ['Over the Pines', 90, 28, 'Homeward'],
  ] as const) {
    const demos = await browseDemos(page)
    const choice = demos.getByRole('button', { name: 'Open ' + name, exact: true })
    await expect(choice).toContainText(bpm + ' BPM')
    await expect(choice).toContainText(bars + ' bars')
    await choice.click()
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible({
      timeout: 20000,
    })
    await expect(page.getByLabel('BPM', { exact: true })).toHaveValue(String(bpm))
    await expect(
      page.getByRole('button', { name: ending + ' clip', exact: true }).first(),
    ).toBeAttached()
    await page.getByRole('button', { name: 'Play arrangement' }).click()
    await expect(page.getByLabel('Bar beat sixteenth')).not.toHaveText('01.01.01')
    await page.getByRole('button', { name: 'Stop', exact: true }).click()

    const event = page.waitForEvent('download')
    await submitWavExport(page)
    const download = await event
    expect(download.suggestedFilename()).toBe(name + '.wav')
    const wav = await readFile((await download.path())!)
    expect(wav.subarray(0, 4).toString()).toBe('RIFF')
    expect(wav.readUInt16LE(22)).toBe(2)
    expect(wav.readUInt16LE(34)).toBe(16)
    const rate = wav.readUInt32LE(24)
    const frames = Math.floor((rate * bars * 4 * 60) / bpm)
    const renderedFrames = wav.readUInt32LE(40) / 4
    expect(renderedFrames).toBeGreaterThanOrEqual(frames)
    const lastBar = Math.floor((rate * (bars - 1) * 4 * 60) / bpm)
    const energy = [0, 0, 0, 0]
    let endingEnergy = 0
    let peak = 0
    let stereoDifference = 0
    for (let frame = 0; frame < renderedFrames; frame++) {
      const left = wav.readInt16LE(44 + frame * 4) / 32768
      const right = wav.readInt16LE(46 + frame * 4) / 32768
      peak = Math.max(peak, Math.abs(left), Math.abs(right))
      if (frame >= frames) continue
      const power = left ** 2 + right ** 2
      energy[Math.floor((frame * 4) / frames)] += power
      if (frame >= lastBar) endingEnergy += power
      stereoDifference += Math.abs(left - right)
    }
    const sectionLevels = energy.map((total) => Math.sqrt((2 * total) / frames))
    expect(Math.min(...sectionLevels), name).toBeGreaterThan(0.005)
    if (name === 'Neon Relay') expect(sectionLevels[1] / sectionLevels[0]).toBeGreaterThan(1.3)
    if (name === 'Night Signal')
      expect(Math.sqrt(endingEnergy / (2 * (frames - lastBar)))).toBeLessThan(
        sectionLevels[2] * 0.8,
      )
    expect(peak, name).toBeGreaterThan(0.13)
    expect(peak, name).toBeLessThan(0.94)
    expect(stereoDifference, name).toBeGreaterThan(50)
    profiles.add(sectionLevels.map((rms) => rms.toFixed(3)).join(','))
  }
  expect(profiles.size).toBe(4)

  await page.reload()
  await expect(page.getByRole('heading', { name: 'Over the Pines', exact: true })).toBeVisible()
  const demos = await browseDemos(page)
  await demos.getByRole('button', { name: 'Local projects', exact: true }).click()
  const library = page.getByRole('dialog', { name: 'Local projects' })
  for (const name of ['Neon Relay', 'Amber Hours', 'Over the Pines']) {
    await expect(library.getByRole('button', { name: new RegExp(name) })).toBeVisible()
  }
  await expect(library.getByRole('button', { name: /Night Signal/ })).toHaveCount(2)
})
