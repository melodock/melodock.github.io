import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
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

test('launches demo scenes and saves, renames, prunes and restores a custom scene', async ({
  page,
}) => {
  await page.goto(studio)
  const saved = page.getByText('Saved locally', { exact: true })
  await expect(saved).toBeVisible()
  const bpm = page.getByLabel('BPM', { exact: true })
  await bpm.fill('240')
  await bpm.press('Enter')
  const open = page.getByRole('button', { name: 'Open Loop Launcher', exact: true })
  const arrangement = page.getByRole('button', { name: 'Arrangement', exact: true })
  await open.click()
  const intro = page.getByRole('button', { name: 'Launch scene Intro', exact: true })
  const full = page.getByRole('button', { name: 'Launch scene Full groove', exact: true })
  await full.click()
  await expect(full).toContainText('Playing')
  const bass = page.getByRole('button', { name: 'Launch Low current', exact: true }).last()
  await expect(bass).toHaveAttribute('aria-pressed', 'true')
  await intro.click()
  await expect(intro).toContainText('Queued')
  await expect(bass).toHaveAttribute('data-state', 'Stopping')
  await expect(intro).toContainText('Playing')
  await expect(bass).toHaveAttribute('aria-pressed', 'false')

  const saveScene = page.getByRole('button', { name: 'Save scene', exact: true })
  const capture = page.getByRole('dialog', { name: 'Save scene', exact: true })
  await saveScene.click()
  await expect(capture).toContainText('2 tracks')
  await page.keyboard.press('Escape')
  await expect(capture).toHaveCount(0)
  await expect(intro).toContainText('Playing')
  await saveScene.click()
  await capture.getByLabel('Scene name', { exact: true }).fill('Late break')
  await capture.getByRole('button', { name: 'Save scene', exact: true }).click()

  const editScene = page.getByRole('dialog', { name: 'Edit scene', exact: true })
  await page.getByRole('button', { name: 'Edit scene Late break', exact: true }).click()
  await editScene.getByLabel('Scene name', { exact: true }).fill('Verse · بداهه')
  await editScene.getByRole('button', { name: 'Save name', exact: true }).click()
  const custom = page.getByRole('button', { name: 'Launch scene Verse · بداهه', exact: true })
  await expect(custom).toBeVisible()
  await expect(saved).toBeVisible()
  await page.reload()
  await open.click()
  await custom.click()
  await expect(custom).toContainText('Playing')

  await arrangement.click()
  const original = page.getByRole('button', { name: 'Pocket groove clip', exact: true }).first()
  await original.click({ position: { x: 12, y: 10 } })
  await page.keyboard.press('Delete')
  await expect(page.getByRole('button', { name: 'Pocket groove clip', exact: true })).toHaveCount(2)
  await open.click()
  const editCustom = page.getByRole('button', { name: 'Edit scene Verse · بداهه', exact: true })
  await editCustom.click()
  await expect(editScene).toContainText('1 track')
  await page.keyboard.press('Escape')
  await arrangement.click()
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await open.click()
  await editCustom.click()
  await expect(editScene).toContainText('2 tracks')
  await editScene.getByRole('button', { name: 'Delete scene', exact: true }).click()
  await expect(custom).toHaveCount(0)
  await expect(saved).toBeVisible()
  await page.reload()
  await open.click()
  await expect(custom).toHaveCount(0)
})

