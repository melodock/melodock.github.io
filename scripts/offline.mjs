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
const onDemandAudio = paths.filter((path) => /^(instruments|loops)\/.+\.wav$/.test(path))
const hash = createHash('sha256')
for (const path of paths) hash.update(path).update(await readFile(join('dist', path)))
const revision = hash.digest('hex').slice(0, 16)
await writeFile(
  'dist/sw.js',
  `
const prefix = 'melodock:' + self.registration.scope + ':'
const name = prefix + '${revision}'
const paths = ${JSON.stringify(paths.filter((path) => !onDemandAudio.includes(path)))}
const onDemandAudio = new Set(${JSON.stringify(onDemandAudio)}.map(p => new URL(p, self.registration.scope).href))
self.addEventListener('install', event => {
  event.waitUntil(caches.open(name).then(cache => cache.addAll(paths.map(p => new Request(new URL(p, self.registration.scope), {cache:'reload'})))))
})
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith(prefix) && k !== name).map(k => caches.delete(k)))).then(() => self.clients.claim()))
})
self.addEventListener('fetch', event => {
  const request = event.request
  if(request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return
  const url = new URL(request.url)
  if(url.pathname.endsWith('/')) url.pathname += 'index.html'
  event.respondWith(caches.open(name).then(async cache => {
    const hit = await cache.match(url.href, {ignoreSearch:true})
    if (hit) return hit
    const response = await fetch(request)
    if (response.ok && onDemandAudio.has(url.href)) {
      await cache.put(url.href, response.clone()).catch(() => {})
    }
    return response
  }))
})
`,
)
