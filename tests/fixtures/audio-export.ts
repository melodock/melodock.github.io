import type { Page } from '@playwright/test'

export async function submitWavExport(page: Page) {
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  await page
    .getByRole('dialog', { name: 'Export project' })
    .getByRole('button', { name: 'Export WAV', exact: true })
    .click()
}
