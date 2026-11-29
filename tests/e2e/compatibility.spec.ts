import { test, expect } from '@playwright/test'
import { resolve } from 'node:path'

test('production studio decodes a local WAV, plays, and restores on this engine', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('http://127.0.0.1:4174/studio/?demo=night-signal')
  await expect(page.getByText('Saved locally', { exact: true })).toBeVisible()
  await page.getByLabel('Audio files').setInputFiles(resolve('public/demo/texture.wav'))
  await expect(page.getByRole('button', { name: 'texture clip', exact: true })).toBeAttached()
  await expect(page.getByText('Saved locally', { exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'texture clip', exact: true })).toBeAttached()
  await page.getByRole('button', { name: 'Play arrangement' }).click()
  await expect(page.getByLabel('Bar beat sixteenth')).not.toHaveText('01.01.01')
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  await expect(page.getByLabel('Bar beat sixteenth')).toHaveText('01.01.01')
  expect(errors).toEqual([])
})