test('records a loop performance into editable tracks and reopens its audio', async ({ page }) => {
  await page.goto(studio)
  const saved = page.getByText('Saved locally', { exact: true })
  await expect(saved).toBeVisible()
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  await page.getByRole('button', { name: 'New session', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Untitled session', exact: true })).toBeVisible()
  const bpm = page.getByLabel('BPM', { exact: true })
  await bpm.fill('240')
  await bpm.press('Enter')
  const tone = (left: number, right: number) =>
    Buffer.from(
      wav([new Float32Array(24000).fill(left), new Float32Array(24000).fill(right)], 48000),
    )
  await page.getByLabel('Audio files').setInputFiles([
    { name: 'Left cue.wav', mimeType: 'audio/wav', buffer: tone(0.4, 0) },
    { name: 'Right cue.wav', mimeType: 'audio/wav', buffer: tone(0, 0.3) },
  ])
  await expect(page.getByRole('button', { name: 'Right cue clip', exact: true })).toBeAttached()
  await expect(saved).toBeVisible()
  await page.getByRole('button', { name: 'Open Loop Launcher', exact: true }).click()
  await page.getByRole('button', { name: 'Record performance', exact: true }).click()
  await expect(page.getByText('Launch a pad or scene to start.')).toBeVisible()
  const left = page.getByRole('button', { name: 'Launch Left cue', exact: true })
  const right = page.getByRole('button', { name: 'Launch Right cue', exact: true })
  await left.click()
  await expect(page.getByText('Recording performance', { exact: true })).toBeVisible()
  await right.click()
  await expect(right).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Finish take', exact: true }).click()
  const addedLeft = page.getByRole('button', { name: 'Left cue · Take clip', exact: true })
  const addedRight = page.getByRole('button', { name: 'Right cue · Take clip', exact: true })
  await expect(addedLeft.first()).toBeAttached()
  await expect(addedRight.first()).toBeAttached()
  const repeats = await addedLeft.count()
  expect(repeats).toBeGreaterThanOrEqual(2)
  await expect(page.getByRole('slider', { name: 'Bar ruler' })).toHaveAttribute(
    'aria-valuenow',
    '4',
  )
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(addedLeft).toHaveCount(0)
  await expect(addedRight).toHaveCount(0)
  await page.getByRole('button', { name: 'Redo', exact: true }).click()
  await expect(addedLeft).toHaveCount(repeats)
  await expect(saved).toBeVisible()
  await page.reload()
  await expect(addedLeft).toHaveCount(repeats)
  await expect(addedRight.first()).toBeAttached()
  await expect(saved).toBeVisible()

  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export WAV', exact: true }).click()
  const bytes = await readFile((await (await download).path())!)
  const rate = bytes.readUInt32LE(24)
  const sample = (when: number, channel: number) =>
    bytes.readInt16LE(44 + Math.round(when * rate) * 4 + channel * 2) / 32768
  expect(sample(0.75, 0)).toBe(0)
  expect(sample(1.25, 0)).toBeCloseTo(0.272, 3)
  expect(sample(1.25, 1)).toBe(0)
})

test('renders rate-matched loops, simultaneous lanes and bar-quantized transitions', async ({
  page,
}) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const launcherPath = '/src/audio/launcher.ts'
    const projectPath = '/src/project/model.ts'
    const takePath = '/src/audio/loop-take.ts'
    const enginePath = '/src/audio/engine.ts'
    const { createLoopLauncher }: typeof import('../../src/audio/launcher') = await import(
      launcherPath
    )
    const { makeTrack, newProject }: typeof import('../../src/project/model') = await import(
      projectPath
    )
    const { renderLoopTake }: typeof import('../../src/audio/loop-take') = await import(takePath)
    const { renderMix }: typeof import('../../src/audio/engine') = await import(enginePath)
    const project = newProject()
    project.bpm = 240
    project.master = 1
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
        seconds: 2,
      },
    ]
    project.tracks.push(drums, bass)
    const rate = 48000
    const context = new OfflineAudioContext(2, rate * 3, rate)
    const first = context.createBuffer(2, rate, rate)
    const second = context.createBuffer(2, rate, rate)
    const low = context.createBuffer(2, rate * 2, rate)
    first.getChannelData(0).fill(0.05).fill(0.4, 6000, 12000).fill(0.8, 12000, 18000)
    second.getChannelData(0).fill(-0.4)
    low.getChannelData(1).fill(0.3, 0, rate).fill(0.5, rate)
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
    launcher.beginTake()
    launcher.toggle(drums.id, 'sample-a')
    launcher.toggle(bass.id, 'bass')
    const firstQueue = launcher.view().map((lane) => lane.queued)
    launcher.scheduleUntil(0.18)
    clock = 0.5
    const secondPad = { trackId: drums.id, clipId: 'sample-b' }
    launcher.launchScene([secondPad, { trackId: bass.id, clipId: 'bass' }])
    launcher.scheduleUntil(1.2)
    clock = 1.5
    launcher.launchScene([secondPad])
    launcher.scheduleUntil(2.2)
    clock = 2.6
    const take = launcher.finishTake()!
    const output = await context.startRendering()
    const level = (channel: number, time: number) =>
      output.getChannelData(channel)[Math.round(time * rate)]
    const { assets, clips } = await renderLoopTake(take, project.bpm, 12)
    const takeMix = await renderMix(
      {
        ...project,
        tracks: project.tracks.map((track) => ({ ...track, clips: clips.get(track.id)! })),
      },
      new Map(Array.from(assets, ([id, audio]) => [id, audio.buffer])),
      rate,
      6,
    )
    const matchesLive = [0.1, 0.8, 1.035, 1.295, 1.8, 2.035, 2.06, 2.5].every((time) =>
      [0, 1].every((channel) => {
        const captured =
          takeMix.getChannelData(channel)[Math.round((3 + time - take.origin) * rate)]
        return Math.abs(captured - level(channel, time)) < 0.003
      }),
    )
    const bassClips = clips.get(bass.id)!
    return {
      firstQueue,
      before: level(0, 0.04),
      trimmed: level(0, 0.1),
      scaled: level(0, 0.8),
      simultaneous: level(1, 0.1),
      beforeSwitch: level(0, 1.035),
      switched: level(0, 1.295),
      afterFade: level(0, 1.8),
      bassRestarts: level(1, 1.2),
      bassBeforeStop: level(1, 2.035),
      stopped: level(1, 2.06),
      nextPass: level(0, 2.8),
      matchesLive,
      capturedStarts: clips.get(drums.id)!.map((clip) => clip.start),
      deduplicated: bassClips[0].asset === bassClips[1].asset,
      afterTake: takeMix.getChannelData(0)[Math.round(5.6 * rate)],
    }
  })
  expect(result.firstQueue).toEqual(['sample-a', 'bass'])
  expect(result.before).toBe(0)
  expect(result.stopped).toBe(0)
  expect(result.capturedStarts).toEqual([12, 16, 20])
  expect(result.matchesLive).toBe(true)
  expect(result.deduplicated).toBe(true)
  expect(result.afterTake).toBe(0)
  const expected = {
    trimmed: 0.2,
    scaled: 0.4,
    simultaneous: 0.3,
    beforeSwitch: 0.4,
    switched: -0.2,
    afterFade: -0.4,
    bassRestarts: 0.3,
    bassBeforeStop: 0.3,
    nextPass: -0.4,
  }
  // Browser resamplers introduce slightly different ripple on stretched clips.
  for (const [name, level] of Object.entries(expected)) {
    expect(Math.abs(result[name as keyof typeof expected] - level), name).toBeLessThan(0.002)
  }
})
