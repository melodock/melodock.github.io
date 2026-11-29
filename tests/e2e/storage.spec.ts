import { test, expect, type Page } from '@playwright/test'

const base = 'http://127.0.0.1:4174'
async function seedPreviousDatabase(page: Page) {
  await page.goto(base)
  await page.evaluate(async () => {
    const audio = await fetch('/demo/drums.wav').then((response) => response.arrayBuffer())
    function makeProject(id: string, name: string, sources: string[]) {
      return {
        id,
        name,
        version: 1,
        bpm: 108,
        master: 0.85,
        tracks: [
          {
            id: id + '-track',
            kind: 'audio',
            name: 'Drums',
            color: '#bd9afa',
            gain: 0.8,
            pan: 0,
            mute: false,
            solo: false,
            clips: sources.map((asset, index) => ({
              id: id + '-' + index,
              kind: 'audio',
              name: asset,
              asset,
              start: index * 4,
              offset: 0,
              seconds: 1,
            })),
          },
        ],
      }
    }
    const alpha = makeProject('alpha', 'Alpha session', ['shared', 'alpha-only'])
    const beta = makeProject('beta', 'Beta session', ['shared'])
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open('melodock-studio', 1)
      request.onupgradeneeded = () => {
        const db = request.result
        const projects = db.createObjectStore('projects')
        projects.put({ project: alpha, modified: 1 }, 'alpha')
        projects.put({ project: beta, modified: 2 }, 'beta')
        const assets = db.createObjectStore('assets')
        for (const key of ['shared', 'alpha-only'])
          assets.put({ bytes: audio, type: 'audio/wav' }, key)
        db.createObjectStore('settings').put('beta', 'active')
      }
      request.onsuccess = () => {
        request.result.close()
        resolve()
      }
      request.onerror = () => reject(request.error)
    })
  })
  await page.goto(base + '/studio/?demo=night-signal')
  await expect(page.getByRole('heading', { name: 'Beta session' })).toBeVisible()
}
async function openAlpha(page: Page) {
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  await page.getByRole('button', { name: /Alpha session.*tracks? · 108 BPM/ }).click()
  await expect(page.getByRole('heading', { name: 'Alpha session' })).toBeVisible()
}
async function manage(page: Page) {
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  await page.getByRole('button', { name: 'Manage storage', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Local storage' })
  await expect(dialog.getByRole('button', { name: 'Delete Alpha session' })).toBeVisible()
  return dialog
}
async function getMediaKeys(page: Page) {
  return page.evaluate(
    () =>
      new Promise<IDBValidKey[]>((resolve, reject) => {
        const request = indexedDB.open('melodock-studio')
        request.onsuccess = () => {
          const db = request.result
          const keys = db.transaction('assets').objectStore('assets').getAllKeys()
          keys.onsuccess = () => {
            db.close()
            resolve(keys.result)
          }
          keys.onerror = () => {
            db.close()
            reject(keys.error)
          }
        }
        request.onerror = () => reject(request.error)
      }),
  )
}

test('legacy sessions report source bytes, preserve shared recordings and release unshared undo media', async ({
  page,
}) => {
  await seedPreviousDatabase(page)
  await openAlpha(page)
  await page.getByRole('button', { name: 'alpha-only clip' }).click()
  await page.getByRole('button', { name: 'Delete clip', exact: true }).click()
  await expect(page.getByText('Saved locally', { exact: true })).toBeVisible()
  // The removed clip can still be recovered by undo until the session is closed.
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(page.getByRole('button', { name: 'alpha-only clip' })).toBeAttached()
  await page.getByRole('button', { name: 'Redo', exact: true }).click()
  await expect(page.getByText('Saved locally', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  await page.getByRole('button', { name: /Beta session.*tracks? · 108 BPM/ }).click()
  await expect(page.getByRole('heading', { name: 'Beta session' })).toBeVisible()

  const dialog = await manage(page)
  await expect(dialog.getByText('Project audio', { exact: true })).toBeVisible()
  await expect(dialog.getByText('765.7 KiB', { exact: true })).toHaveCount(2)
  await expect(dialog.getByRole('button', { name: 'Delete Beta session' })).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Delete Alpha session' }).click()
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
  expect(await getMediaKeys(page)).toEqual(['alpha-only', 'shared'])
  await dialog.getByRole('button', { name: 'Delete Alpha session' }).click()
  await dialog.getByRole('button', { name: 'Delete permanently' }).click()
  await expect(dialog.getByRole('status')).toHaveText('Session and 1 audio source removed.')
  await expect(dialog.getByText('Alpha session', { exact: true })).toHaveCount(0)
  expect(await getMediaKeys(page)).toEqual(['shared'])
  await page.reload()
  await expect(page.getByRole('button', { name: 'shared clip' })).toBeAttached()
  await page.getByRole('button', { name: 'Play arrangement' }).click()
  await expect(page.getByRole('button', { name: 'Pause playback' })).toBeVisible()
})

test('deletion rejects open sessions and stale revisions across tabs', async ({
  page,
  context,
}) => {
  await seedPreviousDatabase(page)
  const other = await context.newPage()
  await other.goto(base + '/studio/?demo=night-signal')
  await openAlpha(other)
  const dialog = await manage(page)
  await dialog.getByRole('button', { name: 'Delete Alpha session' }).click()
  await dialog.getByRole('button', { name: 'Delete permanently' }).click()
  await expect(dialog.getByRole('alert')).toContainText('Close this session in other Melodock tabs')
  expect(await getMediaKeys(page)).toEqual(['alpha-only', 'shared'])
  await dialog.getByRole('button', { name: 'Delete Alpha session' }).click()
  await other.getByRole('button', { name: 'Projects', exact: true }).click()
  await other.getByLabel('Session name').fill('Alpha updated')
  await other.getByLabel('Session name').press('Enter')
  await other.getByRole('button', { name: 'Close dialog' }).click()
  await expect(other.getByText('Saved locally', { exact: true })).toBeVisible()
  await other.close()

  await dialog.getByRole('button', { name: 'Delete permanently' }).click()
  await expect(dialog.getByRole('alert')).toContainText('The session changed in another tab')
  expect(await getMediaKeys(page)).toEqual(['alpha-only', 'shared'])
  await dialog.getByRole('button', { name: 'Delete Alpha updated' }).click()
  await dialog.getByRole('button', { name: 'Delete permanently' }).click()
  await expect(dialog.getByRole('status')).toHaveText('Session and 1 audio source removed.')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Beta session' })).toBeVisible()
})
