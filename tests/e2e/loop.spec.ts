import { expect, test } from '@playwright/test'

test('loop with a dragged range, seek into it, disable during playback and restore after reload', async ({
  page,
}) => {
  await page.goto('http://127.0.0.1:4174/studio/')
  await expect(page.getByText('Saved locally', { exact: true })).toBeVisible()
  const toggle = page.getByRole('button', { name: 'Loop playback' })
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  await toggle.click()

  const lane = page.getByLabel('Loop range ruler')
  const start = page.getByRole('slider', { name: 'Loop start' })
  const finish = page.getByRole('slider', { name: 'Loop end' })
  const ruler = page.getByRole('slider', { name: 'Bar ruler' })
  await expect(start).toHaveAttribute('aria-valuenow', '0')
  await expect(finish).toHaveAttribute('aria-valuenow', '4')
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
