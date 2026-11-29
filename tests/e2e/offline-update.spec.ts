import { expect, test } from '@playwright/test'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'

const legacyWorker = `
const name = 'melodock:' + registration.scope + ':0000000000000000'
addEventListener('install', event => {
  event.waitUntil(caches.open(name).then(cache => cache.addAll([
    '/studio/index.html', '/assets/legacy-bank-Bc93v9Gf.js',
  ])))
})
addEventListener('activate', event => event.waitUntil(clients.claim()))
addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return
  const url = new URL(event.request.url)
  if (url.pathname.endsWith('/')) url.pathname += 'index.html'
  event.respondWith(caches.match(url.href, { cacheName: name })
    .then(response => response ?? fetch(event.request)))
})
`

test('upgrades an open legacy tab and serves fresh studio HTML online with an offline fallback', async ({
  page,
  context,
}) => {
  const newWorker = await readFile('dist/sw.js', 'utf8')
  let version = 1
  const server = createServer((request, response) => {
    const path = new URL(request.url!, 'http://127.0.0.1').pathname
    response.setHeader('Cache-Control', 'max-age=600')
    if (path === '/sw.js') {
      response.setHeader('Content-Type', 'application/javascript')
      response.end(version === 1 ? legacyWorker : newWorker)
    } else if (path === '/studio/' || path === '/studio/index.html') {
      response.setHeader('Content-Type', 'text/html')
      response.end(
        '<h1>Release ' +
          version +
          '</h1> <script>' +
          'navigator.serviceWorker.register("/sw.js")' +
          '</script>',
      )
    } else if (path === '/assets/legacy-bank-Bc93v9Gf.js') {
      response.statusCode = version === 1 ? 200 : 404
      response.end(version === 1 ? 'Previous release module' : 'Removed from server')
    } else response.end('Precache fixture')
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const studio = `http://127.0.0.1:${(server.address() as AddressInfo).port}/studio/`
  async function stopOrigin() {
    if (!server.listening) return
    const closed = once(server, 'close')
    server.close()
    server.closeAllConnections()
    await closed
  }

  try {
    await page.goto(studio)
    await expect(page.getByRole('heading')).toHaveText('Release 1')
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)

    version = 2
    await page.evaluate(async () => {
      const replaced = new Promise<void>((resolve) => {
        navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), {
          once: true,
        })
      })
      await (await navigator.serviceWorker.ready).update()
      await replaced
    })
    await expect(page.getByRole('heading')).toHaveText('Release 1')
    expect(
      await page.evaluate(async () => {
        const source = await fetch('/assets/legacy-bank-Bc93v9Gf.js')
        return source.text()
      }),
    ).toBe('Previous release module')

    const fresh = await context.newPage()
    await fresh.goto(studio)
    await expect(fresh.getByRole('heading')).toHaveText('Release 2')
    version = 3
    await fresh.reload()
    await expect(fresh.getByRole('heading')).toHaveText('Release 3')
    await expect(page.getByRole('heading')).toHaveText('Release 1')

    await stopOrigin()
    await fresh.reload()
    await expect(fresh.getByRole('heading')).toHaveText('Release 2')
  } finally {
    await stopOrigin()
  }
})
