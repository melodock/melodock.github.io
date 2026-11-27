import { peaks, wav } from './pcm'
self.onmessage = (
  e: MessageEvent<{ kind: 'wav' | 'peaks'; channels: Float32Array[]; rate: number }>,
) => {
  const { kind, channels, rate } = e.data
  const result = kind === 'wav' ? wav(channels, rate) : peaks(channels).buffer
  self.postMessage(result, { transfer: [result] })
}
