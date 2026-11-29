import { amplitude, cutoff, parallel, type Stage } from './effect-stage'

export function passFilters(ctx: BaseAudioContext): Stage {
  const high = ctx.createBiquadFilter()
  const low = ctx.createBiquadFilter()
  high.type = 'highpass'
  low.type = 'lowpass'
  high.Q.value = -3
  low.Q.value = -3
  high.connect(low)
  return {
    input: high,
    output: low,
    nodes: [high, low],
    update(values, set) {
      set(high.frequency, cutoff(ctx, values.highpass))
      set(low.frequency, cutoff(ctx, values.lowpass))
    },
  }
}

const bandFrequencies = { bass: 80, low: 320, middle: 1000, high: 3200, air: 10000 }
export function graphicEq(ctx: BaseAudioContext): Stage {
  const bands = Object.entries(bandFrequencies).map(([key, frequency]) => {
    const filter = ctx.createBiquadFilter()
    filter.type = key === 'bass' ? 'lowshelf' : key === 'air' ? 'highshelf' : 'peaking'
    filter.frequency.value = cutoff(ctx, frequency)
    filter.Q.value = 0.85
    return { key, filter }
  })
  const nodes = bands.map(({ filter }) => filter)
  for (let i = 1; i < nodes.length; i++) nodes[i - 1].connect(nodes[i])
  return {
    input: nodes[0],
    output: nodes[nodes.length - 1],
    nodes,
    update(values, set) {
      for (const { key, filter } of bands) set(filter.gain, values[key])
    },
  }
}

export function stereoWidth(ctx: BaseAudioContext, channels: number): Stage {
  if (channels === 1) {
    const input = ctx.createGain()
    return { input, output: input, nodes: [input], update() {} }
  }
  const splitter = ctx.createChannelSplitter(2)
  const merger = ctx.createChannelMerger(2)
  const matrix = Array.from({ length: 4 }, (_, index) => {
    const source = Math.floor(index / 2)
    const target = index % 2
    const gain = ctx.createGain()
    splitter.connect(gain, source)
    gain.connect(merger, 0, target)
    return { gain, diagonal: source === target }
  })
  return {
    input: splitter,
    output: merger,
    nodes: [splitter, ...matrix.map(({ gain }) => gain), merger],
    update(values, set) {
      for (const { gain, diagonal } of matrix)
        set(gain.gain, (1 + (diagonal ? values.width : -values.width) / 100) / 2)
    },
  }
}

export function hardDistortion(ctx: BaseAudioContext): Stage {
  const preamp = ctx.createGain()
  const clipper = ctx.createWaveShaper()
  const tone = ctx.createBiquadFilter()
  const post = ctx.createGain()
  // Preamp drive can exceed the shaper's domain. Outside ±1, the endpoints are held.
  clipper.curve = new Float32Array([-1, 0, 1])
  clipper.oversample = '2x'
  tone.type = 'lowpass'
  tone.Q.value = -3
  preamp.connect(clipper).connect(tone).connect(post)
  const paths = parallel(ctx, preamp, post)
  return {
    ...paths,
    nodes: [...paths.nodes, preamp, clipper, tone, post],
    update(values, set) {
      set(preamp.gain, amplitude(values.drive))
      set(tone.frequency, cutoff(ctx, values.tone))
      set(post.gain, amplitude(values.output))
      paths.setMix(values.mix, set)
    },
  }
}
