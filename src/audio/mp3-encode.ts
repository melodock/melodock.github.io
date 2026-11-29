import encoderUrl from '@breezystack/lamejs?url&no-inline'
import { pcm16 } from './pcm'

export async function encodeMp3(channels: Float32Array[], sampleRate: number, bitrate: number) {
  const { Mp3Encoder }: typeof import('@breezystack/lamejs') = await import(
    /* @vite-ignore */ encoderUrl
  )
  const encoder = new Mp3Encoder(2, sampleRate, bitrate)
  const block = 1152
  const left = new Int16Array(block)
  const right = new Int16Array(block)
  const chunks: Uint8Array[] = []
  const frameCount = channels[0].length
  for (let start = 0; start < frameCount; start += block) {
    const size = Math.min(block, frameCount - start)
    for (let i = 0; i < size; i++) {
      left[i] = pcm16(channels[0][start + i])
      right[i] = pcm16(channels[1][start + i])
    }
    chunks.push(encoder.encodeBuffer(left.subarray(0, size), right.subarray(0, size)))
  }
  chunks.push(encoder.flush())
  const bytes = new Uint8Array(chunks.reduce((length, chunk) => length + chunk.length, 0))
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.length
  }
  return bytes.buffer
}
