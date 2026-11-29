import { createHash } from 'node:crypto'
import { readFile, writeFile, readdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

const require = createRequire(import.meta.url)
const licenses = []
for (const name of [
  'react',
  'react-dom',
  'scheduler',
  'lucide-react',
  '@fontsource-variable/manrope',
  '@fontsource-variable/space-grotesk',
  '@fontsource/ibm-plex-mono',
]) {
  const resolver =
    name === 'scheduler' ? createRequire(require.resolve('react-dom/package.json')) : require
  const file = resolver.resolve(name + '/package.json')
  licenses.push(name + '\n\n' + (await readFile(join(dirname(file), 'LICENSE'), 'utf8')))
}
const lameLicense = join(dirname(require.resolve('@breezystack/lamejs')), '..', 'LICENSE')
licenses.push(
  'LAME MP3 encoder · @breezystack/lamejs 1.2.7 · GNU LGPL v3\n' +
    'LAME project: https://lame.sourceforge.io/\n' +
    'Corresponding source: https://github.com/gideonstele/lamejs/tree/1fb0ef5fa177413107e2e107d054a9b994e3f79c\n' +
    'LGPL and GPL texts: ./licenses/lgpl-3.0.txt and ./licenses/gpl-3.0.txt\n' +
    'Replacement instructions: https://github.com/melodock/melodock.github.io/blob/main/docs/export.md#mp3-encoder\n\n' +
    (await readFile(lameLicense, 'utf8')),
)
licenses.push(
  'Meta Open Sound acoustic instrument recordings — CC0 1.0 Universal\n' +
    (await readFile('public/instruments/CC0.txt', 'utf8')),
)
licenses.push(
  'VSCO 2 Community Edition orchestral recordings — CC0 1.0 Universal\n' +
    'Versilian Studios · Sam Gossner and Simon Dalzell · Sample editing by Elan Hickler\n' +
    'https://github.com/sgossner/VSCO-2-CE\n\n' +
    (await readFile('public/instruments/VSCO-CC0.txt', 'utf8')),
)
licenses.push(
  'Genre instrument recordings — CC0 1.0 Universal\n' +
    'FreePats Bass Guitar YR by Andrea Biasior · https://freepats.zenvoid.org/ElectricGuitar/clean-electric-bass.html\n' +
    'FreePats FSBS Electric Guitar Clean #2 · https://freepats.zenvoid.org/ElectricGuitar/clean-electric-guitar.html\n' +
    'Versilian Community Sample Library · https://github.com/sgossner/VCSL\n' +
    'Big Rusty Drums by Karoryfer Samples · https://github.com/sfzinstruments/karoryfer.big-rusty-drums\n\n' +
    (await readFile('public/instruments/CC0.txt', 'utf8')),
)
await writeFile('dist/third-party-notices.txt', licenses.join('\n\n'))
await writeFile('dist/.nojekyll', '')
async function files(dir) {
  const items = await readdir(join('dist', dir), { withFileTypes: true })
  const nested = await Promise.all(
    items.map((item) => {
      const path = dir + item.name
      return item.isDirectory() ? files(path + '/') : path
    }),
  )
  return nested.flat()
}
const paths = (await files('')).filter((p) => p !== 'sw.js' && !p.startsWith('.')).sort()
const demoBanks = new Set([
  'instruments/cello-ensemble.wav',
  'instruments/classical-nylon.wav',
  'instruments/concert-upright.wav',
  'instruments/garage-kit.wav',
  'instruments/pizzicato-bass.wav',
])
const onDemandAudio = paths.filter(
  (path) => /^(instruments|loops)\/.+\.wav$/.test(path) && !demoBanks.has(path),
)
const hash = createHash('sha256')
for (const path of paths) hash.update(path).update(await readFile(join('dist', path)))
const contentRevision = hash.copy().digest('hex').slice(0, 16)
const revision = hash
  .update(await readFile(new URL(import.meta.url)))
  .digest('hex')
  .slice(0, 16)
await writeFile(
  'dist/sw.js',
  `
const prefix = 'melodock:' + self.registration.scope + ':'
const releasePrefix = prefix + 'release:'
const name = releasePrefix + '${revision}'
const sameLegacyBuild = prefix + '${contentRevision}'
const paths = ${JSON.stringify(paths.filter((path) => !onDemandAudio.includes(path)))}
const onDemandAudio = new Set(${JSON.stringify(onDemandAudio)}.map(p => new URL(p, self.registration.scope).href))
const assetsPath = new URL('assets/', self.registration.scope).pathname

function migrateLegacy(keys) {
  return keys.some(key => key.startsWith(prefix) && !key.startsWith(releasePrefix)) &&
    !keys.some(key => key !== name && key.startsWith(releasePrefix))
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    const cache = await caches.open(name)
    try {
      await cache.addAll(paths.map(p => new Request(new URL(p, self.registration.scope), {cache:'reload'})))
    } catch (error) {
      if (!keys.includes(name)) await caches.delete(name)
      throw error
    }
    // Unblock tabs controlled by the old cache-first worker once. Later releases
    // can wait for old tabs without making online navigations stale.
    if (migrateLegacy(keys)) await self.skipWaiting()
  })())
})
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    if (!migrateLegacy(keys)) {
      await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== name).map(key => caches.delete(key)))
    }
    await self.clients.claim()
  })())
})
self.addEventListener('fetch', event => {
  const request = event.request
  if(request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return
  const url = new URL(request.url)
  if(url.pathname.endsWith('/')) url.pathname += 'index.html'
  event.respondWith(caches.open(name).then(async cache => {
    if (request.mode === 'navigate') {
      try {
        const response = await fetch(request, { cache: 'no-cache' })
        if (response.status < 500) return response
      } catch { /* Use the installed release while offline. */ }
      return await cache.match(url.href, { ignoreSearch: true }) ?? Response.error()
    }
    const hit = await cache.match(url.href, {ignoreSearch:true})
    if (hit) return hit
    if (url.pathname.startsWith(assetsPath)) {
      // Vite fingerprints assets. Open tabs can still request their old chunks.
      for (const key of await caches.keys()) {
        if (key === name || !key.startsWith(prefix)) continue
        const asset = await caches.match(url.href, { cacheName: key, ignoreSearch: true })
        if (asset) return asset
      }
    }
    if (onDemandAudio.has(url.href)) {
      const asset = await caches.match(url.href, { cacheName: sameLegacyBuild })
      if (asset) return asset
    }
    const response = await fetch(request)
    if (response.ok && onDemandAudio.has(url.href)) {
      await cache.put(url.href, response.clone()).catch(() => {})
    }
    return response
  }))
})
`,
)
