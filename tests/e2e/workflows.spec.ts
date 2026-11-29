import { test, expect, type Page } from '@playwright/test'
import { submitWavExport } from '../fixtures/audio-export'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
const prod = 'http://127.0.0.1:4174'
async function ready(page: Page) {
  await expect(page.getByText('Saved locally', { exact: true })).toBeVisible()
}
test('serves canonical search and sharing metadata without JavaScript', async ({
  browser,
  request,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false })
  try {
    const page = await context.newPage()
    const site = 'https://melodock.github.io'
    const card = '/brand/social-preview.jpg'
    const guides = ['/guides/make-a-beat/', '/guides/record-audio/', '/guides/find-bpm/']
    const paths = ['/', '/studio/', ...guides]
    const descriptions: string[] = []
    const titles: string[] = []
    for (const path of paths) {
      expect((await page.goto(prod + path))?.ok()).toBe(true)
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', site + path)
      await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', site + path)
      await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
        'content',
        site + card,
      )
      await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute(
        'content',
        site + card,
      )
      await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
        'content',
        'summary_large_image',
      )
      await expect(page.locator('meta[property="og:image:width"]')).toHaveAttribute(
        'content',
        '1200',
      )
      await expect(page.locator('meta[property="og:image:height"]')).toHaveAttribute(
        'content',
        '630',
      )
      descriptions.push((await page.locator('meta[name="description"]').getAttribute('content'))!)
      const title = await page.title()
      expect(title).toContain('Melodock')
      titles.push(title)
      await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', title)
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
        'content',
        'max-image-preview:large',
      )
      if (path === '/') {
        const schema = await page.locator('script[type="application/ld+json"]').textContent()
        expect(JSON.parse(schema!)).toMatchObject({
          '@graph': expect.arrayContaining([
            expect.objectContaining({ '@type': 'WebSite', name: 'Melodock' }),
            expect.objectContaining({
              '@type': 'WebApplication',
              url: site + '/studio/',
              isAccessibleForFree: true,
            }),
          ]),
        })
        await expect(page.getByRole('link', { name: 'Launch studio' })).toBeVisible()
        await expect(page.getByText(/Play 52 built-in instruments/)).toBeVisible()
        for (const route of guides) {
          await expect(page.locator(`a[href=".${route}"]`)).toBeVisible()
        }
      } else if (path === '/studio/') {
        await expect(page.getByRole('heading', { name: 'Melodock Studio' })).toBeVisible()
        await expect(page.getByRole('link', { name: 'Read the studio guides' })).toBeVisible()
      } else {
        const schema = await page.locator('script[type="application/ld+json"]').textContent()
        expect(JSON.parse(schema!)).toMatchObject({
          '@graph': expect.arrayContaining([
            expect.objectContaining({
              '@type': 'BreadcrumbList',
              itemListElement: [
                expect.objectContaining({ position: 1, item: site + '/' }),
                expect.objectContaining({ position: 2, item: site + path }),
              ],
            }),
          ]),
        })
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
        await expect(page.getByRole('link', { name: 'Launch Melodock Studio' })).toHaveAttribute(
          'href',
          '../../studio/',
        )
        await expect(page.locator('article h2')).toHaveCount(3)
        await expect(page.locator('script[type="module"]')).toHaveCount(0)
      }
    }
    expect(descriptions.every((text) => text.length >= 90)).toBe(true)
    expect(new Set(descriptions).size).toBe(paths.length)
    expect(new Set(titles).size).toBe(paths.length)
    const shareImage = await request.get(prod + card)
    expect(shareImage.ok()).toBe(true)
    expect(shareImage.headers()['content-type']).toContain('image/jpeg')
    const robots = await (await request.get(prod + '/robots.txt')).text()
    expect(robots).toContain('Sitemap: ' + site + '/sitemap.xml')
    const sitemap = await (await request.get(prod + '/sitemap.xml')).text()
    expect([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1])).toEqual(
      paths.map((path) => site + path),
    )
    expect((await request.get(prod + '/guides/missing-guide/')).status()).toBe(404)
  } finally {
    await context.close()
  }
})

