import { expect, test, type Page } from '@playwright/test'

const studio = 'http://127.0.0.1:4174/studio/'

async function start(page: Page, demo = '?demo=night-signal') {
  await page.goto(studio + demo)
  await expect(page.getByText('Saved locally', { exact: true })).toBeVisible({ timeout: 20000 })
}

function view(page: Page) {
  return page.locator('.timeline-scroll').evaluate((area) => {
    const timeline = getComputedStyle(area.querySelector('.timeline')!)
    return {
      unit: Number.parseFloat(timeline.getPropertyValue('--beat')),
      gutter: Number.parseFloat(timeline.getPropertyValue('--gutter')),
      left: area.scrollLeft,
      width: area.clientWidth,
      x: area.getBoundingClientRect().left,
    }
  })
}

test('zooms around the pointer, keeps two-finger scrolling, and fits the entire demo', async ({
  page,
}) => {
  await start(page, '')
  const scroller = page.locator('.timeline-scroll')
  const ruler = page.getByRole('slider', { name: 'Bar ruler' })
  await page.getByRole('button', { name: 'Go to Window refrain', exact: true }).click()
  await expect(ruler).toHaveAttribute('aria-valuenow', '24')
  await scroller.evaluate((area) => (area.scrollLeft = 200))
  const before = await view(page)
  const anchor = 360
  const x = before.x + before.gutter + anchor
  const consumed = await scroller.evaluate((area, x) => {
    // Wheel events from a trackpad can arrive together before React paints the new scale.
    const events = [-83.18, -83.18].map(
      (deltaY) => new WheelEvent('wheel', { deltaY, ctrlKey: true, clientX: x, cancelable: true }),
    )
    return events.map((event) => !area.dispatchEvent(event))
  }, x)
  expect(consumed).toEqual([true, true])
  await expect.poll(async () => (await view(page)).unit / before.unit).toBeCloseTo(2, 2)
  const after = await view(page)
  expect((after.left + anchor) / after.unit).toBeCloseTo((before.left + anchor) / before.unit, 1)
  await expect(ruler).toHaveAttribute('aria-valuenow', '24')

  const bounds = (await scroller.boundingBox())!
  await page.mouse.move(x, bounds.y + 80)
  await page.mouse.wheel(120, 0)
  await expect.poll(async () => (await view(page)).left).toBeGreaterThan(after.left + 60)
  expect((await view(page)).unit).toBe(after.unit)
  const scrolled = await view(page)
  await scroller.dispatchEvent('wheel', { shiftKey: true, deltaY: 60, cancelable: true })
  await expect.poll(async () => (await view(page)).left).toBeGreaterThan(scrolled.left + 30)

  await ruler.press('0')
  await expect.poll(async () => (await view(page)).unit).toBeCloseTo(before.unit, 2)
  await ruler.press('+')
  await expect.poll(async () => (await view(page)).unit).toBeCloseTo(before.unit * 1.5, 2)
  await page.getByRole('button', { name: 'Zoom out', exact: true }).click()
  await expect.poll(async () => (await view(page)).unit).toBeCloseTo(before.unit, 2)
  await page.getByRole('button', { name: 'Fit arrangement', exact: true }).click()
  await expect.poll(async () => (await view(page)).left).toBe(0)
  const fitted = await view(page)
  expect(fitted.unit * 80).toBeLessThanOrEqual(fitted.width - fitted.gutter)
  expect(fitted.unit * 80).toBeGreaterThan(fitted.width - fitted.gutter - 20)
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeDisabled()
})

test('handles Safari gesture scale once, independently of ordinary wheel events', async ({
  page,
}) => {
  await start(page)
  const scroller = page.locator('.timeline-scroll')
  const before = await view(page)
  const anchor = 270
  const prevented = await scroller.evaluate(
    (area, x) => {
      function gesture(name: string, scale: number) {
        const event = Object.assign(new Event(name, { cancelable: true }), { clientX: x, scale })
        return !area.dispatchEvent(event)
      }
      const start = gesture('gesturestart', 1)
      const change = gesture('gesturechange', 1.5)
      area.dispatchEvent(
        new WheelEvent('wheel', { ctrlKey: true, deltaY: -90, clientX: x, cancelable: true }),
      )
      gesture('gestureend', 1.5)
      return [start, change]
    },
    before.x + before.gutter + anchor,
  )
  expect(prevented).toEqual([true, true])
  await expect.poll(async () => (await view(page)).unit).toBeCloseTo(before.unit * 1.5, 2)
  const after = await view(page)
  expect((after.left + anchor) / after.unit).toBeCloseTo(anchor / before.unit, 1)
})

test('touch pinch above an audio clip zooms without dragging or seeking', async ({
  browser,
  browserName,
}) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
  try {
    await start(page)
    const before = await view(page)
    const clip = page.getByRole('button', { name: 'Pocket groove clip', exact: true }).first()
    const y = (await clip.boundingBox())!.y + 22
    const x = before.x + before.gutter + 110
    if (browserName === 'chromium') {
      const session = await page.context().newCDPSession(page)
      const points = (spread: number) => [
        { x: x - spread, y, id: 1 },
        { x: x + spread, y, id: 2 },
      ]
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: points(26),
      })
      await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(52) })
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    } else {
      await clip.evaluate(
        (target, { x, y }) => {
          function touch(type: string, spread: number) {
            const touches = spread
              ? [-spread, spread].map((dx) => ({ target, clientX: x + dx, clientY: y }))
              : []
            target.dispatchEvent(
              Object.assign(new Event(type, { bubbles: true, cancelable: true }), { touches }),
            )
          }
          touch('touchstart', 26)
          touch('touchmove', 52)
          touch('touchend', 0)
        },
        { x, y },
      )
    }
    await expect.poll(async () => (await view(page)).unit).toBeCloseTo(before.unit * 2, 1)
    const after = await view(page)
    expect((after.left + 110) / after.unit).toBeCloseTo(110 / before.unit, 1)
    await expect(clip).toHaveCSS('left', '0px')
    await expect(page.getByRole('slider', { name: 'Bar ruler' })).toHaveAttribute(
      'aria-valuenow',
      '0',
    )
    await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeDisabled()
    const toolbar = page.locator('.panel-tools')
    expect(
      await toolbar.evaluate((node) => node.scrollWidth - node.clientWidth),
    ).toBeLessThanOrEqual(1)
    await page.getByRole('button', { name: 'Fit arrangement', exact: true }).click()
    const overlappingLabels = await page
      .locator('.bar-ruler > span')
      .evaluateAll((labels) =>
        labels.some(
          (label, index) =>
            index > 0 &&
            labels[index - 1].getBoundingClientRect().right >
              label.getBoundingClientRect().left + 1,
        ),
      )
    expect(overlappingLabels).toBe(false)
  } finally {
    await page.close()
  }
})
