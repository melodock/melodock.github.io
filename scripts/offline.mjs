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
  '@fontsource-variable/dm-sans',
  '@fontsource/space-mono',
]) {
  const resolver =
    name === 'scheduler' ? createRequire(require.resolve('react-dom/package.json')) : require
  const file = resolver.resolve(name + '/package.json')
  licenses.push(name + '\n\n' + (await readFile(join(dirname(file), 'LICENSE'), 'utf8')))
}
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
const hash = createHash('sha256')
for (const path of paths) hash.update(path).update(await readFile(join('dist', path)))
const revision = hash.digest('hex').slice(0, 16)
await writeFile(
  'dist/sw.js',
  `
const prefix = 'melodock:' + self.registration.scope + ':'
const name = prefix + '${revision}'
const paths = ${JSON.stringify(paths)}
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
  event.respondWith(caches.open(name).then(cache => cache.match(url.href,{ignoreSearch:true})).then(hit => hit || fetch(request)))
})
`,
)
