import {
  defaultInstrument,
  getInstrument,
  isDrumKit,
  isSampledInstrument,
  type InstrumentId,
} from '../project/instruments'
import { sampleVoice } from './sample-instruments'
import { drumVoice } from './drums'

const frequencyOf = (pitch: number) => 440 * 2 ** ((pitch - 69) / 12)

export function triangleVoice(
  ctx: BaseAudioContext,
  target: AudioNode,
  pitch: number,
  velocity: number,
  start: number,
  duration: number,
) {
  const osc = ctx.createOscillator()
  const env = ctx.createGain()
  osc.type = 'triangle'
  osc.frequency.value = frequencyOf(pitch)
  const peak = Math.max(0.0001, velocity * 0.22)
  env.gain.setValueAtTime(0, start)
  env.gain.linearRampToValueAtTime(peak, start + Math.min(0.009, duration / 4))
  env.gain.exponentialRampToValueAtTime(peak * 0.62, start + duration * 0.62)
  env.gain.linearRampToValueAtTime(0, start + duration)
  osc.connect(env).connect(target)
  osc.onended = () => {
    osc.disconnect()
    env.disconnect()
  }
  osc.start(start)
  osc.stop(start + duration)
  return osc
}

export function playInstrument(
  ctx: BaseAudioContext,
  target: AudioNode,
  id: InstrumentId | undefined,
  pitch: number,
  velocity: number,
  start: number,
  duration: number,
  elapsed = 0,
): AudioScheduledSourceNode[] {
  if (velocity <= 0) return []
  if (id === undefined || id === defaultInstrument)
    return [triangleVoice(ctx, target, pitch, velocity, start, duration)]
  return instrumentVoice(ctx, target, id, pitch, velocity, start, duration, elapsed)?.sources ?? []
}

export function instrumentVoice(
  ctx: BaseAudioContext,
  target: AudioNode,
  id: InstrumentId | undefined,
  pitch: number,
  velocity: number,
  start: number,
  duration?: number,
  elapsed = 0,
) {
  if (isSampledInstrument(id)) {
    const voice = sampleVoice(ctx, target, id, pitch, velocity, start, duration, elapsed)
    return voice && { sources: [voice.source], release: voice.release }
  }
  if (isDrumKit(id)) return drumVoice(ctx, target, id, pitch, velocity, start, duration, elapsed)
  const instrument = getInstrument(id)
  if (!('layers' in instrument)) return
  const baseFrequency = frequencyOf(pitch)
  const envelope = ctx.createGain()
  const attack = Math.min(instrument.attack, (duration ?? Infinity) / 3)
  const release = Math.min(instrument.release || 0.055, (duration ?? Infinity) / 3)
  const decay = instrument.decay || 0.12
  const end = start + (duration ?? Infinity)
  const hold = end - release
  envelope.gain.setValueAtTime(0, start)
  envelope.gain.linearRampToValueAtTime(1, start + attack)
  const decayEnd = Math.min(start + attack + decay, hold)
  const sustain = instrument.sustain ** ((decayEnd - start - attack) / decay)
  envelope.gain.exponentialRampToValueAtTime(sustain, decayEnd)
  if (duration !== undefined) {
    if (decayEnd < hold) envelope.gain.setValueAtTime(sustain, hold)
    envelope.gain.linearRampToValueAtTime(0, end)
  }
  let filter: BiquadFilterNode | undefined
  let motion: OscillatorNode | undefined
  let modulation: GainNode | undefined
  if (instrument.cutoff) {
    filter = ctx.createBiquadFilter()
    // Open the filter when playing high notes so their fundamental stays audible.
    filter.frequency.value = Math.max(instrument.cutoff, baseFrequency * 1.3)
    filter.Q.value = 0
    if (instrument.filterMotion) {
      const { rate, depth, resonance } = instrument.filterMotion
      motion = ctx.createOscillator()
      modulation = ctx.createGain()
      motion.frequency.value = rate
      const angle = 2 * Math.PI * ((rate * elapsed) % 1)
      if (angle) {
        motion.setPeriodicWave(
          ctx.createPeriodicWave([0, Math.sin(angle)], [0, Math.cos(angle)], {
            disableNormalization: true,
          }),
        )
      }
      modulation.gain.value = depth
      filter.Q.value = resonance
      motion.connect(modulation).connect(filter.frequency)
      motion.start(start)
      if (duration !== undefined) motion.stop(end)
    }
    envelope.connect(filter).connect(target)
  } else envelope.connect(target)

  const sources: OscillatorNode[] = []
  for (const layer of instrument.layers) {
    const frequency = baseFrequency * (layer.ratio ?? 1) * 2 ** ((layer.cents ?? 0) / 1200)
    if (frequency >= ctx.sampleRate / 2) continue
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = layer.wave
    osc.frequency.value = frequency
    if (layer.pitchDrop) {
      const { cents, timeConstant } = layer.pitchDrop
      osc.detune.setValueAtTime(cents * Math.exp(-elapsed / timeConstant), start)
      osc.detune.setTargetAtTime(0, start, timeConstant)
    }
    const level = layer.level * velocity
    gain.gain.value = level
    if (layer.decay) {
      gain.gain.setValueAtTime(level, start)
      gain.gain.setTargetAtTime(level * 0.03, start, layer.decay / 3)
    }
    osc.connect(gain).connect(envelope)
    sources.push(osc)
    osc.onended = () => {
      osc.disconnect()
      gain.disconnect()
      remaining -= 1
      if (remaining === 0) disconnect()
    }
    osc.start(start)
    if (duration !== undefined) osc.stop(end)
  }
  let remaining = sources.length
  if (remaining === 0) disconnect()
  return {
    sources,
    release() {
      const now = ctx.currentTime
      const age = Math.max(0, now - start)
      const level =
        age < attack ? age / attack : instrument.sustain ** Math.min(1, (age - attack) / decay)
      envelope.gain.cancelScheduledValues(now)
      envelope.gain.setValueAtTime(level, now)
      envelope.gain.linearRampToValueAtTime(0, now + release)
      for (const source of sources) source.stop(now + release)
    },
  }

  function disconnect() {
    envelope.disconnect()
    filter?.disconnect()
    motion?.stop()
    motion?.disconnect()
    modulation?.disconnect()
  }
}
