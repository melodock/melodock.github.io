import { defaultInstrument, getInstrument, type InstrumentId } from '../project/instruments'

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
) {
  if (velocity <= 0) return []
  if (id === undefined || id === defaultInstrument)
    return [triangleVoice(ctx, target, pitch, velocity, start, duration)]

  const instrument = getInstrument(id)
  const baseFrequency = frequencyOf(pitch)
  const envelope = ctx.createGain()
  const attack = Math.min(instrument.attack, duration / 3)
  const release = Math.min(instrument.release, duration / 3)
  const end = start + duration
  const hold = end - release
  envelope.gain.setValueAtTime(0, start)
  envelope.gain.linearRampToValueAtTime(1, start + attack)
  const decayEnd = Math.min(start + attack + instrument.decay, hold)
  const sustain = instrument.sustain ** ((decayEnd - start - attack) / instrument.decay)
  envelope.gain.exponentialRampToValueAtTime(sustain, decayEnd)
  if (decayEnd < hold) envelope.gain.setValueAtTime(sustain, hold)
  envelope.gain.linearRampToValueAtTime(0, end)
  let filter: BiquadFilterNode | undefined
  if (instrument.cutoff) {
    filter = ctx.createBiquadFilter()
    // Open the filter when playing high notes so their fundamental stays audible.
    filter.frequency.value = Math.max(instrument.cutoff, baseFrequency * 1.3)
    filter.Q.value = 0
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
    osc.stop(end)
  }
  let remaining = sources.length
  if (remaining === 0) disconnect()
  return sources

  function disconnect() {
    envelope.disconnect()
    filter?.disconnect()
  }
}
