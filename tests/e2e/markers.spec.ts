import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { readBackup } from '../../src/project/archive'

const production = 'http://127.0.0.1:4174'

test('find, rename, move, undo and reopen saved arrangement markers', async ({ page }) => {
  await page.goto(production + '/studio/?demo=night-signal')
  const saved = page.getByText('Saved locally', { exact: true })
  await expect(saved).toBeVisible()
  const ruler = page.getByRole('slider', { name: 'Bar ruler' })
  const width = (await ruler.boundingBox())!.width
  const beat = width / Number(await ruler.getAttribute('aria-valuemax'))
  await ruler.click({ position: { x: 4 * beat, y: 10 } })
  await expect(ruler).toHaveAttribute('aria-valuenow', '4')
  await page.keyboard.press('m')
  const markers = page.getByRole('dialog', { name: 'Timeline markers' })
  await expect(markers).toBeVisible()
  await expect(markers.getByLabel('Marker beat')).toHaveValue('5')
  await markers.getByLabel('Marker name').fill('First chorus')
  await markers.getByLabel('Marker name').press('Enter')
  await markers.getByLabel('Marker beat').fill('9')
  await markers.getByLabel('Marker beat').press('Enter')
  await markers.getByRole('button', { name: 'Go to First chorus', exact: true }).click()
  await expect(ruler).toHaveAttribute('aria-valuenow', '8')

  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  const flag = page
    .getByRole('group', { name: 'Timeline marker flags' })
    .getByRole('button', { name: 'Go to First chorus', exact: true })
  await flag.click()
  await expect(ruler).toHaveAttribute('aria-valuenow', '8')
  await page.getByRole('button', { name: 'Markers', exact: true }).click()
  await markers.getByRole('button', { name: 'Delete First chorus', exact: true }).click()
  await markers.getByRole('button', { name: 'Close dialog', exact: true }).click()
  await expect(flag).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(flag).toHaveCount(1)
  await expect(saved).toBeVisible()
  await page.reload()
  await expect(flag).toBeVisible()
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download backup', exact: true }).click()
  const bytes = await readFile((await (await download).path())!)
  const data = await readBackup(new Blob([new Uint8Array(bytes)]))
  expect(data.project.markers).toEqual([{ id: expect.any(String), name: 'First chorus', beat: 8 }])

  await page.getByRole('button', { name: 'Markers', exact: true }).click()
  await markers.getByLabel('Marker beat').fill('81')
  await markers.getByLabel('Marker beat').press('Enter')
  await markers.getByRole('button', { name: 'Go to First chorus', exact: true }).click()
  await expect(ruler).toHaveAttribute('aria-valuenow', '80')
  await expect
    .poll(() => page.locator('.timeline-scroll').evaluate((element) => element.scrollLeft))
    .toBeGreaterThan(0)
  await expect(flag).toBeInViewport()
})

test('load upright brand type on the landing page and studio with matching app icons', async ({
  page,
  request,
}) => {
  for (const path of ['/', '/studio/']) {
    await page.goto(production + path)
    const brand = page.locator('.brand').first()
    await expect(brand).toContainText('Melodock')
    const mark = brand.locator('img')
    await expect(mark).toBeVisible()
    const size = await mark.evaluate(async (image: HTMLImageElement) => {
      await image.decode()
      return [image.naturalWidth, image.naturalHeight]
    })
    expect(size[0]).toBeGreaterThan(0)
    expect(size[0]).toBe(size[1])
    const type = await brand.evaluate(async (link) => {
      const [brandFaces, interfaceFaces] = await Promise.all([
        document.fonts.load('700 24px "Space Grotesk"', 'Melodock'),
        document.fonts.load('600 14px Manrope', 'Open studio'),
      ])
      const style = getComputedStyle(link)
      return {
        loaded: [brandFaces, interfaceFaces].every((faces) =>
          faces.some((face) => face.status === 'loaded'),
        ),
        family: style.fontFamily,
        style: style.fontStyle,
        weight: style.fontWeight,
        body: getComputedStyle(document.body).fontFamily,
      }
    })
    expect(type.loaded).toBe(true)
    expect(type.family).toContain('Space Grotesk')
    expect(type.style).toBe('normal')
    expect(type.weight).toBe('700')
    expect(type.body).toContain('Manrope')
    const favicon = await page.locator('link[rel="icon"]').getAttribute('href')
    const iconResponse = await request.get(new URL(favicon!, page.url()).href)
    expect(iconResponse.ok()).toBe(true)
    expect(await iconResponse.text()).toContain('Melodock icon')
  }
  const manifest = await (await request.get(production + '/manifest.webmanifest')).json()
  expect(manifest.short_name).toBe('Melodock')
  const maskable = manifest.icons.find((icon: { purpose: string }) => icon.purpose === 'maskable')
  expect(maskable).toMatchObject({
    src: './brand/app-maskable-512.png',
    sizes: '512x512',
    type: 'image/png',
  })
  expect((await request.get(new URL(maskable.src, production).href)).ok()).toBe(true)
})
