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

test('opens, plays and exports three original demos as distinct stereo arrangements', async ({
  page,
}) => {
  test.setTimeout(90000)
  await page.goto(studio)
  await expect(page.getByText('Saved locally', { exact: true })).toBeVisible()
  const profiles = new Set<string>()
  for (const [name, bpm, texture] of [
    ['Neon Relay', 132, 'Signal in · texture'],
    ['Amber Hours', 88, 'Warm up · texture'],
    ['Over the Pines', 96, 'First light · texture'],
  ] as const) {
    const demos = await browseDemos(page)
    const choice = demos.getByRole('button', { name: 'Open ' + name, exact: true })
    await expect(choice).toContainText(bpm + ' BPM')
    await choice.click()
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible({
      timeout: 20000,
    })
    await expect(page.getByLabel('BPM', { exact: true })).toHaveValue(String(bpm))
    await expect(page.getByRole('button', { name: texture + ' clip', exact: true })).toBeAttached()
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
    const frames = Math.floor((rate * 64 * 60) / bpm)
    expect(wav.readUInt32LE(40) / 4).toBeGreaterThanOrEqual(frames)
    const energy = [0, 0, 0, 0]
    let peak = 0
    let stereoDifference = 0
    for (let frame = 0; frame < frames; frame++) {
      const left = wav.readInt16LE(44 + frame * 4) / 32768
      const right = wav.readInt16LE(46 + frame * 4) / 32768
      energy[Math.floor((frame * 4) / frames)] += left ** 2 + right ** 2
      peak = Math.max(peak, Math.abs(left), Math.abs(right))
      stereoDifference += Math.abs(left - right)
    }
    const sectionLevels = energy.map((total) => Math.sqrt((2 * total) / frames))
    expect(Math.min(...sectionLevels), name).toBeGreaterThan(0.005)
    expect(peak, name).toBeGreaterThan(0.06)
    expect(peak, name).toBeLessThan(0.99)
    expect(stereoDifference, name).toBeGreaterThan(50)
    profiles.add(sectionLevels.map((rms) => rms.toFixed(3)).join(','))
  }
  expect(profiles.size).toBe(3)

  await page.reload()
  await expect(page.getByRole('heading', { name: 'Over the Pines', exact: true })).toBeVisible()
  const demos = await browseDemos(page)
  await demos.getByRole('button', { name: 'Local projects', exact: true }).click()
  const library = page.getByRole('dialog', { name: 'Local projects' })
  for (const name of ['Night Signal', 'Neon Relay', 'Amber Hours', 'Over the Pines']) {
    await expect(library.getByRole('button', { name: new RegExp(name) })).toBeVisible()
  }
})
