import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { readBackup } from '../../src/project/archive'
import { wav } from '../../src/audio/pcm'

test('audio processing lives in the inspector, survives reload and restores its original media', async ({
  page,
}) => {
  await page.goto('http://127.0.0.1:4174/studio/')
  const saved = page.getByText('Saved locally', { exact: true })
  await expect(saved).toBeVisible()
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  await page.getByRole('button', { name: 'New session', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Untitled session' })).toBeVisible()

  const rate = 48000
  const pcm = new Float32Array(rate / 2)
  const smooth = (value: number) => {
    const v = Math.max(0, Math.min(1, value))
    return v * v * (3 - 2 * v)
  }
  for (let frame = 0; frame < pcm.length; frame++) {
    const time = frame / (pcm.length - 1)
    const envelope = smooth(time / 0.08) * smooth((1 - time) / 0.08)
    pcm[frame] = envelope * (0.25 + 0.25 * smooth((time - 0.6) / 0.1))
  }
  const source = Buffer.from(wav([pcm], rate))
  await page
    .getByLabel('Audio files')
    .setInputFiles({ name: 'Fixture.wav', mimeType: 'audio/wav', buffer: source })
  const region = page.getByRole('button', { name: 'Fixture clip', exact: true })
  await region.dblclick()
  for (const [label, value] of [
    ['Fade in (s)', '0.05'],
    ['Fade out (s)', '0.1'],
  ]) {
    const field = page.getByLabel(label, { exact: true })
    await field.fill(value)
    await field.press('Enter')
  }
  await page.getByRole('button', { name: 'Normalize to −1 dBFS' }).click()
  const gain = page.getByLabel('Clip gain (dB)', { exact: true })
  await expect.poll(async () => Number(await gain.inputValue())).toBeCloseTo(5.02, 1)
  const reversed = page.getByRole('button', { name: 'Reverse clip', exact: true })
  await reversed.click()
  await expect(reversed).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByLabel('Fade in (s)')).toHaveValue('0.1')
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(reversed).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('button', { name: 'Redo', exact: true }).click()
  await expect(saved).toBeVisible()
  await page.reload()
  await expect(saved).toBeVisible()
  await region.dblclick()
  await expect(reversed).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByLabel('Fade out (s)')).toHaveValue('0.05')
  await page.getByRole('button', { name: 'Play arrangement' }).click()
  await expect(page.getByRole('button', { name: 'Pause playback' })).toBeVisible()
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  const wavReady = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export WAV' }).click()
  const mix = await readFile((await (await wavReady).path())!)
  expect(mix.readUInt32LE(24)).toBe(44100)
  expect(mix.readInt16LE(44)).toBe(0)
  expect(mix.readInt16LE(44 + 4410 * 4)).toBeGreaterThan(10000)

  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  const backupReady = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download backup', exact: true }).click()
  const bytes = await readFile((await (await backupReady).path())!)
  const backup = await readBackup(new Blob([new Uint8Array(bytes)]))
  const clip = backup.project.tracks[0].clips[0]
  expect(clip.kind).toBe('audio')
  if (clip.kind !== 'audio') return
  expect(clip).toMatchObject({
    reversed: true,
    gainDb: expect.any(Number),
    fades: { low: expect.any(Object), high: expect.any(Object) },
  })
  expect(await backup.assets.get(clip.asset)?.arrayBuffer()).toEqual(new Uint8Array(source).buffer)

  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Restore backup', exact: true }).click()
  await (
    await chooser
  ).setFiles({ name: 'saved.melodock', mimeType: 'application/octet-stream', buffer: bytes })
  await expect(saved).toBeVisible()
  await region.dblclick()
  await expect(reversed).toHaveAttribute('aria-pressed', 'true')
})
