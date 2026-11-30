import type { Engine } from './engine'
import type { MusicalKey } from '../project/musical-key'
import { keyWindowSize } from './key-analysis'
import { peakStride } from './pcm'
export interface Wave {
  data: Float32Array
  span: number
  max: number
}
type Products = {
  peaks: ArrayBuffer
  wav: ArrayBuffer
  mp3: ArrayBuffer
  reverse: Float32Array<ArrayBuffer>[]
  pitch: { channels: Float32Array<ArrayBuffer>[]; peaks: ArrayBuffer }
  stretch: Float32Array<ArrayBuffer>[]
  loop: Float32Array<ArrayBuffer>[]
  floatWave: { bytes: ArrayBuffer; peaks: ArrayBuffer }
  key: MusicalKey[]
  tempo: number[]
}

type AudioSpan = { offset: number; seconds: number }

function keyAnalysisChannels(buffer: AudioBuffer, { offset, seconds }: AudioSpan) {
  const size = keyWindowSize(buffer.sampleRate)
  const first = Math.round(offset * buffer.sampleRate)
  const last = Math.min(buffer.length, Math.round((offset + seconds) * buffer.sampleRate)) - size
  const available = last - first
  const count = Math.min(
    Math.floor(128 / buffer.numberOfChannels),
    1 + Math.floor(available / (size / 2)),
  )
  return Array.from({ length: buffer.numberOfChannels }, (_, i) => {
    const source = buffer.getChannelData(i)
    const windows = new Float32Array(Math.max(0, count) * size)
    for (let frame = 0; frame < count; frame++) {
      const start = first + Math.round((frame * available) / Math.max(1, count - 1))
      windows.set(source.subarray(start, start + size), frame * size)
    }
    return windows
  })
}

function tempoAnalysisInput(buffer: AudioBuffer, { offset, seconds }: AudioSpan) {
  const rate = buffer.sampleRate
  const first = Math.round(offset * rate)
  const length = Math.max(0, Math.min(buffer.length, Math.round((offset + seconds) * rate)) - first)
  const count = length <= 16 * rate ? 1 : length <= 32 * rate ? 2 : 3
  const windowFrames = Math.min(Math.floor(length / count), 16 * rate)
  const channels = Array.from({ length: Math.min(2, buffer.numberOfChannels) }, (_, index) => {
    const source = buffer.getChannelData(index)
    const windows = new Float32Array(count * windowFrames)
    for (let window = 0; window < count; window++) {
      const start = first + Math.round((window * (length - windowFrames)) / Math.max(1, count - 1))
      windows.set(source.subarray(start, start + windowFrames), window * windowFrames)
    }
    return windows
  })
  return { channels, windowFrames }
}

export function processPCM<Kind extends keyof Products>(
  buffer: AudioBuffer,
  kind: Kind,
  ...settings: Kind extends 'key'
    ? [span: AudioSpan]
    : Kind extends 'loop'
      ? [settings: { frames: number; semitones: number }, signal?: AbortSignal]
      : Kind extends 'tempo'
        ? [span: AudioSpan, signal?: AbortSignal]
        : Kind extends 'pitch' | 'stretch'
          ? [amount: number, signal?: AbortSignal]
          : Kind extends 'mp3'
            ? [bitrate: number]
            : Kind extends 'wav'
              ? [depth?: 16 | 24]
              : []
): Promise<Products[Kind]> {
  const [argument, signal] = settings
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted()
    const worker = new Worker(new URL('./pcm.worker.ts', import.meta.url), { type: 'module' })
    function close() {
      worker.terminate()
      signal?.removeEventListener('abort', abort)
    }
    function abort() {
      close()
      reject(signal?.reason)
    }
    signal?.addEventListener('abort', abort, { once: true })
    worker.onmessage = (event) => {
      close()
      if (typeof event.data?.encodingError === 'string') reject(new Error(event.data.encodingError))
      else resolve(event.data)
    }
    worker.onerror = (event) => {
      close()
      reject(new Error(event.message || 'Audio processing failed.'))
    }
    worker.onmessageerror = () => {
      close()
      reject(new Error('The browser could not read the processed audio.'))
    }
    try {
      const tempo =
        kind === 'tempo' && typeof argument === 'object' && 'offset' in argument
          ? tempoAnalysisInput(buffer, argument)
          : undefined
      const channels =
        tempo?.channels ??
        (kind === 'key' && typeof argument === 'object' && 'offset' in argument
          ? keyAnalysisChannels(buffer, argument)
          : Array.from({ length: buffer.numberOfChannels }, (_, i) =>
              buffer.getChannelData(i).slice(),
            ))
      worker.postMessage(
        {
          channels,
          rate: buffer.sampleRate,
          kind,
          amount: typeof argument === 'number' ? argument : undefined,
          loop: kind === 'loop' ? argument : undefined,
          windowFrames: tempo?.windowFrames,
        },
        channels.map((c) => c.buffer),
      )
    } catch (error) {
      close()
      reject(error)
    }
  })
}
export function makeWave(buffer: AudioBuffer, peaks: ArrayBuffer): Wave {
  const data = new Float32Array(peaks)
  let max = 0.001
  for (const peak of data) max = Math.max(max, Math.abs(peak))
  return { data, span: peakStride / buffer.sampleRate, max }
}
export function copyAudioChannels(
  context: BaseAudioContext,
  channels: Float32Array<ArrayBuffer>[],
  rate: number,
) {
  const buffer = context.createBuffer(channels.length, channels[0].length, rate)
  channels.forEach((channel, index) => buffer.copyToChannel(channel, index))
  return buffer
}
export async function prepareAudio(context: BaseAudioContext, blob: Blob) {
  const buffer = await context.decodeAudioData(await blob.arrayBuffer())
  return { buffer, wave: makeWave(buffer, await processPCM(buffer, 'peaks')) }
}
export async function prepareFloatWave(buffer: AudioBuffer) {
  const { bytes, peaks } = await processPCM(buffer, 'floatWave')
  return { buffer, wave: makeWave(buffer, peaks), blob: new Blob([bytes], { type: 'audio/wav' }) }
}
export async function decode(engine: Engine, waves: Map<string, Wave>, id: string, blob: Blob) {
  const { buffer, wave } = await prepareAudio(engine.init(), blob)
  waves.set(id, wave)
  engine.buffers.set(id, buffer)
  return buffer.duration
}
