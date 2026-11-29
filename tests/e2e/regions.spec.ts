import { expect, test } from '@playwright/test'
import { submitWavExport } from '../fixtures/audio-export'
import { readFile } from 'node:fs/promises'
import { readBackup } from '../../src/project/archive'
import { wav } from '../../src/audio/pcm'
import { cadence } from '../fixtures/key-audio'

test('audio processing lives in the inspector, survives reload and restores its original media', async ({
  page,
}) => {
  await page.goto('http://127.0.0.1:4174/studio/?demo=night-signal')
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
  await submitWavExport(page)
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

test('matches factory and imported audio to a key, preserving duration in the mix and backup', async ({
  page,
}) => {
  await page.goto('http://127.0.0.1:4174/studio/?demo=night-signal')
  const saved = page.getByText('Saved locally', { exact: true })
  await expect(saved).toBeVisible()
  const pitch = page.getByLabel('Pitch (semitones)', { exact: true })
  const sourceKey = page.getByLabel('Source key', { exact: true })
  const match = page.getByLabel('Match key', { exact: true })
  await page.getByRole('button', { name: 'Violet chords clip', exact: true }).first().dblclick()
  await expect(sourceKey).toHaveValue('D minor')
  await match.selectOption('E minor')
  await expect(pitch).toHaveValue('2')
  await expect(saved).toBeVisible()

  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  await page.getByRole('button', { name: 'New session', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Untitled session' })).toBeVisible()
  const rate = 48000
  const raw = Float32Array.from(
    { length: rate },
    (_, frame) => 0.35 * Math.sin((2 * Math.PI * 440 * frame) / rate),
  )
  const original = Buffer.from(wav([raw], rate))
  await page
    .getByLabel('Audio files')
    .setInputFiles({ name: 'Concert A.wav', mimeType: 'audio/wav', buffer: original })
  const clip = page.getByRole('button', { name: 'Concert A clip', exact: true })
  await clip.dblclick()
  const downloadMix = async () => {
    const file = page.waitForEvent('download')
    await submitWavExport(page)
    return readFile((await (await file).path())!)
  }
  const untuned = await downloadMix()
  await expect(match).toBeDisabled()
  await sourceKey.selectOption('A major')
  const length = await page.getByLabel('Length (beats)', { exact: true }).inputValue()
  await match.selectOption('C major')
  await expect(pitch).toHaveValue('3')
  await expect(page.getByLabel('Length (beats)', { exact: true })).toHaveValue(length)
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(pitch).toHaveValue('0')
  await page.getByRole('button', { name: 'Redo', exact: true }).click()
  await expect(saved).toBeVisible()
  await page.reload()
  await expect(saved).toBeVisible()
  await clip.dblclick()
  await expect(pitch).toHaveValue('3')
  await expect(match).toHaveValue('C major')

  const pcm = await downloadMix()
  const outputRate = pcm.readUInt32LE(24)
  expect(pcm.length).toBe(untuned.length)
  const crossings: number[] = []
  for (let i = Math.round(outputRate / 4); i < Math.round(outputRate * 0.75); i++) {
    if (pcm.readInt16LE(44 + (i - 1) * 4) <= 0 && pcm.readInt16LE(44 + i * 4) > 0) crossings.push(i)
  }
  const frequency = ((crossings.length - 1) * outputRate) / (crossings.at(-1)! - crossings[0])
  expect(Math.abs(frequency - 523.251)).toBeLessThan(2)

  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  const backup = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download backup', exact: true }).click()
  const bytes = await readFile((await (await backup).path())!)
  const project = await readBackup(new Blob([new Uint8Array(bytes)]))
  const setup = project.project.tracks[0].clips[0]
  expect(setup).toMatchObject({ kind: 'audio', pitchSemitones: 3, sourceKey: 'A major', start: 0 })
  if (setup.kind !== 'audio') throw new Error('Expected an audio clip.')
  expect(Buffer.from(await project.assets.get(setup.asset)!.arrayBuffer())).toEqual(original)

  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  await page.getByRole('button', { name: 'New session', exact: true }).click()
  await expect(clip).toHaveCount(0)
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Restore backup', exact: true }).click()
  await (
    await chooser
  ).setFiles({ name: 'tuned.melodock', mimeType: 'application/octet-stream', buffer: bytes })
  await expect(clip).toBeAttached()
  await expect(saved).toBeVisible()
  await clip.dblclick()
  await expect(pitch).toHaveValue('3')
  await expect(match).toHaveValue('C major')
})

test('suggests the source key of a trim and matches it to a saved project key', async ({
  page,
}) => {
  await page.goto('http://127.0.0.1:4174/studio/?demo=night-signal')
  const saved = page.getByText('Saved locally', { exact: true })
  await expect(saved).toBeVisible()
  const projects = page.getByRole('button', { name: 'Projects', exact: true })
  const openProject = page.getByRole('dialog', { name: 'Local projects', exact: true })
  const projectKey = openProject.getByRole('combobox', { name: 'Project key', exact: true })
  await projects.click()
  await expect(projectKey).toHaveValue('D minor')
  await openProject.getByRole('button', { name: 'New session', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Untitled session' })).toBeVisible()

  const rate = 44100
  const major = cadence(rate, 48)
  const minor = cadence(rate, 50, true)
  const source = new Float32Array(2 * major.length + minor.length)
  source.set(major)
  source.set(major, major.length)
  source.set(minor, 2 * major.length)
  await page.getByLabel('Audio files').setInputFiles({
    name: 'Two keys.wav',
    mimeType: 'audio/wav',
    buffer: Buffer.from(wav([source], rate)),
  })
  const clip = page.getByRole('button', { name: 'Two keys clip', exact: true })
  await clip.dblclick()
  const sourceKey = page.getByLabel('Source key', { exact: true })
  const suggest = page.getByRole('button', { name: 'Suggest source key', exact: true })
  await suggest.click()
  await expect(page.getByRole('button', { name: 'Use C major', exact: true })).toBeVisible()
  await expect(sourceKey).toHaveValue('')

  const bpm = Number(await page.getByLabel('BPM', { exact: true }).inputValue())
  const trim = page.getByLabel('Trim start by (beats)', { exact: true })
  await trim.fill(String((2 * major.length * bpm) / (rate * 60)))
  await trim.press('Enter')
  await suggest.click()
  await expect(page.getByRole('button', { name: 'Use C major', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Use D minor', exact: true }).click()
  await expect(sourceKey).toHaveValue('D minor')
  await page.getByRole('button', { name: 'Set as project key', exact: true }).click()
  await projects.click()
  await expect(projectKey).toHaveValue('D minor')
  await projectKey.selectOption('G major')
  await openProject.getByRole('button', { name: 'Close dialog', exact: true }).click()

  const pitch = page.getByLabel('Pitch (semitones)', { exact: true })
  await expect(pitch).toHaveValue('0')
  const length = page.getByLabel('Length (beats)', { exact: true })
  const before = await length.inputValue()
  await page.getByRole('button', { name: 'Match project key', exact: true }).click()
  await expect(pitch).toHaveValue('2')
  await expect(page.getByLabel('Match key', { exact: true })).toHaveValue('E minor')
  await expect(length).toHaveValue(before)
  await expect(saved).toBeVisible()
  await page.reload()
  await expect(saved).toBeVisible()
  await clip.dblclick()
  await expect(pitch).toHaveValue('2')
  await expect(page.getByRole('button', { name: 'Match project key', exact: true })).toBeDisabled()

  await projects.click()
  await expect(projectKey).toHaveValue('G major')
  const backup = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download backup', exact: true }).click()
  const bytes = await readFile((await (await backup).path())!)
  const { project } = await readBackup(new Blob([new Uint8Array(bytes)]))
  expect(project.musicalKey).toBe('G major')
  expect(project.tracks[0].clips[0]).toMatchObject({ sourceKey: 'D minor', pitchSemitones: 2 })
})
