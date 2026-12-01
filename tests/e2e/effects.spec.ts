import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { readBackup } from '../../src/project/archive'

test('chooses a sidechain from the rack, keeps it across presets, undo and project reload', async ({
  page,
}) => {
  await page.goto('http://127.0.0.1:4174/studio/?demo=night-signal')
  const saved = page.getByText('Saved locally', { exact: true })
  await expect(saved).toBeVisible()
  await page.getByRole('button', { name: 'Effects for Sub bass', exact: true }).click()
  const panel = page.getByRole('region', { name: 'Track effects' })
  await panel.getByRole('button', { name: 'Add effect', exact: true }).click()
  const library = page.getByRole('dialog', { name: 'Effect library', exact: true })
  await library.getByRole('searchbox').fill('sidechain')
  await library.getByRole('button', { name: 'Add Compressor', exact: true }).click()

  const source = panel.getByRole('combobox', { name: 'Sidechain source', exact: true })
  await expect(source).toHaveValue('')
  await expect(source.getByRole('option', { name: 'Sub bass', exact: true })).toHaveCount(0)
  await source.selectOption({ label: 'Pulse drums' })
  const drums = await source.inputValue()
  await panel.getByRole('button', { name: 'Stage presets for Compressor', exact: true }).click()
  await page.getByRole('button', { name: 'Apply Kick ducking', exact: true }).click()
  const threshold = panel.getByRole('spinbutton', { name: 'Threshold (dB)', exact: true })
  await expect(threshold).toHaveValue('-24')
  await expect(source).toHaveValue(drums)

  const pause = page.getByRole('button', { name: 'Pause playback', exact: true })
  await page.getByRole('button', { name: 'Play arrangement', exact: true }).click()
  await expect(pause).toBeVisible()
  await source.selectOption({ label: 'Velvet keys' })
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(source).toHaveValue(drums)
  await pause.click()
  await expect(saved).toBeVisible()
  await page.reload()
  await expect(saved).toBeVisible({ timeout: 15000 })
  await page.getByRole('button', { name: 'Effects for Sub bass', exact: true }).click()
  await expect(source).toHaveValue(drums)
  await expect(threshold).toHaveValue('-24')
})

