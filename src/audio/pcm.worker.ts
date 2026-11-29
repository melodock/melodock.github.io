import { peaks, wav } from './pcm'
import { pitchShiftChannels, stretchChannels } from './time-stretch'
import { estimateKey } from './key-analysis'
self.onmessage = (
  e: MessageEvent<{
    kind: 'wav' | 'peaks' | 'reverse' | 'floatWave' | 'pitch' | 'stretch' | 'key'
    channels: Float32Array[]
    rate: number
    amount?: number
  }>,
) => {
  const { kind, channels, rate, amount } = e.data
  if (kind === 'key') {
    self.postMessage(estimateKey(channels, rate))
    return
  }
  if (kind === 'pitch') {
    const audio = pitchShiftChannels(channels, rate, amount!)
    const shape = peaks(audio).buffer
    self.postMessage(
      { channels: audio, peaks: shape },
      { transfer: [...audio.map((channel) => channel.buffer), shape] },
    )
    return
  }
  if (kind === 'stretch') {
    const audio = stretchChannels(channels, amount!, rate)
    self.postMessage(audio, { transfer: audio.map((channel) => channel.buffer) })
    return
  }
  if (kind === 'reverse') {
    for (const channel of channels) channel.reverse()
    self.postMessage(channels, { transfer: channels.map((channel) => channel.buffer) })
    return
  }
  if (kind === 'floatWave') {
    const bytes = wav(channels, rate, true)
    const shape = peaks(channels).buffer
    self.postMessage({ bytes, peaks: shape }, { transfer: [bytes, shape] })
    return
  }
  const result = kind === 'wav' ? wav(channels, rate) : peaks(channels).buffer
  self.postMessage(result, { transfer: [result] })
}
