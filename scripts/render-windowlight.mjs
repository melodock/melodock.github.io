import { writeFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'

const server = await createServer({ server: { host: '127.0.0.1', port: 4196, strictPort: true } })
await server.listen()
let browser

try {
  browser = await chromium.launch({ channel: process.env.MELODOCK_BROWSER_CHANNEL })
  const page = await browser.newPage()
  await page.goto('http://127.0.0.1:4196/')
  const result = await page.evaluate(async () => {
    const { windowlight } = await import('/src/project/windowlight.ts')
    const { seconds, sourceIds } = await import('/src/project/model.ts')
    const { renderMix } = await import('/src/audio/engine.ts')
    const { encodeMp3 } = await import('/src/audio/mp3-encode.ts')
    const sampleRate = 44100
    const decoder = new OfflineAudioContext(2, 1, sampleRate)
    const project = windowlight()
    const buffers = new Map(
      await Promise.all(
        [...sourceIds(project)].map(async (id) => {
          const response = await fetch('/' + id + '.wav')
          if (!response.ok) throw new Error('Missing source ' + id)
          return [id, await decoder.decodeAudioData(await response.arrayBuffer())]
        }),
      ),
    )
    const mix = await renderMix(project, buffers, sampleRate)
    const channels = [mix.getChannelData(0), mix.getChannelData(1)]
    const measures = []
    let peak = 0
    for (let bar = 0; bar < 20; bar++) {
      const start = Math.round(seconds(bar * 4, project.bpm) * sampleRate)
      const end = Math.round(seconds((bar + 1) * 4, project.bpm) * sampleRate)
      let energy = 0
      for (const channel of channels) {
        for (let frame = start; frame < end; frame++) {
          const sample = channel[frame]
          peak = Math.max(peak, Math.abs(sample))
          energy += sample * sample
        }
      }
      measures.push(Math.round(10 * Math.log10(energy / (2 * (end - start))) * 10) / 10)
    }
    if (!(peak > 0.1 && peak < 1)) throw new Error('Unexpected mix peak of ' + peak)
    const from = Math.round(seconds(24, project.bpm) * sampleRate)
    const frames = Math.round(seconds(16, project.bpm) * sampleRate)
    const preview = channels.map((channel) => channel.slice(from, from + frames))
    const peaks = Array.from({ length: 60 }, (_, index) => {
      const start = Math.floor((frames * index) / 60)
      const end = Math.floor((frames * (index + 1)) / 60)
      let max = 0
      for (const channel of preview) {
        for (let frame = start; frame < end; frame++) {
          channel[frame] *= Math.min(
            1,
            frame / (0.08 * sampleRate),
            (frames - frame) / (0.29 * sampleRate),
          )
          max = Math.max(max, Math.abs(channel[frame]))
        }
      }
      return max
    })
    const highest = Math.max(...peaks)
    window.downloadWindowlight = async (full) => {
      const bytes = await encodeMp3(full ? channels : preview, sampleRate, full ? 256 : 192)
      const url = URL.createObjectURL(new Blob([bytes], { type: 'audio/mpeg' }))
      const link = document.createElement('a')
      link.href = url
      link.download = full ? 'Windowlight.mp3' : 'preview.mp3'
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    }
    return {
      preview: {
        duration: Math.round(frames / sampleRate),
        peaks: peaks.map((value) => Math.round((value / highest) * 100) / 100),
      },
      mix: { duration: mix.duration, peak, rmsByBarDb: measures },
    }
  })
  async function download(path, full) {
    const pending = page.waitForEvent('download')
    await page.evaluate((full) => window.downloadWindowlight(full), full)
    await (await pending).saveAs(path)
  }
  if (process.argv[2]) await download(process.argv[2], true)
  await download('public/demo/windowlight/preview.mp3', false)
  await writeFile('src/project/windowlight-preview.json', JSON.stringify(result.preview) + '\n')
  console.log(JSON.stringify(result.mix, null, 2))
} finally {
  await browser?.close()
  await server.close()
}
