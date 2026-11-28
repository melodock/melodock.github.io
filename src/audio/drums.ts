import { drumPadFor, drumPads, type GeneratedDrumKit, type DrumPad } from '../project/drums'

const tau = Math.PI * 2
const samples = new Map<string, AudioBuffer>()

function drumBuffer(context: BaseAudioContext, kit: GeneratedDrumKit, pad: DrumPad) {
  const sampleRate = context.sampleRate
  const key = kit + '/' + pad.pitch + '/' + sampleRate
  const ready = samples.get(key)
  if (ready) return ready
  const deep = kit === 'warehouse'
  const tape = kit === 'tape-kit'
  const trap = kit === 'trap-kit'
  const buffer = context.createBuffer(1, Math.round(sampleRate * pad.seconds), sampleRate)
  const pcm = buffer.getChannelData(0)
  let seed = pad.pitch * (deep ? 787 : 631)
  let low = 0
  let body = 0
  let tapeHead = 0
  const cutoff = 1 - (deep ? 0.79 : 0.69) ** (32000 / sampleRate)
  const bodyCutoff = 1 - 0.91 ** (32000 / sampleRate)
  const tapeCutoff = 1 - Math.exp((-tau * 2300) / sampleRate)
  const sine = (cycles: number) => Math.sin(tau * cycles)
  for (let frame = 0; frame < pcm.length; frame++) {
    const t = frame / sampleRate
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const white = seed / 0x80000000 - 1
    low += cutoff * (white - low)
    body += bodyCutoff * (white - body)
    const high = white - low
    const ring = (sine(t * 3297) + sine(t * 4799) + sine(t * 6113)) / 3
    let value: number
    switch (pad.pitch) {
      case 36: {
        const fundamental = trap ? 46 : tape ? 61 : deep ? 44 : 57
        const sweep = trap ? 3.6 : tape ? 1.85 : deep ? 2.4 : 3
        const rate = trap ? 11 : tape ? 18 : deep ? 9 : 15
        const phase = fundamental * t + sweep * (1 - Math.exp(-t * 34))
        value =
          0.68 * Math.tanh(sine(phase) * 1.6) * Math.exp(-t * rate) +
          0.105 * high * Math.exp(-t * 165)
        break
      }
      case 38: {
        const shell = sine((deep ? 159 : 188) * t + 0.32 * (1 - Math.exp(-t * 45)))
        const noise = tape ? low - body : high
        const rate = trap ? 37 : tape ? 21 : deep ? 17 : 26
        value = 0.34 * shell * Math.exp(-t * 33) + 0.37 * noise * Math.exp(-t * rate)
        break
      }
      case 39: {
        const bursts =
          Math.exp(-t * 140) +
          (t >= 0.011 ? Math.exp(-(t - 0.011) * 128) : 0) +
          (t >= 0.023 ? Math.exp(-(t - 0.023) * 112) : 0)
        value =
          (high * (trap ? 0.91 : 0.65) + (low - body) * 1.1) *
          (0.57 * bursts + 0.3 * Math.exp(-t * 24))
        break
      }
      case 45: {
        const fundamental = (deep ? 94 : 116) * t + 0.65 * (1 - Math.exp(-t * 23))
        value =
          (0.44 * sine(fundamental) + 0.12 * sine(fundamental * 1.59)) *
            Math.exp(-t * (deep ? 10 : 14)) +
          0.062 * high * Math.exp(-t * 103)
        break
      }
      case 42:
      case 46:
        value =
          (0.24 * high + 0.13 * ring) *
          Math.exp(-t * (pad.pitch === 42 ? (trap ? 97 : 65) : trap ? 19 : deep ? 10 : 15))
        break
      case 49:
        value = (0.25 * high + 0.095 * ring) * Math.exp(-t * (deep ? 5 : 7))
        break
      case 51:
        value =
          (0.18 * sine((deep ? 2841 : 3079) * t) + 0.15 * ring) * Math.exp(-t * 7) +
          0.12 * high * Math.exp(-t * 28)
        break
    }
    if (tape) {
      tapeHead += tapeCutoff * (value - tapeHead)
      value = Math.tanh(tapeHead * 2.3) * 0.58
    }
    const edge = Math.min(1, t / 0.0012, (pad.seconds - t) / 0.016)
    pcm[frame] = value * edge
  }
  samples.set(key, buffer)
  return buffer
}

export function drumVoice(
  context: BaseAudioContext,
  target: AudioNode,
  kit: GeneratedDrumKit,
  pitch: number,
  velocity: number,
  start: number,
  duration = Infinity,
  elapsed = 0,
) {
  const pad = drumPadFor(pitch)
  if (!pad) return
  const buffer = drumBuffer(context, kit, pad)
  const remaining = buffer.duration - elapsed
  const length = Math.min(remaining, duration)
  if (length <= 0) return
  const hit = context.createBufferSource()
  const level = context.createGain()
  hit.buffer = buffer
  const gain = velocity * 0.86
  level.gain.value = gain
  if (elapsed || length < remaining) {
    const fade = Math.min(length / 3, 0.006)
    level.gain.setValueAtTime(elapsed ? 0 : gain, start)
    if (elapsed) level.gain.linearRampToValueAtTime(gain, start + fade)
    if (length < remaining) {
      level.gain.setValueAtTime(gain, start + length - fade)
      level.gain.linearRampToValueAtTime(0, start + length)
    }
  }
  hit.connect(level).connect(target)
  hit.onended = () => {
    hit.disconnect()
    level.disconnect()
  }
  hit.start(start, elapsed, length)
  // A pad's release does not gate its one-shot.
  return { sources: [hit], release() {} }
}

export function prepareDrumKit(context: BaseAudioContext, kit: GeneratedDrumKit) {
  for (const pad of drumPads) drumBuffer(context, kit, pad)
}
