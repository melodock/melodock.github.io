import { expect, test } from '@playwright/test'
import { wav } from '../../src/audio/pcm'

const studio = 'http://127.0.0.1:4174/studio/'

test('launches, switches and stops demo lanes at a shared bar boundary', async ({ page }) => {
  await page.goto(studio)
  await expect(page.getByText('Saved locally', { exact: true })).toBeVisible()
  const bpm = page.getByLabel('BPM', { exact: true })
  await bpm.fill('240')
  await bpm.press('Enter')
  await page.getByRole('button', { name: 'Play arrangement', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Pause playback', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Open Loop Launcher', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Loop Launcher', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Pause playback', exact: true })).toHaveCount(0)
  const drumLane = page.getByRole('region', { name: 'Pulse drums', exact: true })
  const bassLane = page.getByRole('region', { name: 'Sub bass', exact: true })
  const drums = drumLane.getByRole('button', { name: 'Launch Pocket groove', exact: true })
  const bass = bassLane.getByRole('button', { name: 'Launch Low current', exact: true }).first()
  await drums.first().click()
  await expect(drums.first()).toHaveAttribute('aria-pressed', 'true')
  await bass.click()
  await expect(bass).toHaveAttribute('data-state', 'Queued')
  await expect(bass).toHaveAttribute('aria-pressed', 'true')
  await expect(drums.first()).toHaveAttribute('aria-pressed', 'true')
  await drums.last().click()
  await expect(drums.last()).toHaveAttribute('data-state', 'Queued')
  await expect(drums.first()).toHaveAttribute('aria-pressed', 'true')
  await expect(drums.last()).toHaveAttribute('aria-pressed', 'true')
  await expect(drums.first()).toHaveAttribute('aria-pressed', 'false')
  await drumLane.getByRole('button', { name: 'Stop Pulse drums', exact: true }).click()
  await expect(drums.last()).toHaveAttribute('data-state', 'Stopping')
  await expect(drums.last()).toHaveAttribute('aria-pressed', 'false')
  await expect(bass).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Escape')
  await expect(bass).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByRole('button', { name: 'Stop all', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: 'Arrangement', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Play arrangement', exact: true })).toBeEnabled()
  await expect(bpm).toHaveValue('240')
})

test('turns a local audio clip into a launcher pad', async ({ page }) => {
  await page.goto(studio)
  await expect(page.getByText('Saved locally', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  await page.getByRole('button', { name: 'New session', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Untitled session', exact: true })).toBeVisible()
  const launch = page.getByRole('button', { name: 'Open Loop Launcher', exact: true })
  await launch.click()
  await expect(page.getByText('Import audio in the arrangement to make loop pads.')).toBeVisible()
  await page.getByRole('button', { name: 'Back to arrangement', exact: true }).click()
  const signal = new Float32Array(48000)
  for (let i = 0; i < signal.length; i++)
    signal[i] = 0.4 * Math.sin((i * 220 * Math.PI * 2) / 48000)
  await page.getByLabel('Audio files', { exact: true }).setInputFiles({
    name: 'Local loop.wav',
    mimeType: 'audio/wav',
    buffer: Buffer.from(wav([signal], 48000)),
  })
  await expect(page.getByRole('button', { name: 'Local loop clip', exact: true })).toBeVisible()
  await expect(page.getByText('Saved locally', { exact: true })).toBeVisible()
  await page.reload()
  await launch.click()
  const pad = page.getByRole('button', { name: 'Launch Local loop', exact: true })
  await expect(pad).toContainText('1 bar')
  await pad.click()
  await expect(pad).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Stop all', exact: true }).click()
  await expect(pad).toHaveAttribute('aria-pressed', 'false')
})

test('renders rate-matched loops, simultaneous lanes and bar-quantized transitions', async ({
  page,
}) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const launcherPath = '/src/audio/launcher.ts'
    const projectPath = '/src/project/model.ts'
    const { createLoopLauncher }: typeof import('../../src/audio/launcher') = await import(
      launcherPath
    )
    const { makeTrack, newProject }: typeof import('../../src/project/model') = await import(
      projectPath
    )
    const project = newProject()
    project.bpm = 240
    const drums = makeTrack('audio', 'Drums', 0)
    const bass = makeTrack('audio', 'Bass', 1)
    drums.gain = bass.gain = 1
    drums.clips = [
      {
        kind: 'audio',
        id: 'sample-a',
        name: 'First',
        start: 4,
        asset: 'first',
        offset: 0.125,
        seconds: 0.25,
        gainDb: 20 * Math.log10(0.5),
      },
      {
        kind: 'audio',
        id: 'sample-b',
        name: 'Second',
        start: 20,
        asset: 'second',
        offset: 0,
        seconds: 0.5,
        fades: { low: { start: 0, end: 0.25 } },
      },
    ]
    bass.clips = [
      {
        kind: 'audio',
        id: 'bass',
        name: 'Bass',
        start: 12,
        asset: 'bass',
        offset: 0,
        seconds: 0.5,
      },
    ]
    project.tracks.push(drums, bass)
    const rate = 48000
    const context = new OfflineAudioContext(2, rate * 3, rate)
    const first = context.createBuffer(2, rate, rate)
    const second = context.createBuffer(2, rate, rate)
    const low = context.createBuffer(2, rate, rate)
    first.getChannelData(0).fill(0.05).fill(0.4, 6000, 12000).fill(0.8, 12000, 18000)
    second.getChannelData(0).fill(-0.4)
    low.getChannelData(1).fill(0.3)
    let clock = 0
    const launcher = createLoopLauncher(
      context,
      context.destination,
      project,
      new Map([
        ['first', first],
        ['second', second],
        ['bass', low],
      ]),
      () => clock,
    )
    launcher.toggle(drums.id, 'sample-a')
    launcher.toggle(bass.id, 'bass')
    const firstQueue = launcher.view().map((lane) => lane.queued)
    launcher.scheduleUntil(0.18)
    clock = 0.5
    launcher.toggle(drums.id, 'sample-b')
    launcher.scheduleUntil(1.2)
    clock = 1.5
    launcher.stopLane(bass.id)
    launcher.scheduleUntil(2.2)
    const output = await context.startRendering()
    const level = (channel: number, time: number) =>
      output.getChannelData(channel)[Math.round(time * rate)]
    return {
      firstQueue,
      before: level(0, 0.04),
      trimmed: level(0, 0.1),
      scaled: level(0, 0.8),
      simultaneous: level(1, 0.1),
      beforeSwitch: level(0, 1.035),
      switched: level(0, 1.295),
      afterFade: level(0, 1.8),
      bassRepeats: level(1, 1.2),
      stopped: level(1, 2.06),
      nextPass: level(0, 2.8),
    }
  })
  expect(result.firstQueue).toEqual(['sample-a', 'bass'])
  expect(result.before).toBe(0)
  expect(result.stopped).toBe(0)
  const expected = {
    trimmed: 0.2,
    scaled: 0.4,
    simultaneous: 0.3,
    beforeSwitch: 0.4,
    switched: -0.2,
    afterFade: -0.4,
    bassRepeats: 0.3,
    nextPass: -0.4,
  }
  // Browser resamplers introduce slightly different ripple on stretched clips.
  for (const [name, level] of Object.entries(expected)) {
    expect(Math.abs(result[name as keyof typeof expected] - level), name).toBeLessThan(0.002)
  }
})
