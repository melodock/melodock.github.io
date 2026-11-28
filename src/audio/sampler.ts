import { drumPadFor } from '../project/drums'
import type { SamplePad, Track } from '../project/model'
import type { Buffers } from './graph'

export function resolveSamplePad(track: Track, pitch: number, buffers: Buffers) {
  const canonicalPitch = drumPadFor(pitch)?.pitch
  const pad = track.samplePads?.find((sample) => sample.pitch === canonicalPitch)
  if (!pad) return
  const buffer = buffers.get(pad.asset)
  if (!buffer) throw new Error('Missing audio for ' + pad.name)
  return { ...pad, buffer, seconds: Math.min(pad.seconds, buffer.duration - pad.offset) }
}

export function samplePadVoice(
  context: BaseAudioContext,
  target: AudioNode,
  pad: SamplePad & { buffer: AudioBuffer },
  velocity: number,
  when: number,
  duration = pad.seconds,
  elapsed = 0,
) {
  const length = Math.min(duration, pad.seconds - elapsed)
  if (length <= 0 || velocity <= 0) return
  const source = context.createBufferSource()
  const gain = context.createGain()
  const level = velocity * 10 ** (pad.gainDb / 20)
  // Declick arbitrary trim points and starts inside a hit after seeking.
  const fade = Math.min(0.003, length / 3)
  gain.gain.setValueAtTime(0, when)
  gain.gain.linearRampToValueAtTime(level, when + fade)
  gain.gain.setValueAtTime(level, when + length - fade)
  gain.gain.linearRampToValueAtTime(0, when + length)
  source.buffer = pad.buffer
  source.connect(gain).connect(target)
  source.onended = () => {
    source.disconnect()
    gain.disconnect()
  }
  source.start(when, pad.offset + elapsed, length)
  return { sources: [source], release() {} }
}
