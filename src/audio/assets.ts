import type { Engine } from './engine'
import { peakStride } from './pcm'
export interface Wave {
  data: Float32Array
  span: number
  max: number
}
export function processPCM(buffer: AudioBuffer, kind: 'peaks' | 'wav'): Promise<ArrayBuffer> {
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
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) =>
      buffer.getChannelData(i).slice(),
    )
    worker.postMessage(
      { channels, rate: buffer.sampleRate, kind },
      channels.map((c) => c.buffer),
    )
  })
}
export async function decode(engine: Engine, waves: Map<string, Wave>, id: string, blob: Blob) {
  const buffer = await engine.init().decodeAudioData(await blob.arrayBuffer())
  const data = new Float32Array(await processPCM(buffer, 'peaks'))
  let max = 0.001
  for (const peak of data) max = Math.max(max, Math.abs(peak))
  waves.set(id, { data, span: peakStride / buffer.sampleRate, max })
  engine.buffers.set(id, buffer)
  return buffer.duration
}