test('edits parametric EQ bands in the expanded editor and reads the live spectrum', async ({
  page,
}) => {
  await page.goto('http://127.0.0.1:4174/studio/?demo=night-signal')
  const saved = page.getByText('Saved locally', { exact: true })
  await expect(saved).toBeVisible()
  await page.getByRole('button', { name: 'Effects for Pulse drums', exact: true }).click()
  await page.getByRole('button', { name: 'Add effect', exact: true }).click()
  await page.getByRole('button', { name: 'Add Parametric EQ', exact: true }).click()
  await page.getByRole('button', { name: 'Expand EQ editor', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Parametric EQ', exact: true })
  const graph = dialog.getByRole('group', { name: 'EQ frequency response' })
  const point = graph.getByRole('button', { name: 'EQ band 2', exact: true })
  const frequency = dialog.getByLabel('Frequency (Hz)', { exact: true })
  const gain = dialog.getByLabel('Band gain (dB)', { exact: true })
  const box = (await point.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 38, box.y + box.height / 2 - 38, { steps: 6 })
  await page.mouse.up()
  await expect(point).toHaveAttribute('aria-pressed', 'true')
  const movedFrequency = await frequency.inputValue()
  expect(Number(movedFrequency)).toBeGreaterThan(1000)
  expect(Number(await gain.inputValue())).toBeGreaterThan(3)
  await dialog.getByRole('button', { name: 'Undo last edit', exact: true }).click()
  await expect(frequency).toHaveValue('1000')
  await expect(gain).toHaveValue('0')
  await dialog.getByRole('button', { name: 'Redo last edit', exact: true }).click()
  await expect(frequency).toHaveValue(movedFrequency)

  await dialog.getByRole('button', { name: 'Select band 1', exact: true }).click()
  await dialog.getByLabel('Shape', { exact: true }).selectOption('highpass')
  await dialog.getByLabel('Slope', { exact: true }).selectOption('24')
  const enabled = dialog.getByRole('button', { name: 'Enable EQ band', exact: true })
  await enabled.click()
  await expect(enabled).toHaveAttribute('aria-pressed', 'false')
  await enabled.click()

  await dialog.getByRole('button', { name: 'Add band', exact: true }).click()
  await expect(graph.getByRole('button')).toHaveCount(4)
  await dialog.getByRole('button', { name: 'Remove EQ band', exact: true }).click()
  await expect(graph.getByRole('button')).toHaveCount(3)
  await dialog.getByRole('button', { name: 'Play EQ playback', exact: true }).click()
  const canvas = graph.locator('canvas')
  await expect(canvas).toHaveAttribute('data-spectrum', 'live')
  await dialog.getByLabel('Spectrum', { exact: true }).selectOption('off')
  await expect(canvas).toHaveAttribute('data-spectrum', 'idle')
  await dialog.getByRole('button', { name: 'Pause EQ playback', exact: true }).click()
  await dialog.getByRole('button', { name: 'Close dialog', exact: true }).click()
  await expect(saved).toBeVisible()

  await page.reload()
  await expect(saved).toBeVisible()
  await page.getByRole('button', { name: 'Effects for Pulse drums', exact: true }).click()
  await expect(page.getByLabel('Shape', { exact: true })).toHaveValue('highpass')
  await expect(page.getByLabel('Slope', { exact: true })).toHaveValue('24')
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  const ready = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download backup', exact: true }).click()
  const bytes = await readFile((await (await ready).path())!)
  const { project } = await readBackup(new Blob([new Uint8Array(bytes)]))
  expect(project.tracks[0].effects?.[0]).toMatchObject({
    kind: 'parametric',
    bands: [
      { shape: 'highpass', slope: 24, enabled: true },
      { frequency: Number(movedFrequency) },
      { shape: 'highshelf' },
    ],
  })
})

test('build, reorder and bypass an effect chain, reopen it, and download the stem', async ({
  page,
}) => {
  await page.goto('http://127.0.0.1:4174/studio/?demo=night-signal')
  const saved = page.getByText('Saved locally', { exact: true })
  await expect(saved).toBeVisible()
  await page.getByRole('button', { name: 'Effects for Pulse drums', exact: true }).click()
  const panel = page.getByRole('region', { name: 'Track effects' })
  const browser = page.getByRole('dialog', { name: 'Effect library' })
  const chain = panel.getByRole('list', { name: 'Effects chain' })
  const add = async (name: string) => {
    await panel.getByRole('button', { name: 'Add effect', exact: true }).click()
    await browser.getByRole('searchbox', { name: 'Search effects' }).fill(name)
    await browser.getByRole('button', { name: 'Add ' + name, exact: true }).click()
  }
  await add('Three-band EQ')
  await add('Echo')
  const echo = panel.getByRole('region', { name: 'Echo' })
  await echo.getByLabel('Delay (ms)', { exact: true }).fill('100')
  await echo.getByLabel('Delay (ms)', { exact: true }).press('Enter')
  await echo.getByRole('button', { name: 'Move Echo earlier' }).click()
  await expect(chain.getByRole('listitem')).toHaveText(['Echo', 'Three-band EQ'])
  await chain.getByRole('button', { name: 'Enable Echo' }).click()
  await expect(chain.getByRole('button', { name: 'Enable Echo' })).toHaveAttribute(
    'aria-pressed',
    'false',
  )
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(chain.getByRole('button', { name: 'Enable Echo' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(saved).toBeVisible()
  await page.reload()
  await expect(saved).toBeVisible()
  await page.getByRole('button', { name: 'Effects', exact: true }).click()
  await expect(chain.getByRole('listitem')).toHaveText(['Echo', 'Three-band EQ'])
  await expect(echo.getByLabel('Delay (ms)', { exact: true })).toHaveValue('100')

  await page.getByRole('button', { name: 'Play arrangement' }).click()
  await expect(page.getByRole('button', { name: 'Pause playback' })).toBeVisible()
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  const stemReady = page.waitForEvent('download')
  await panel.getByRole('button', { name: 'Export stem' }).click()
  await page
    .getByRole('dialog', { name: 'Export track' })
    .getByRole('button', { name: 'Export WAV', exact: true })
    .click()
  const stem = await stemReady
  expect(stem.suggestedFilename()).toBe('Night Signal — Pulse drums.wav')
  const audio = await readFile((await stem.path())!)
  expect(audio.toString('ascii', 0, 4)).toBe('RIFF')
  expect(audio.readUInt16LE(22)).toBe(2)
  expect(audio.subarray(44).some((byte) => byte !== 0)).toBe(true)
  expect(audio.length).toBeGreaterThan(44 + 4 * Math.ceil(((32 * 60) / 108) * 44100))

  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  const backupReady = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download backup', exact: true }).click()
  const backup = await readFile((await (await backupReady).path())!)
  const { project } = await readBackup(new Blob([new Uint8Array(backup)]))
  expect(project.tracks[0].effects?.map((e) => e.kind)).toEqual(['delay', 'eq'])
})

test('quantize a selected MIDI note without shifting the others and undo the edit', async ({
  page,
}) => {
  await page.goto('http://127.0.0.1:4174/studio/?demo=night-signal')
  await expect(page.getByText('Saved locally', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Piano roll', exact: true }).click()
  const lane = page.getByRole('button', { name: 'Add C4 note', exact: true })
  const bounds = (await lane.boundingBox())!
  await lane.click({ position: { x: (bounds.width * 0.8) / 16, y: 6 } })
  await expect(page.getByRole('button', { name: 'C4 at beat 1.75', exact: true })).toBeAttached()
  await expect(page.getByRole('button', { name: 'A4 at beat 1.5', exact: true })).toBeAttached()
  await page.getByLabel('Quantize grid').selectOption('1')
  await page.getByRole('button', { name: 'Quantize note', exact: true }).click()
  await expect(page.getByRole('button', { name: 'C4 at beat 2', exact: true })).toBeAttached()
  await expect(page.getByRole('button', { name: 'A4 at beat 1.5', exact: true })).toBeAttached()
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(page.getByRole('button', { name: 'C4 at beat 1.75', exact: true })).toBeAttached()
})

test('filters the library and reuses a saved chain while preserving stage bypass', async ({
  page,
}) => {
  await page.goto('http://127.0.0.1:4174/studio/?demo=night-signal')
  const saved = page.getByText('Saved locally', { exact: true })
  await expect(saved).toBeVisible()
  await page.getByRole('button', { name: 'Effects for Pulse drums', exact: true }).click()
  const panel = page.getByRole('region', { name: 'Track effects' })
  const chain = panel.getByRole('list', { name: 'Effects chain' })
  await panel.getByRole('button', { name: 'Add effect', exact: true }).click()
  const library = page.getByRole('dialog', { name: 'Effect library' })
  await expect(library.getByRole('listitem')).toHaveCount(18)
  const art = await library.getByRole('listitem').evaluateAll((rows) =>
    rows.map((row) => {
      const image = getComputedStyle(row, '::before')
      return [image.backgroundImage, image.backgroundPosition]
    }),
  )
  expect(art.every(([image]) => image.includes('.webp'))).toBe(true)
  expect(new Set(art.map(([sheet, position]) => sheet + ' ' + position)).size).toBe(18)
  await library.getByRole('button', { name: 'Modulation', exact: true }).click()
  await expect(library.getByRole('listitem')).toHaveCount(4)
  await library.getByRole('searchbox').fill('flange')
  await expect(library.getByRole('listitem')).toHaveCount(1)
  await library.getByRole('button', { name: 'Add Flanger', exact: true }).click()
  await expect(chain.getByRole('listitem')).toHaveText(['Flanger'])

  const presets = page.getByRole('dialog', { name: 'Effect presets' })
  await panel.getByRole('button', { name: 'Presets', exact: true }).click()
  await expect(presets.getByRole('listitem')).toHaveCount(32)
  await presets.getByRole('searchbox').fill('garage')
  await presets.getByRole('button', { name: 'Apply Garage drive', exact: true }).click()
  const expected = ['Pass filters', 'Hard distortion', 'Peak limiter']
  await expect(chain.getByRole('listitem')).toHaveText(expected)
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(chain.getByRole('listitem')).toHaveText(['Flanger'])
  await page.getByRole('button', { name: 'Redo', exact: true }).click()
  await expect(chain.getByRole('listitem')).toHaveText(expected)
  await chain.getByRole('button', { name: 'Hard distortion', exact: true }).click()
  await panel.getByRole('slider', { name: 'Drive (dB) slider', exact: true }).press('ArrowRight')
  await expect(panel.getByRole('spinbutton', { name: 'Drive (dB)', exact: true })).toHaveValue(
    '19.5',
  )

  const gate = chain.getByRole('button', { name: 'Enable Peak limiter', exact: true })
  await gate.click()
  const bypass = panel.getByRole('button', { name: 'Bypass chain', exact: true })
  await bypass.click()
  await expect(bypass).toHaveAttribute('aria-pressed', 'true')
  await bypass.click()
  await expect(gate).toHaveAttribute('aria-pressed', 'false')
  await panel.getByRole('button', { name: 'Presets', exact: true }).click()
  await presets.getByRole('textbox', { name: 'Preset name' }).fill('Punch and grit')
  await presets.getByRole('button', { name: 'Save chain' }).click()
  await expect(presets.getByRole('status')).toHaveText('Saved Punch and grit')
  await presets.getByRole('button', { name: 'Close dialog' }).click()
  await expect(saved).toBeVisible()
  await page.reload()
  await expect(saved).toBeVisible()
  await page.getByRole('button', { name: 'Effects for Velvet keys', exact: true }).click()
  await expect(panel.getByText('This track is dry', { exact: true })).toBeVisible()
  await panel.getByRole('button', { name: 'Presets', exact: true }).click()
  await presets.getByRole('button', { name: 'Saved', exact: true }).click()
  await presets.getByRole('button', { name: 'Apply Punch and grit', exact: true }).click()
  await expect(chain.getByRole('listitem')).toHaveText(expected)
  await expect(gate).toHaveAttribute('aria-pressed', 'false')
  await chain.getByRole('button', { name: 'Hard distortion', exact: true }).click()
  await expect(panel.getByRole('spinbutton', { name: 'Drive (dB)', exact: true })).toHaveValue(
    '19.5',
  )
  await panel.getByRole('button', { name: 'Bypass chain', exact: true }).click()
  await expect(saved).toBeVisible()
  await page.reload()
  await expect(saved).toBeVisible()
  await page.getByRole('button', { name: 'Effects for Velvet keys', exact: true }).click()
  await expect(bypass).toHaveAttribute('aria-pressed', 'true')
})

test('finds chains by category, genre and processor, then applies a stage preset in place', async ({
  page,
}) => {
  await page.goto('http://127.0.0.1:4174/studio/?demo=night-signal')
  const saved = page.getByText('Saved locally', { exact: true })
  await expect(saved).toBeVisible()
  await page.getByRole('button', { name: 'Effects for Pulse drums', exact: true }).click()
  const panel = page.getByRole('region', { name: 'Track effects', exact: true })
  const chain = panel.getByRole('list', { name: 'Effects chain', exact: true })
  await panel.getByRole('button', { name: 'Presets', exact: true }).click()
  const browser = page.getByRole('dialog', { name: 'Effect presets', exact: true })
  const category = browser.getByRole('combobox', { name: 'Preset category' })
  await category.selectOption('Bass')
  await expect(browser.getByRole('listitem')).toHaveCount(5)
  await browser.getByRole('searchbox').fill('dubstep phaser')
  await expect(browser.getByRole('listitem')).toHaveCount(1)
  await expect(
    browser.getByText('Parametric EQ › Hard distortion › Phaser › Peak limiter'),
  ).toBeVisible()
  await browser.getByRole('button', { name: 'Apply Dubstep bass growl', exact: true }).click()
  const order = ['Parametric EQ', 'Hard distortion', 'Phaser', 'Peak limiter']
  await expect(chain.getByRole('listitem')).toHaveText(order)

  const eqPower = chain.getByRole('button', { name: 'Enable Parametric EQ', exact: true })
  await eqPower.click()
  const frequency = panel.getByRole('spinbutton', { name: 'Frequency (Hz)', exact: true })
  await expect(frequency).toHaveValue('125')
  await panel.getByRole('button', { name: 'Stage presets for Parametric EQ', exact: true }).click()
  const stageBrowser = page.getByRole('dialog', { name: 'Parametric EQ presets', exact: true })
  await expect(stageBrowser.getByRole('listitem')).toHaveCount(3)
  await stageBrowser.getByRole('searchbox').fill('mains')
  await expect(stageBrowser.getByRole('listitem')).toHaveCount(1)
  await stageBrowser.getByRole('button', { name: 'Apply Mains hum notches', exact: true }).click()
  await expect(frequency).toHaveValue('50')
  await expect(panel.getByLabel('Shape', { exact: true })).toHaveValue('notch')
  await expect(eqPower).toHaveAttribute('aria-pressed', 'false')
  await expect(chain.getByRole('listitem')).toHaveText(order)
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(frequency).toHaveValue('125')
  await page.getByRole('button', { name: 'Redo', exact: true }).click()
  await expect(frequency).toHaveValue('50')

  await expect(saved).toBeVisible()
  await page.reload()
  await expect(saved).toBeVisible()
  await page.getByRole('button', { name: 'Effects for Pulse drums', exact: true }).click()
  await expect(chain.getByRole('listitem')).toHaveText(order)
  await expect(frequency).toHaveValue('50')
  await expect(eqPower).toHaveAttribute('aria-pressed', 'false')
})

test('finds both rhythm effects, edits a preset, and keeps the settings in a project backup', async ({
  page,
}) => {
  await page.goto('http://127.0.0.1:4174/studio/?demo=night-signal')
  const saved = page.getByText('Saved locally', { exact: true })
  await expect(saved).toBeVisible()
  await page.getByRole('button', { name: 'Effects for Pulse drums', exact: true }).click()
  const panel = page.getByRole('region', { name: 'Track effects' })
  const library = page.getByRole('dialog', { name: 'Effect library' })
  for (const [search, name] of [
    ['halftime', 'Half Speed'],
    ['gross beat', 'Beat Remap'],
  ]) {
    await panel.getByRole('button', { name: 'Add effect', exact: true }).click()
    await library.getByRole('searchbox').fill(search)
    await library.getByRole('button', { name: 'Add ' + name, exact: true }).click()
    if (name === 'Half Speed') {
      await panel.getByRole('combobox', { name: 'Playback speed', exact: true }).selectOption('2')
      await panel.getByRole('combobox', { name: 'Frequency focus', exact: true }).selectOption('2')
      await expect(panel.getByLabel('Crossover (Hz)', { exact: true })).toBeVisible()
    }
  }
  await panel.getByRole('button', { name: 'Stage presets for Beat Remap' }).click()
  await page.getByRole('button', { name: 'Apply Reverse answers', exact: true }).click()
  const grid = panel.getByRole('group', { name: 'Beat Remap steps' })
  await expect(grid.getByRole('button')).toHaveCount(16)
  await grid.getByRole('button', { name: 'Step 8, Reverse', exact: true }).click()
  const mode = panel.getByRole('combobox', { name: 'Playback mode', exact: true })
  await expect(mode).toHaveValue('reverse')
  await mode.selectOption('repeat')
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(mode).toHaveValue('reverse')
  await mode.selectOption('stutter')
  await panel.getByRole('combobox', { name: 'Source slices back', exact: true }).selectOption('3')
  const level = panel.getByLabel('Step level (%)', { exact: true })
  await level.fill('42')
  await level.press('Enter')
  await page.getByRole('button', { name: 'Play arrangement', exact: true }).click()
  await page.getByRole('button', { name: 'Pause playback', exact: true }).click()
  await expect(saved).toBeVisible()
  await page.reload()
  await expect(saved).toBeVisible()
  await page.getByRole('button', { name: 'Effects for Pulse drums', exact: true }).click()
  await panel.getByRole('button', { name: 'Beat Remap', exact: true }).click()
  await grid.getByRole('button', { name: 'Step 8, Stutter', exact: true }).click()
  await expect(level).toHaveValue('42')
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download backup', exact: true }).click()
  const bytes = await readFile((await (await download).path())!)
  const { project } = await readBackup(new Blob([new Uint8Array(bytes)]))
  const effects = project.tracks.find((track) => track.name === 'Pulse drums')!.effects
  expect(effects?.find((effect) => effect.kind === 'half-speed')?.params).toMatchObject({
    rate: 2,
    band: 2,
  })
  expect(effects?.find((effect) => effect.kind === 'beat-remap')?.steps[7]).toEqual({
    mode: 'stutter',
    lookback: 3,
    gain: 42,
  })
})
