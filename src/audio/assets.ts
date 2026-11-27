import type { Engine } from './engine'
import { peakStride } from './pcm'
export interface Wave {
  data: Float32Array
  span: number
  max: number
}
type Products = { peaks: ArrayBuffer; wav: ArrayBuffer; reverse: Float32Array<ArrayBuffer>[] }
export function processPCM<Kind extends keyof Products>(
  buffer: AudioBuffer,
  kind: Kind,
): Promise<Products[Kind]> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./pcm.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (event) => {
      worker.terminate()
      resolve(event.data)
    }
    worker.onerror = (event) => {
      worker.terminate()
      reject(new Error(event.message || 'Audio processing failed.'))
    }
    worker.onmessageerror = () => {
      worker.terminate()
      reject(new Error('The browser could not read the processed audio.'))
    }
    try {
      const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) =>
        buffer.getChannelData(i).slice(),
      )
      worker.postMessage(
        { channels, rate: buffer.sampleRate, kind },
        channels.map((c) => c.buffer),
      )
    } catch (error) {
      worker.terminate()
      reject(error)
    }
  })
}
export async function prepareAudio(context: BaseAudioContext, blob: Blob) {
  const buffer = await context.decodeAudioData(await blob.arrayBuffer())
  const data = new Float32Array(await processPCM(buffer, 'peaks'))
  let max = 0.001
  for (const peak of data) max = Math.max(max, Math.abs(peak))
  return { buffer, wave: { data, span: peakStride / buffer.sampleRate, max } }
}
export async function decode(engine: Engine, waves: Map<string, Wave>, id: string, blob: Blob) {
  const { buffer, wave } = await prepareAudio(engine.init(), blob)
  waves.set(id, wave)
  engine.buffers.set(id, buffer)
  return buffer.duration
}
