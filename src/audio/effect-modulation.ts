import { chorusDelay, flangerDelay } from '../project/effects'
import { cutoff, parallel, type Stage } from './effect-stage'

function delayModulation(ctx: BaseAudioContext, center: number): Stage {
  const input = ctx.createGain()
  input.channelCount = 2
  input.channelCountMode = 'explicit'
  const splitter = ctx.createChannelSplitter(2)
  const merger = ctx.createChannelMerger(2)
  input.connect(splitter)
  const oscillator = ctx.createOscillator()
  const lanes = [0, 1].map((channel) => {
    const delay = ctx.createDelay(0.04)
    const modulation = ctx.createGain()
    delay.delayTime.value = center
    splitter.connect(delay, channel)
    delay.connect(merger, 0, channel)
    oscillator.connect(modulation).connect(delay.delayTime)
    return { delay, modulation, sign: channel === 0 ? 1 : -1 }
  })
  const paths = parallel(ctx, input, merger)
  oscillator.start()
  return {
    ...paths,
    nodes: [
      ...paths.nodes,
      input,
      splitter,
      merger,
      oscillator,
      ...lanes.flatMap(({ delay, modulation }) => [delay, modulation]),
    ],
    dispose: () => oscillator.stop(),
    update(values, set) {
      set(oscillator.frequency, values.rate)
      for (const { modulation, sign } of lanes) set(modulation.gain, (sign * values.depth) / 1000)
      paths.setMix(values.mix, set)
    },
  }
}

export const chorus = (ctx: BaseAudioContext) => delayModulation(ctx, chorusDelay)
export const flanger = (ctx: BaseAudioContext) => delayModulation(ctx, flangerDelay)

export function phaser(ctx: BaseAudioContext): Stage {
  const oscillator = ctx.createOscillator()
  const spread = ctx.createGain()
  oscillator.connect(spread)
  const ratios = [0.72, 0.94, 1.19, 1.5]
  const stages = ratios.map(() => {
    const filter = ctx.createBiquadFilter()
    filter.type = 'allpass'
    filter.Q.value = 0.72
    spread.connect(filter.detune)
    return filter
  })
  for (let i = 1; i < stages.length; i++) stages[i - 1].connect(stages[i])
  const paths = parallel(ctx, stages[0], stages[stages.length - 1])
  oscillator.start()
  return {
    ...paths,
    nodes: [...paths.nodes, oscillator, spread, ...stages],
    dispose: () => oscillator.stop(),
    update(values, set) {
      set(oscillator.frequency, values.rate)
      set(spread.gain, values.depth * 1200)
      stages.forEach((stage, index) =>
        set(stage.frequency, cutoff(ctx, values.center * ratios[index])),
      )
      paths.setMix(values.mix, set)
    },
  }
}

export function tremolo(ctx: BaseAudioContext): Stage {
  const audio = ctx.createGain()
  const oscillator = ctx.createOscillator()
  const amount = ctx.createGain()
  oscillator.connect(amount).connect(audio.gain)
  oscillator.start()
  return {
    input: audio,
    output: audio,
    nodes: [audio, oscillator, amount],
    dispose: () => oscillator.stop(),
    update(values, set) {
      const depth = values.depth / 200
      set(oscillator.frequency, values.rate)
      set(amount.gain, depth)
      set(audio.gain, 1 - depth)
    },
  }
}
