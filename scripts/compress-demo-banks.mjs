import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const ids = JSON.parse(readFileSync(new URL('../src/project/demo-banks.json', import.meta.url)))
const directory = new URL('../public/instruments/', import.meta.url)

for (const id of ids) {
  const input = fileURLToPath(new URL(id + '.wav', directory))
  const output = fileURLToPath(new URL(id + '.flac', directory))
  execFileSync(
    'ffmpeg',
    [
      '-v',
      'error',
      '-y',
      '-i',
      input,
      '-map_metadata',
      '-1',
      '-c:a',
      'flac',
      '-compression_level',
      '8',
      output,
    ],
    { stdio: 'inherit' },
  )
}
