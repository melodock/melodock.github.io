import { expect, test } from '@playwright/test'

test('returns to bar one after playback and can repeat the whole arrangement', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('http://127.0.0.1:4174/studio/?demo=night-signal')
  await expect(page.getByText('Saved locally', { exact: true })).toBeVisible()
  const ruler = page.getByRole('slider', { name: 'Bar ruler' })
  const clock = page.getByLabel('Bar beat sixteenth')
  const timeline = page.locator('.timeline-scroll')
  const scrollPosition = () => timeline.evaluate((node) => node.scrollLeft)
  const play = page.getByRole('button', { name: 'Play arrangement' })
  const pause = page.getByRole('button', { name: 'Pause playback' })
  async function playLastBar() {
    for (let bar = 0; bar < 7; bar++) await ruler.press('Shift+ArrowRight')
    await expect(ruler).toHaveAttribute('aria-valuenow', '28')
    await expect.poll(scrollPosition).toBeGreaterThan(0)
    await play.click()
    await expect(pause).toBeVisible()
  }

  await playLastBar()
  await expect(play).toBeVisible()
  await expect(clock).toHaveText('01.01.01')
  await expect(ruler).toHaveAttribute('aria-valuenow', '0')
  await expect.poll(scrollPosition).toBe(0)

  await page.getByRole('button', { name: 'Loop playback' }).click()
  await expect(page.getByRole('slider', { name: 'Loop start' })).toHaveAttribute(
    'aria-valuenow',
    '0',
  )
  await expect(page.getByRole('slider', { name: 'Loop end' })).toHaveAttribute(
    'aria-valuenow',
    '32',
  )
  await playLastBar()
  await expect.poll(async () => Number(await ruler.getAttribute('aria-valuenow'))).toBeLessThan(8)
  await expect(pause).toBeVisible()
  await expect.poll(scrollPosition).toBe(0)
})

test('loop with a dragged range, seek into it, disable during playback and restore after reload', async ({
  page,
}) => {
  await page.goto('http://127.0.0.1:4174/studio/?demo=night-signal')
  await expect(page.getByText('Saved locally', { exact: true })).toBeVisible()
  const toggle = page.getByRole('button', { name: 'Loop playback' })
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  await toggle.click()

  const lane = page.getByLabel('Loop range ruler')
  const start = page.getByRole('slider', { name: 'Loop start' })
  const finish = page.getByRole('slider', { name: 'Loop end' })
  const ruler = page.getByRole('slider', { name: 'Bar ruler' })
  await expect(start).toHaveAttribute('aria-valuenow', '0')
  await expect(finish).toHaveAttribute('aria-valuenow', '32')
  const box = (await lane.boundingBox())!
  const beatWidth = box.width / Number(await ruler.getAttribute('aria-valuemax'))
  await page.mouse.move(box.x + beatWidth * 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + beatWidth * 4, box.y + box.height / 2, { steps: 8 })
  await page.mouse.up()

  await expect(start).toHaveAttribute('aria-valuenow', '2')
  await expect(finish).toHaveAttribute('aria-valuenow', '4')
  await finish.press('ArrowRight')
  await expect(finish).toHaveAttribute('aria-valuenow', '4.25')
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(finish).toHaveAttribute('aria-valuenow', '4')
  await page.getByRole('button', { name: 'Redo', exact: true }).click()
  await expect(finish).toHaveAttribute('aria-valuenow', '4.25')

  await ruler.click({ position: { x: beatWidth * 7, y: 10 } })
  await expect(ruler).toHaveAttribute('aria-valuenow', '7')
  await page.getByRole('button', { name: 'Play arrangement' }).click()
  const playhead = async () => Number(await ruler.getAttribute('aria-valuenow'))
  await expect.poll(playhead).toBeLessThan(4)
  // Sample faster than the short interval near either end of the loop.
  await expect.poll(playhead, { intervals: [40] }).toBeGreaterThan(3.5)
  await expect.poll(playhead, { intervals: [40] }).toBeLessThan(3)
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  await expect.poll(playhead).toBeGreaterThan(4.25)
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  await page.keyboard.press('l')
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('Saved locally', { exact: true })).toBeVisible()
  await page.reload()
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
  await expect(start).toHaveAttribute('aria-valuenow', '2')
  await expect(finish).toHaveAttribute('aria-valuenow', '4.25')
})

test('double-click outside the loop clears the range and seeks without interrupting playback', async ({
  page,
}) => {
  await page.goto('http://127.0.0.1:4174/studio/?demo=night-signal')
  const saved = page.getByText('Saved locally', { exact: true })
  await expect(saved).toBeVisible()
  const toggle = page.getByRole('button', { name: 'Loop playback' })
  const ruler = page.getByRole('slider', { name: 'Bar ruler' })
  const lane = page.getByLabel('Loop range ruler')
  await toggle.click()
  const box = (await ruler.boundingBox())!
  const unit = box.width / Number(await ruler.getAttribute('aria-valuemax'))
  const range = (await lane.boundingBox())!
  await page.mouse.move(range.x + unit, range.y + range.height / 2)
  await page.mouse.down()
  await page.mouse.move(range.x + 4 * unit, range.y + range.height / 2, { steps: 4 })
  await page.mouse.up()
  await expect(page.getByRole('slider', { name: 'Loop end' })).toHaveAttribute('aria-valuenow', '4')
  await ruler.dblclick({ position: { x: 2 * unit, y: 10 } })
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Play arrangement' }).click()
  await ruler.dblclick({ position: { x: 7 * unit, y: 10 } })
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  await expect(lane).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Pause playback' })).toBeVisible()
  await expect
    .poll(async () => Number(await ruler.getAttribute('aria-valuenow')))
    .toBeGreaterThanOrEqual(7)
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(lane).toBeVisible()
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Redo', exact: true }).click()
  await expect(lane).toHaveCount(0)
  await expect(saved).toBeVisible()
  await page.reload()
  await expect(lane).toHaveCount(0)
  await toggle.click()
  await page.getByRole('button', { name: 'Clear loop range' }).press('Enter')
  await expect(lane).toHaveCount(0)
})
