import { peaks, wav } from './pcm'
self.onmessage = (
  e: MessageEvent<{ kind: 'wav' | 'peaks' | 'reverse'; channels: Float32Array[]; rate: number }>,
) => {
  const { kind, channels, rate } = e.data
  if (kind === 'reverse') {
    for (const channel of channels) channel.reverse()
    self.postMessage(channels, { transfer: channels.map((channel) => channel.buffer) })
    return
  }
  const result = kind === 'wav' ? wav(channels, rate) : peaks(channels).buffer
  self.postMessage(result, { transfer: [result] })
}
