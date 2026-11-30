import { peaks, wav } from './pcm'
import { pitchShiftChannels, stretchChannels } from './time-stretch'
import { estimateKey } from './key-analysis'
import { estimateTempo } from './tempo-analysis'
import { encodeMp3 } from './mp3-encode'
self.onmessage = (
  e: MessageEvent<{
    kind:
      | 'wav'
      | 'mp3'
      | 'peaks'
      | 'reverse'
      | 'floatWave'
      | 'pitch'
      | 'stretch'
      | 'loop'
      | 'key'
      | 'tempo'
    channels: Float32Array[]
    rate: number
    amount?: number
    windowFrames?: number
    loop?: { frames: number; semitones: number }
  }>,
) => {
  const { kind, channels, rate, amount } = e.data
  if (kind === 'mp3') {
    void encodeMp3(channels, rate, amount!).then(
      (bytes) => self.postMessage(bytes, { transfer: [bytes] }),
      () => self.postMessage({ encodingError: 'MP3 encoding failed. Try again or choose WAV.' }),
    )
    return
  }
  if (kind === 'key') {
    self.postMessage(estimateKey(channels, rate))
    return
  }
  if (kind === 'tempo') {
    self.postMessage(estimateTempo(channels, rate, e.data.windowFrames))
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
  if (kind === 'stretch' || kind === 'loop') {
    const audio =
      kind === 'loop'
        ? pitchShiftChannels(channels, rate, e.data.loop!.semitones, e.data.loop!.frames)
        : stretchChannels(channels, amount!, rate)
    self.postMessage(audio, { transfer: audio.map((channel) => channel.buffer) })
    return
  }
  if (kind === 'reverse') {
    for (const channel of channels) channel.reverse()
    self.postMessage(channels, { transfer: channels.map((channel) => channel.buffer) })
    return
  }
  if (kind === 'floatWave') {
    const bytes = wav(channels, rate, 'float32')
    const shape = peaks(channels).buffer
    self.postMessage({ bytes, peaks: shape }, { transfer: [bytes, shape] })
    return
  }
  const result =
    kind === 'wav' ? wav(channels, rate, amount === 24 ? 24 : 16) : peaks(channels).buffer
  self.postMessage(result, { transfer: [result] })
}
