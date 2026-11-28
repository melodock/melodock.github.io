import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { wav } from '../../src/audio/pcm'
import { readBackup } from '../../src/project/archive'

const studio = 'http://127.0.0.1:4174/studio/'
const saved = (page: Page) => page.getByText('Saved locally', { exact: true })
const sampleFile = (name: string, left: number, right: number) => ({
  name,
  mimeType: 'audio/wav',
  buffer: Buffer.from(
    wav([new Float32Array(12000).fill(left), new Float32Array(12000).fill(right)], 48000),
  ),
})

async function download(page: Page, name: string) {
  const result = page.waitForEvent('download')
  await page.getByRole('button', { name, exact: true }).click()
  return readFile((await (await result).path())!)
}

test('loads and trims samples, records notes and reopens their original audio offline', async ({
  page,
  context,
  browser,
}) => {
  await page.goto(studio)
  await expect(saved(page)).toBeVisible()
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  await page.getByRole('button', { name: 'New session', exact: true }).click()
  await expect(saved(page)).toBeVisible()
  await page.getByRole('button', { name: 'Add track', exact: true }).first().click()
  await page.getByRole('button', { name: /Sampler Play and sequence/ }).click()
  await page.getByRole('button', { name: 'Load sample on Kick', exact: true }).click()
  const pads = page.getByRole('dialog', { name: 'Sampler pads' })
  const kick = sampleFile('My kick.wav', 0.4, 0)
  const snare = sampleFile('My snare.wav', 0, -0.36)
  const chooser = page.waitForEvent('filechooser')
  await pads.getByRole('button', { name: 'Load Kick sample', exact: true }).click()
  await (await chooser).setFiles(kick)
  await expect(
    pads.getByRole('button', { name: 'Audition Kick sample', exact: true }),
  ).toBeEnabled()
  const input = pads.getByLabel('Sample audio file', { exact: true })
  await input.dispatchEvent('cancel', { bubbles: true })
  await expect(pads).toBeVisible()
  await input.setInputFiles({
    name: 'Broken.wav',
    mimeType: 'audio/wav',
    buffer: Buffer.from('bad'),
  })
  await expect(pads.getByRole('alert')).toContainText('could not decode')
  await expect(pads.getByRole('button', { name: 'Kick pad', exact: true })).toContainText(kick.name)
  for (const [label, value] of [
    ['Start (s)', '0.05'],
    ['End (s)', '0.18'],
    ['Gain (dB)', '-6'],
  ]) {
    const field = pads.getByLabel(label, { exact: true })
    await field.fill(value)
    await field.press('Enter')
    await expect(field).toHaveValue(value)
  }
  await pads.getByRole('button', { name: 'Audition Kick sample', exact: true }).click()
  const transfer = await page.evaluateHandle(
    ({ name, mimeType, bytes }) => {
      const transfer = new DataTransfer()
      transfer.items.add(new File([new Uint8Array(bytes)], name, { type: mimeType }))
      return transfer
    },
    { name: snare.name, mimeType: snare.mimeType, bytes: [...snare.buffer] },
  )
  await pads.getByRole('button', { name: 'Snare pad', exact: true }).dispatchEvent('drop', {
    dataTransfer: transfer,
  })
  await transfer.dispose()
  const clear = pads.getByRole('button', { name: 'Clear Snare sample', exact: true })
  await expect(clear).toBeEnabled()
  await clear.click()
  await pads.getByRole('button', { name: 'Close dialog' }).click()
  await expect(page.getByRole('button', { name: 'Load sample on Snare' })).toBeVisible()
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Play Snare', exact: true })).toHaveAttribute(
    'title',
    snare.name,
  )

  await page.getByRole('button', { name: 'Kick step 1', exact: true }).click()
  await page.getByRole('button', { name: 'Record MIDI', exact: true }).click()
  await expect(page.getByText('Recording MIDI', { exact: true })).toBeVisible()
  await page.keyboard.press('s')
  await page.getByRole('button', { name: 'Finish MIDI recording', exact: true }).click()
  await expect(page.locator('.drum-step[aria-label^="Snare step"][aria-pressed=true]')).toHaveCount(
    1,
  )
  await expect(saved(page)).toBeVisible()
  const before = await download(page, 'Export WAV')
  const rate = before.readUInt32LE(24)
  const left = (time: number) => before.readInt16LE(44 + Math.round(time * rate) * 4) / 32767
  expect(left(0.02)).toBeCloseTo((0.4 * 10 ** (-6 / 20) * 0.8 * 0.85 * 100) / 127, 3)
  expect(left(0.15)).toBe(0)
  expect(
    before.some((_, index) => index >= 46 && index % 4 === 2 && before.readInt16LE(index) < -1000),
  ).toBe(true)
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  const backup = await download(page, 'Download backup')
  const { project, assets } = await readBackup(new Blob([new Uint8Array(backup)]))
  const track = project.tracks[0]
  expect(track.instrument).toBe('sampler')
  expect(track.samplePads).toHaveLength(2)
  for (const original of [kick, snare]) {
    const pad = track.samplePads!.find((candidate) => candidate.name === original.name)!
    expect(Buffer.from(await assets.get(pad.asset)!.arrayBuffer())).toEqual(original.buffer)
  }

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
  await page.reload()
  await expect(saved(page)).toBeVisible()
  await page.getByRole('button', { name: 'Sampler clip', exact: true }).dblclick()
  await page.getByRole('button', { name: 'Samples', exact: true }).click()
  await expect(pads.getByLabel('Gain (dB)', { exact: true })).toHaveValue('-6')
  await pads.getByRole('button', { name: 'Close dialog' }).click()
  await page.getByRole('button', { name: 'Play arrangement', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Pause playback', exact: true })).toBeVisible()

  const profile = await browser.newContext()
  try {
    const target = await profile.newPage()
    await target.goto(studio)
    await expect(saved(target)).toBeVisible()
    await target.getByRole('button', { name: 'Projects', exact: true }).click()
    const restoreChooser = target.waitForEvent('filechooser')
    await target.getByRole('button', { name: 'Restore backup', exact: true }).click()
    await (
      await restoreChooser
    ).setFiles({
      name: 'Sampler.melodock',
      mimeType: 'application/octet-stream',
      buffer: backup,
    })
    await expect(target.getByRole('button', { name: 'Sampler clip', exact: true })).toBeVisible()
    await expect(saved(target)).toBeVisible()
    const after = await download(target, 'Export WAV')
    expect(after.length).toBe(before.length)
    let maxPcmDifference = 0
    for (let i = 44; i < before.length; i += 2) {
      maxPcmDifference = Math.max(
        maxPcmDifference,
        Math.abs(after.readInt16LE(i) - before.readInt16LE(i)),
      )
    }
    expect(maxPcmDifference).toBeLessThanOrEqual(1)
  } finally {
    await profile.close()
  }
})

test('schedules a swung stereo sample with exact trim, velocity, gain and seek offsets', async ({
  page,
}) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const enginePath = '/src/audio/engine.ts'
    const graphPath = '/src/audio/graph.ts'
    const modelPath = '/src/project/model.ts'
    const effectsPath = '/src/project/effects.ts'
    const { renderMix }: typeof import('../../src/audio/engine') = await import(enginePath)
    const { makeSchedule, makeStrip, setStrip }: typeof import('../../src/audio/graph') =
      await import(graphPath)
    const { makeTrack, midiClip, newProject }: typeof import('../../src/project/model') =
      await import(modelPath)
    const { makeEffect }: typeof import('../../src/project/effects') = await import(effectsPath)
    const project = newProject()
    project.bpm = 120
    project.master = 0.5
    const track = makeTrack('midi', 'Sampler', 0)
    track.instrument = 'sampler'
    track.effects = [makeEffect('eq')]
    track.samplePads = [
      {
        pitch: 36,
        asset: 'sample',
        name: 'Stereo',
        offset: 0.05,
        seconds: 0.3,
        gainDb: 20 * Math.log10(0.5),
      },
    ]
    const clip = midiClip(1, track.instrument)
    clip.length = 2
    clip.swing = 70
    clip.notes.push(
      { id: 'kick', beat: 0.25, pitch: 35, velocity: 0.5, length: 0.03 },
      { id: 'empty', beat: 1, pitch: 38, velocity: 1, length: 0.25 },
      { id: 'last', beat: 1.75, pitch: 36, velocity: 1, length: 0.08 },
    )
    track.clips.push(clip)
    project.tracks.push(track)
    const rate = 48000
    const ctx = new OfflineAudioContext(2, rate / 10, rate)
    const buffer = ctx.createBuffer(2, rate / 2, rate)
    buffer.getChannelData(0).fill(0.2).fill(0.8, 2400, 7200).fill(0.4, 7200)
    buffer.getChannelData(1).fill(-0.4)
    const buffers = new Map([['sample', buffer]])
    const audio = await renderMix(project, buffers, rate, 1.6)
    const strip = makeStrip(ctx, ctx.destination, track, 0, buffers)
    setStrip(strip, track, project, 0, false)
    makeSchedule(ctx, project, buffers, new Map([[track.id, strip]]), { start: 0.84, end: 0.9 })()(
      0.84,
      0.9,
      -0.84,
      () => {},
    )
    const seek = await ctx.startRendering()
    const left = audio.getChannelData(0)
    const right = audio.getChannelData(1)
    return {
      onset: left.findIndex((sample) => sample > 1e-5),
      left: left[Math.round(0.69 * rate)],
      right: right[Math.round(0.69 * rate)],
      afterShortNote: left[Math.round(0.86 * rate)],
      afterSample: left[Math.round(0.985 * rate)],
      emptyPad: left[Math.round(1.02 * rate)],
      last: left[Math.round(1.47 * rate)],
      pastClip: left.subarray(72000).some((sample) => Math.abs(sample) > 1e-6),
      seek: seek.getChannelData(0)[480],
      pastSeekEnd: seek.getChannelData(0)[3200],
    }
  })
  expect(result.onset).toBeGreaterThanOrEqual(32400)
  expect(result.onset).toBeLessThan(32405)
  expect(result.left).toBeCloseTo(0.08, 5)
  expect(result.right).toBeCloseTo(-0.04, 5)
  expect(result.afterShortNote).toBeCloseTo(0.04, 5)
  expect(Math.abs(result.afterSample)).toBeLessThan(1e-6)
  expect(Math.abs(result.emptyPad)).toBeLessThan(1e-6)
  expect(result.last).toBeCloseTo(0.16, 5)
  expect(result.pastClip).toBe(false)
  expect(result.seek).toBeCloseTo(0.08, 5)
  expect(Math.abs(result.pastSeekEnd)).toBeLessThan(1e-6)
})
