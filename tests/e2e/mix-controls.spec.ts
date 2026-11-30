import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { readBackup } from '../../src/project/archive'

const studio = 'http://127.0.0.1:4174/studio/?demo=night-signal'

async function saved(page: Page) {
  await expect(page.getByText('Saved locally', { exact: true })).toBeVisible()
}

async function backup(page: Page) {
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download backup', exact: true }).click()
  return readFile((await (await download).path())!)
}

test('edits, undoes and restores mix automation in the production studio', async ({ page }) => {
  await page.goto(studio)
  await saved(page)
  const automation = () => page.getByRole('button', { name: 'Automation', exact: true }).click()
  const region = page.getByRole('region', { name: 'Mix automation' })
  await automation()
  const lane = await region.getByLabel('Automation track').inputValue()
  await region.getByRole('button', { name: 'Add at playhead' }).click()
  const volume = region.getByLabel('Volume', { exact: true })
  await volume.fill('0.25')
  await volume.press('Enter')
  await page.getByRole('slider', { name: 'Bar ruler' }).press('Shift+ArrowRight')
  await region.getByRole('button', { name: 'Add at playhead' }).click()
  await expect(region.getByLabel('Beat', { exact: true })).toHaveValue('5')
  await volume.fill('0.75')
  await volume.press('Enter')
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(volume).toHaveValue('0.25')
  await page.getByRole('button', { name: 'Redo', exact: true }).click()
  await expect(volume).toHaveValue('0.75')

  await region.getByLabel('Automation parameter').selectOption('pan')
  await region.getByRole('button', { name: 'Add at playhead' }).click()
  const pan = region.getByLabel('Pan', { exact: true })
  await pan.fill('-0.5')
  await pan.press('Enter')
  await saved(page)
  await page.reload()
  await saved(page)
  await automation()
  await expect(region.getByLabel('Automation point').locator('option')).toHaveCount(2)

  const data = await backup(page)
  const { project } = await readBackup(new Blob([new Uint8Array(data)]))
  expect(project.tracks.find(({ id }) => id === lane)?.automation).toEqual({
    gain: [
      { beat: 0, value: 0.25 },
      { beat: 4, value: 0.75 },
    ],
    pan: [{ beat: 4, value: -0.5 }],
  })
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Restore backup', exact: true }).click()
  await (
    await chooser
  ).setFiles({ name: 'Automation.melodock', mimeType: 'application/octet-stream', buffer: data })
  await saved(page)
  await region.getByLabel('Automation parameter').selectOption('pan')
  await expect(pan).toHaveValue('-0.5')
  await page.setViewportSize({ width: 390, height: 844 })
  await region.getByRole('button', { name: 'Delete automation point' }).click()
  await expect(region.getByText('Add a point', { exact: false })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
})

test('selects an input, meters live gain and stores a real overdub in the chosen track', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const stats = { requests: 0, released: 0, device: '' }
    Reflect.set(window, 'inputTestStats', stats)
    const enumerate: MediaDevices['enumerateDevices'] = async () => [
      {
        kind: 'audioinput',
        deviceId: 'studio-test',
        label: 'Studio test input',
        groupId: 'test',
        toJSON: () => ({}),
      },
    ]
    const getInput: MediaDevices['getUserMedia'] = async ({ audio } = {}) => {
      stats.requests++
      const config = typeof audio === 'object' ? audio.deviceId : undefined
      stats.device =
        config &&
        typeof config === 'object' &&
        'exact' in config &&
        typeof config.exact === 'string'
          ? config.exact
          : ''
      const context = new AudioContext()
      await context.resume()
      const wave = context.createOscillator()
      const level = context.createGain()
      level.gain.value = 0.05
      const destination = context.createMediaStreamDestination()
      wave.connect(level).connect(destination)
      wave.start()
      const track = destination.stream.getAudioTracks()[0]
      const stop = track.stop.bind(track)
      track.stop = () => {
        stats.released++
        stop()
        wave.stop()
        void context.close()
      }
      return destination.stream
    }
    Object.defineProperties(MediaDevices.prototype, {
      enumerateDevices: { value: enumerate },
      getUserMedia: { value: getInput },
    })
  })
  const info = () =>
    page.evaluate(
      () =>
        Reflect.get(window, 'inputTestStats') as {
          requests: number
          released: number
          device: string
        },
    )
  await page.goto(studio)
  await saved(page)
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  await page.getByRole('button', { name: 'New session', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Untitled session', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Add track', exact: true }).first().click()
  await page.getByRole('button', { name: /^Audio track Arrange/ }).click()
  const settingsButton = page.getByRole('button', { name: 'Recording input settings', exact: true })
  await settingsButton.click()
  const settings = page.getByRole('dialog', { name: 'Recording input' })
  const input = settings.getByLabel('Input device')
  await input.selectOption({ label: 'Studio test input' })
  const target = settings.getByLabel('Record into')
  await target.selectOption({ index: 1 })
  const targetId = await target.inputValue()
  await expect(settings.getByLabel('Monitor while recording')).not.toBeChecked()
  expect((await info()).requests).toBe(0)
  await settings.getByRole('button', { name: 'Close dialog' }).click()
  await page.getByRole('button', { name: 'Record microphone', exact: true }).click()
  await expect(page.getByText('Recording microphone', { exact: true })).toBeVisible()
  const meter = page.getByLabel('Recording input peak in dBFS', { exact: true })
  const decibels = () => meter.evaluate((element: HTMLMeterElement) => element.value)
  await expect.poll(decibels).toBeGreaterThan(-35)
  const original = await decibels()
  await settingsButton.click()
  await expect(input).toBeDisabled()
  const gain = settings.getByLabel('Input gain (dB)')
  await gain.fill('6')
  await gain.press('Enter')
  await expect.poll(decibels).toBeGreaterThan(original + 5)
  await expect.poll(decibels).toBeLessThan(original + 7)
  await settings.getByRole('button', { name: 'Close dialog' }).click()
  await page.waitForTimeout(360) // Allow the recorder to commit several packets at the new gain.
  await page.getByRole('button', { name: 'Finish recording' }).click()
  await expect(page.getByRole('button', { name: 'Take 1 clip', exact: true })).toBeVisible()
  await saved(page)
  expect(await info()).toEqual({ requests: 1, released: 1, device: 'studio-test' })
  const data = await backup(page)
  const { project, assets } = await readBackup(new Blob([new Uint8Array(data)]))
  expect(project.tracks.map(({ id }) => id)).toEqual([targetId])
  const clip = project.tracks[0].clips[0]
  if (clip.kind !== 'audio') throw new Error('Expected an audio take')
  const bytes = Buffer.from(await assets.get(clip.asset)!.arrayBuffer()).toString('base64')
  const peak = await page.evaluate(async (encoded) => {
    const context = new OfflineAudioContext(1, 441, 44100)
    const decoded = await context.decodeAudioData(
      Uint8Array.from(atob(encoded), (x) => x.charCodeAt(0)).buffer,
    )
    return decoded.getChannelData(0).reduce((value, sample) => Math.max(value, Math.abs(sample)), 0)
  }, bytes)
  expect(peak).toBeGreaterThan(0.075)
  expect(peak).toBeLessThan(0.16)
})