test('home has static content, lightweight preview and separate studio entry', async ({ page }) => {
  const requests: string[] = []
  page.on('request', (r) => requests.push(r.url()))
  await page.goto(prod)
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName(
    'Make music in the browser.',
  )
  const studioImage = page.getByRole('img', { name: /Windowlight open/ })
  await studioImage.scrollIntoViewIfNeeded()
  await expect
    .poll(() => studioImage.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBe(1440)
  expect(requests.some((url) => /assets\/studio-|\/demo\//.test(url))).toBe(false)
  expect(requests.some((url) => /\/brand\/windowlight-cover(?:-small)?\.webp$/.test(url))).toBe(
    true,
  )
  await page.getByRole('button', { name: 'Play Windowlight preview' }).click()
  await expect(page.getByRole('button', { name: 'Pause Windowlight preview' })).toBeVisible()
  await page.getByRole('link', { name: 'Launch studio' }).click()
  await expect(page.getByText('Saved locally', { exact: true })).toBeVisible({ timeout: 20000 })
  await expect(page.getByRole('heading', { name: 'Windowlight' })).toBeVisible({ timeout: 20000 })
})
test('seek, play, split, duplicate, undo, mix, save and render the edited session', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(prod + '/studio/?demo=night-signal')
  await ready(page)
  await page.getByRole('button', { name: 'Play arrangement' }).click()
  await expect(page.getByLabel('Bar beat sixteenth')).not.toHaveText('01.01.01')
  await page.getByRole('button', { name: 'Pause playback' }).click()
  await page.getByRole('button', { name: 'Pocket groove clip' }).first().click()
  const ruler = page.getByLabel('Bar ruler')
  await ruler.click({ position: { x: 160, y: 10 } })
  await expect(ruler).toHaveAttribute('aria-valuenow', '4.75')
  await ruler.press('ArrowRight')
  await expect(ruler).toHaveAttribute('aria-valuenow', '5')
  const count = await page.getByRole('button', { name: 'Pocket groove clip' }).count()
  await page.getByRole('button', { name: 'Split at playhead' }).click()
  await expect(page.getByRole('button', { name: 'Pocket groove clip' })).toHaveCount(count + 1)
  await page.getByRole('button', { name: 'Duplicate clip', exact: true }).click()
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Pocket groove clip' })).toHaveCount(count + 1)
  await page.getByRole('button', { name: 'Redo', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Pocket groove clip' })).toHaveCount(count + 2)
  await page.getByRole('button', { name: 'Mute Sub bass', exact: true }).click()
  await page.getByRole('button', { name: 'Solo Pulse drums', exact: true }).click()
  const pan = page.getByRole('slider', { name: 'Pulse drums pan' })
  await pan.focus()
  await pan.press('ArrowRight')
  await expect(pan).toHaveValue('0.01')
  await ready(page)
  await page.reload()
  await expect(page.getByText('Saved locally', { exact: true })).toBeVisible({ timeout: 15000 })
  await expect(page.getByRole('button', { name: 'Mute Sub bass', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(pan).toHaveValue('0.01')
  const download = page.waitForEvent('download')
  await submitWavExport(page)
  const file = await download
  expect(file.suggestedFilename()).toBe('Night Signal.wav')
  const bytes = await readFile((await file.path())!)
  expect(bytes.toString('ascii', 0, 4)).toBe('RIFF')
  expect(bytes.readUInt32LE(24)).toBe(44100)
  expect(bytes.readUInt16LE(22)).toBe(2)
  expect(bytes.length).toBe(44 + 4 * Math.ceil(((32 * 60) / 108) * 44100))
  expect(bytes.subarray(44).some((byte) => byte !== 0)).toBe(true)
  expect(errors).toEqual([])
})
test('import audio, trim and reposition without changing the source, then recover offline', async ({
  page,
  context,
}) => {
  await page.goto(prod + '/studio/?demo=night-signal')
  await ready(page)
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  await page.getByRole('button', { name: 'New session' }).click()
  await ready(page)
  await page
    .getByLabel('Audio files', { exact: true })
    .setInputFiles(resolve('public/demo/drums.wav'))
  const clip = page.getByRole('button', { name: 'drums clip', exact: true })
  await clip.dblclick()
  await expect(page.getByLabel('Length (beats)')).toBeVisible()
  await page.getByLabel('Trim start by (beats)').fill('2')
  await page.getByLabel('Trim start by (beats)').press('Enter')
  await expect(page.getByLabel('Start beat')).toHaveValue('3')
  await page.getByLabel('Start beat').fill('5')
  await page.getByLabel('Start beat').press('Enter')
  await ready(page)
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller)
      await new Promise<void>((r) =>
        navigator.serviceWorker.addEventListener('controllerchange', () => r(), { once: true }),
      )
  })
  await context.setOffline(true)
  await page.reload()
  await ready(page)
  await clip.dblclick()
  await expect(page.getByLabel('Start beat')).toHaveValue('5')
  expect(Number(await page.getByLabel('Length (beats)').inputValue())).toBeCloseTo(14, 2)
  await page.getByRole('button', { name: 'Play arrangement' }).click()
  await expect(page.getByRole('button', { name: 'Pause playback' })).toBeVisible()
})
test('play the synth, write and edit a note and capture a microphone take', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['microphone'], { origin: prod })
  await page.goto(prod + '/studio/?demo=night-signal')
  await ready(page)
  await page.getByRole('button', { name: 'Piano roll', exact: true }).click()
  await page.getByRole('button', { name: 'Play C4', exact: true }).click()
  await page.keyboard.press('a')
  await page
    .getByRole('button', { name: 'Add C4 note', exact: true })
    .click({ position: { x: 18, y: 6 } })
  const note = page.getByRole('button', { name: /^C4 at beat/ })
  await expect(note).toHaveCount(1)
  await page.getByLabel('Note length').selectOption('1')
  await page.getByLabel('Note velocity').fill('99')
  await page.getByLabel('Note velocity').press('Enter')
  await expect(page.getByLabel('Note velocity')).toHaveValue('99')
  await page.getByRole('button', { name: 'Record microphone' }).click()
  await expect(page.getByText('Recording microphone', { exact: true })).toBeVisible()
  await expect(page.getByLabel('Bar beat sixteenth')).not.toHaveText('01.01.01')
  await page.waitForTimeout(500) // Record several browser media packets.
  await page.getByRole('button', { name: 'Finish recording' }).click()
  const take = page.getByRole('button', { name: 'Take 1 clip' })
  await take.dblclick()
  const pitch = page.getByLabel('Pitch (semitones)', { exact: true })
  await pitch.fill('-2')
  await pitch.press('Enter')
  await expect(page.getByText('Rendering clip pitch')).toHaveCount(0)
  await ready(page)
  await page.reload()
  await ready(page)
  await take.dblclick()
  await expect(pitch).toHaveValue('-2')
})
test('studio works at phone size and handles unsupported audio gracefully', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(prod + '/studio/?demo=night-signal')
  await ready(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  await page.getByLabel('Audio files').setInputFiles({
    name: 'invalid.wav',
    mimeType: 'audio/wav',
    buffer: Buffer.from('unsupported audio'),
  })
  await expect(page.getByRole('alert')).toContainText('Could not import')
  await page.getByRole('button', { name: 'Dismiss message' }).click()
  await page.getByRole('button', { name: 'Toggle light theme' }).click()
  await expect(page.locator('html')).toHaveClass('light')
})

test('drag a clip on the grid, change tempo, and create and reopen a separate session', async ({
  page,
}) => {
  await page.goto(prod + '/studio/?demo=night-signal')
  await ready(page)
  const clip = page.getByRole('button', { name: 'Low current clip' }).first()
  const region = (await clip.boundingBox())!
  const x = region.x + 25,
    y = region.y + region.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 90, y, { steps: 6 })
  await page.mouse.up()
  await page.getByRole('button', { name: 'Inspector', exact: true }).click()
  const newStart = Number(await page.getByLabel('Start beat').inputValue())
  expect(newStart).toBeGreaterThan(5)
  expect((newStart * 4) % 1).toBe(0)
  await page.getByLabel('BPM', { exact: true }).fill('120')
  await page.getByLabel('BPM', { exact: true }).press('Enter')
  await page.getByRole('button', { name: 'Metronome', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Metronome', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await ready(page)
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  await page.getByRole('button', { name: 'New session' }).click()
  await ready(page)
  await expect(page.getByRole('heading', { name: 'Untitled session' })).toBeVisible()
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  await page.getByRole('button', { name: /Night Signal.*120 BPM/ }).click()
  await ready(page)
  await clip.dblclick()
  await expect(page.getByLabel('Start beat')).toHaveValue(String(newStart))
})
test('simultaneous tabs report conflicting saves and preserve the newer on-disk edit', async ({
  page,
  context,
}) => {
  await page.goto(prod + '/studio/?demo=night-signal')
  await ready(page)
  const second = await context.newPage()
  await second.goto(prod + '/studio/?demo=night-signal')
  await ready(second)
  await second.getByRole('button', { name: 'Mute Velvet keys', exact: true }).click()
  await ready(second)
  await page.getByRole('button', { name: 'Mute Pulse drums', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Another tab saved this session')
  await page.reload()
  await ready(page)
  await expect(page.getByRole('button', { name: 'Mute Velvet keys', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(page.getByRole('button', { name: 'Mute Pulse drums', exact: true })).toHaveAttribute(
    'aria-pressed',
    'false',
  )
})
