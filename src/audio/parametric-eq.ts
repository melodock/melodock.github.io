import type { ParametricEq } from '../project/effects'
import { butterworthQ, eqHasSlope, type EqBand } from '../project/parametric-eq'
import { amplitude, cutoff, type SetParam } from './effect-stage'
import type { EffectStage } from './effects'

type Section = { band: EqBand; key: string; q: number }
const immediate: SetParam = (param, value) => {
  param.value = value
}

function sections(bands: readonly EqBand[]): Section[] {
  return bands.flatMap((band) => {
    if (!band.enabled) return []
    if (!eqHasSlope(band.shape)) return [{ band, key: `${band.id}:${band.shape}`, q: band.q }]
    const count = band.slope / 12
    return Array.from({ length: count }, (_, index) => ({
      band,
      key: `${band.id}:${band.shape}:${count}:${index}`,
      // Web Audio represents the Q of low/high-pass biquads in dB.
      q: 20 * Math.log10(butterworthQ(index, count)),
    }))
  })
}

function tune(node: BiquadFilterNode, { band, q }: Section, set: SetParam) {
  if (node.type !== band.shape) node.type = band.shape
  set(node.frequency, cutoff(node.context, band.frequency))
  set(node.Q, q)
  set(node.gain, band.gain)
}

export type EqSpectrum = {
  before: AnalyserNode[]
  after: AnalyserNode[]
  close: () => void
}

function analysisTap(ctx: BaseAudioContext, source: AudioNode, channels: number) {
  const analysers = Array.from({ length: channels }, () => {
    const analyser = ctx.createAnalyser()
    analyser.fftSize = 8192
    analyser.smoothingTimeConstant = 0.72
    return analyser
  })
  const splitter = channels > 1 ? ctx.createChannelSplitter(channels) : undefined
  const tap = splitter ?? analysers[0]
  source.connect(tap)
  if (splitter) analysers.forEach((analyser, index) => splitter.connect(analyser, index))
  return {
    analysers,
    close() {
      source.disconnect(tap)
      splitter?.disconnect()
    },
  }
}

export function parametricStage(ctx: BaseAudioContext, id: string, channels: number): EffectStage {
  const input = ctx.createGain()
  const output = ctx.createGain()
  let filters = new Map<string, BiquadFilterNode>()
  let links: AudioNode[] = [input, output]
  let spectrum: EqSpectrum | undefined
  let previous: ParametricEq | undefined
  input.connect(output)
  return {
    id,
    input,
    output,
    nodes: [],
    apply(next, set) {
      if (next.kind !== 'parametric' || next === previous) return
      previous = next
      const plan = sections(next.bands)
      if (
        plan.length !== filters.size ||
        plan.some(({ key }, index) => filters.get(key) !== links[index + 1])
      ) {
        for (let i = 1; i < links.length; i++) links[i - 1].disconnect(links[i])
        filters = new Map(
          plan.map((section) => {
            const node = filters.get(section.key) ?? ctx.createBiquadFilter()
            tune(node, section, filters.has(section.key) ? set : immediate)
            return [section.key, node]
          }),
        )
        links = [input, ...filters.values(), output]
        for (let i = 1; i < links.length; i++) links[i - 1].connect(links[i])
      } else {
        for (const section of plan) tune(filters.get(section.key)!, section, set)
      }
      set(output.gain, amplitude(next.params.output))
    },
    spectrum() {
      if (spectrum) return spectrum
      const before = analysisTap(ctx, input, channels)
      const after = analysisTap(ctx, output, channels)
      const active: EqSpectrum = {
        before: before.analysers,
        after: after.analysers,
        close() {
          if (spectrum !== active) return
          before.close()
          after.close()
          spectrum = undefined
        },
      }
      spectrum = active
      return active
    },
    dispose() {
      spectrum?.close()
      for (const node of links) node.disconnect()
    },
  }
}

export function eqResponse(context: BaseAudioContext) {
  const filter = context.createBiquadFilter()
  let magnitude = new Float32Array(0)
  let phase = new Float32Array(0)
  return (frequencies: Float32Array<ArrayBuffer>, bands: readonly EqBand[], trim = 0) => {
    if (magnitude.length !== frequencies.length) {
      magnitude = new Float32Array(frequencies.length)
      phase = new Float32Array(frequencies.length)
    }
    const response = new Float32Array(frequencies.length).fill(trim)
    for (const section of sections(bands)) {
      tune(filter, section, immediate)
      filter.getFrequencyResponse(frequencies, magnitude, phase)
      for (let i = 0; i < response.length; i++)
        response[i] += 20 * Math.log10(Math.max(1e-6, magnitude[i]))
    }
    return response
  }
}
