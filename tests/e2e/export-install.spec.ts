import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { wav } from '../../src/audio/pcm'

const origin = 'http://127.0.0.1:4174'

test('exports standard MIDI, configurable WAV and decodable offline MP3', async ({
  page,
  context,
}) => {
  await page.goto(origin + '/studio/?demo=night-signal')
  await expect(page.getByText('Saved locally', { exact: true })).toBeVisible()
  const open = page.getByRole('button', { name: 'Export', exact: true })
  const dialog = page.getByRole('dialog', { name: 'Export project', exact: true })
  async function download(format: 'WAV' | 'MP3' | 'MIDI', name: string) {
    const event = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Export ' + format, exact: true }).click()
    const file = await event
    expect(file.suggestedFilename()).toBe(name)
    return readFile((await file.path())!)
  }
  await open.click()
  await expect(dialog.getByRole('radio', { name: 'WAV', exact: true })).toBeChecked()
  await dialog.getByRole('radio', { name: 'MIDI', exact: true }).check()
  const midi = await download('MIDI', 'Night Signal.mid')
  expect(midi.toString('ascii', 0, 4)).toBe('MThd')
  expect(midi.includes(Buffer.from('MTrk'))).toBe(true)

  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  await page.getByRole('button', { name: 'New session', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Untitled session' })).toBeVisible()
  const rate = 48000
  const sine = (peak: number, frequency: number) =>
    Float32Array.from(
      { length: rate },
      (_, i) => peak * Math.sin((2 * Math.PI * i * frequency) / rate),
    )
  await page.getByLabel('Audio files').setInputFiles({
    name: 'Stereo tone.wav',
    mimeType: 'audio/wav',
    buffer: Buffer.from(wav([sine(0.4, 440), sine(0.2, 660)], rate)),
  })
  await open.click()
  await expect(dialog.getByRole('radio', { name: 'MIDI', exact: true })).toBeDisabled()
  await dialog.getByLabel('Sample rate', { exact: true }).selectOption('48000')
  await dialog.getByLabel('Bit depth', { exact: true }).selectOption('24')
  const pcm = await download('WAV', 'Untitled session.wav')
  expect(pcm.toString('ascii', 0, 4)).toBe('RIFF')
  expect([
    pcm.readUInt16LE(20),
    pcm.readUInt16LE(22),
    pcm.readUInt32LE(24),
    pcm.readUInt16LE(32),
    pcm.readUInt16LE(34),
  ]).toEqual([1, 2, 48000, 6, 24])
  expect(Math.abs(pcm.readUInt32LE(40) / 6 - rate)).toBeLessThanOrEqual(2)

  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller)
      await new Promise<void>((ready) =>
        navigator.serviceWorker.addEventListener('controllerchange', () => ready(), { once: true }),
      )
  })
  await context.setOffline(true)
  await open.click()
  await dialog.getByRole('radio', { name: 'MP3', exact: true }).check()
  await dialog.getByLabel('MP3 bitrate', { exact: true }).selectOption('256')
  await dialog.getByLabel('Sample rate', { exact: true }).selectOption('48000')
  const mp3 = await download('MP3', 'Untitled session.mp3')
  expect(mp3[0]).toBe(0xff)
  expect(mp3[1] & 0xfe).toBe(0xfa)
  expect(mp3[2] >>> 4).toBe(13) // MPEG-1 Layer III, 256 kbps.
  expect((mp3[2] >>> 2) & 3).toBe(1) // 48 kHz.
  expect(mp3.length).toBeLessThan(pcm.length / 5)
  const decoded = await page.evaluate(async (bytes) => {
    const context = new OfflineAudioContext(2, 1, 48000)
    const audio = await context.decodeAudioData(new Uint8Array(bytes).buffer)
    const spectra = [0, 1].map((channel) => {
      const samples = audio.getChannelData(channel).slice(12000, 36000)
      let crossings = 0
      for (let i = 1; i < samples.length; i++)
        if (samples[i - 1] <= 0 && samples[i] > 0) crossings++
      return {
        frequency: crossings * 2,
        rms: Math.sqrt(samples.reduce((power, sample) => power + sample ** 2, 0) / samples.length),
      }
    })
    return { duration: audio.duration, channels: audio.numberOfChannels, spectra }
  }, Array.from(mp3))
  expect(decoded.channels).toBe(2)
  expect(decoded.duration).toBeGreaterThan(0.97)
  expect(decoded.duration).toBeLessThan(1.08)
  expect(Math.abs(decoded.spectra[0].frequency - 440)).toBeLessThanOrEqual(2)
  expect(Math.abs(decoded.spectra[1].frequency - 660)).toBeLessThanOrEqual(2)
  expect(decoded.spectra[0].rms).toBeCloseTo(0.192, 1)
  expect(decoded.spectra[1].rms).toBeCloseTo(0.096, 1)

  await page.getByRole('button', { name: 'Effects for Stereo tone', exact: true }).click()
  await page.getByRole('button', { name: 'Export stem', exact: true }).click()
  const stem = page.getByRole('dialog', { name: 'Export track', exact: true })
  await expect(stem.getByRole('radio', { name: 'MIDI', exact: true })).toHaveCount(0)
  await expect(stem.getByRole('button', { name: 'Download backup', exact: true })).toHaveCount(0)
  await stem.getByRole('radio', { name: 'MP3', exact: true }).check()
  expect((await download('MP3', 'Untitled session — Stereo tone.mp3'))[0]).toBe(0xff)
})

test('offers native install when available and provides a fallback install guide', async ({
  page,
  request,
}) => {
  await page.addInitScript(() => {
    window.addEventListener('beforeinstallprompt', (event) => {
      if (event.isTrusted) event.stopImmediatePropagation()
    })
  })
  await page.goto(origin + '/studio/?demo=night-signal')
  await expect(page.getByText('Saved locally', { exact: true })).toBeVisible()
  const install = page.getByRole('button', { name: 'Install app', exact: true })
  await install.click()
  const guide = page.getByRole('dialog', { name: 'Install Melodock' })
  await expect(guide.getByText('Choose File → Add to Dock.')).toBeVisible()
  await expect(guide.getByText('In Safari, choose Share → Add to Home Screen.')).toBeVisible()
  await guide.getByRole('button', { name: 'Close dialog' }).click()
  await page.evaluate(() => {
    const event = new Event('beforeinstallprompt', { cancelable: true })
    Object.assign(event, {
      prompt: () => {
        document.documentElement.dataset.installPrompted = 'true'
        return Promise.resolve()
      },
      userChoice: Promise.resolve({ outcome: 'accepted' }),
    })
    window.dispatchEvent(event)
  })
  await install.click()
  await expect(page.locator('html')).toHaveAttribute('data-install-prompted', 'true')
  await expect(install).toHaveCount(0)

  const manifest = await (await request.get(origin + '/manifest.webmanifest')).json()
  expect(manifest).toMatchObject({ id: './studio/', start_url: './studio/', display: 'standalone' })
  for (const { src, sizes, type } of manifest.icons.filter(
    (icon: { type: string }) => icon.type === 'image/png',
  )) {
    const response = await request.get(new URL(src, origin + '/manifest.webmanifest').href)
    expect(response.ok()).toBe(true)
    expect(response.headers()['content-type']).toContain(type)
    const image = await response.body()
    expect([image.readUInt32BE(16), image.readUInt32BE(20)]).toEqual(sizes.split('x').map(Number))
  }
})
