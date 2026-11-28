import { drumPadFor } from '../project/drums'
import type { SamplePad, Track } from '../project/model'
import type { Buffers } from './graph'

interface ResolvedPad extends SamplePad {
  buffer: AudioBuffer
  rate: number
  duration: number
}

function samplePlaybackRate(pad: SamplePad) {
  const cents = (pad.tuneSemitones ?? 0) * 100 + (pad.tuneCents ?? 0)
  return Math.fround(2 ** (cents / 1200))
}

export function samplePlaybackDuration(pad: SamplePad, buffer: AudioBuffer) {
  const available = Math.min(pad.seconds, buffer.duration - pad.offset)
  return Math.max(0, available) / samplePlaybackRate(pad)
}

export function resolveSamplePad(
  track: Track,
  pitch: number,
  buffers: Buffers,
): ResolvedPad | undefined {
  const canonicalPitch = drumPadFor(pitch)?.pitch
  const pad = track.samplePads?.find((sample) => sample.pitch === canonicalPitch)
  if (!pad) return
  const buffer = buffers.get(pad.asset)
  if (!buffer) throw new Error('Missing audio for ' + pad.name)
  return {
    ...pad,
    buffer,
    rate: samplePlaybackRate(pad),
    duration: samplePlaybackDuration(pad, buffer),
  }
}

export function samplePadVoice(
  context: BaseAudioContext,
  target: AudioNode,
  pad: ResolvedPad,
  velocity: number,
  when: number,
  duration = pad.duration,
  elapsed = 0,
) {
  const length = Math.min(duration, pad.duration - elapsed)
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
  source.playbackRate.value = pad.rate
  source.connect(gain).connect(target)
  source.onended = () => {
    source.disconnect()
    gain.disconnect()
  }
  // Web Audio expects the offset and length in buffer seconds.
  source.start(when, pad.offset + elapsed * pad.rate, length * pad.rate)
  return { sources: [source], release() {} }
}
