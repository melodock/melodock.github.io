import { compressorLatency, type EffectKind, type TrackEffect } from '../project/effects'
import { halfSpeedRates, halfSpeedWindows, type RhythmStep } from '../project/rhythm-effects'
import processorUrl from './effects.worklet.js?url&no-inline'
import { amplitude, parallel, type SetParam, type Stage, type Values } from './effect-stage'
import { graphicEq, hardDistortion, passFilters, stereoWidth } from './effect-tones'
import { chorus, flanger, phaser, tremolo } from './effect-modulation'
import { parametricStage, type EqSpectrum } from './parametric-eq'

const ready = new WeakSet<BaseAudioContext>()
const unavailable = new WeakSet<BaseAudioContext>()
const loading = new WeakMap<BaseAudioContext, Promise<void>>()

export function effectsWorkletUnavailable(context?: BaseAudioContext) {
  return (
    typeof AudioWorkletNode === 'undefined' ||
    (context !== undefined && (!context.audioWorklet || unavailable.has(context)))
  )
}

export function prepareEffectProcessors(context: BaseAudioContext) {
  if (!context.audioWorklet || typeof AudioWorkletNode === 'undefined') return Promise.resolve()
  let task = loading.get(context)
  if (!task) {
    task = context.audioWorklet.addModule(processorUrl).then(
      () => {
        unavailable.delete(context)
        ready.add(context)
      },
      () => {
        // A restricted browser can still use the native processors.
        unavailable.add(context)
        loading.delete(context)
      },
    )
    loading.set(context, task)
  }
  return task
}

function processor(
  ctx: BaseAudioContext,
  name: string,
  channels: number,
  sidechain = false,
  processorOptions?: AudioWorkletNodeOptions['processorOptions'],
) {
  return ready.has(ctx)
    ? new AudioWorkletNode(ctx, name, {
        numberOfInputs: sidechain ? 2 : 1,
        channelCount: sidechain ? 2 : channels,
        channelCountMode: sidechain ? 'clamped-max' : 'explicit',
        outputChannelCount: [channels],
        processorOptions,
      })
    : undefined
}

export interface EffectStage extends Omit<Stage, 'update'> {
  id: string
  apply: (effect: TrackEffect, set: SetParam) => void
  syncClock?: (when: number, origin: number) => void
  spectrum?: () => EqSpectrum
}

function equalizer(ctx: BaseAudioContext): Stage {
  const low = ctx.createBiquadFilter()
  const middle = ctx.createBiquadFilter()
  const high = ctx.createBiquadFilter()
  low.type = 'lowshelf'
  low.frequency.value = 180
  middle.type = 'peaking'
  high.type = 'highshelf'
  high.frequency.value = 3800
  low.connect(middle).connect(high)
  return {
    input: low,
    output: high,
    nodes: [low, middle, high],
    update(values, set) {
      set(low.gain, values.low)
      set(middle.gain, values.middle)
      set(middle.frequency, Math.min(ctx.sampleRate * 0.49, values.frequency))
      set(middle.Q, values.width)
      set(high.gain, values.high)
    },
  }
}

function compressor(ctx: BaseAudioContext, channels: number, sidechain: boolean): Stage {
  const worklet = processor(ctx, 'melodock-compressor-v1', channels, sidechain)
  if (sidechain && !worklet) {
    const dry = ctx.createDelay()
    dry.delayTime.value = compressorLatency(ctx.sampleRate)
    return { input: dry, output: dry, nodes: [dry], update() {} }
  }
  const native = worklet ? undefined : ctx.createDynamicsCompressor()
  if (native) native.knee.value = 6
  const dynamics = worklet ?? native!
  const makeup = ctx.createGain()
  dynamics.connect(makeup)
  return {
    input: dynamics,
    output: makeup,
    nodes: [dynamics, makeup],
    sidechain: sidechain ? worklet : undefined,
    dispose:
      worklet &&
      (() => {
        worklet.port.postMessage('close')
        worklet.port.close()
      }),
    update(values, set) {
      set(worklet?.parameters.get('threshold') ?? native!.threshold, values.threshold)
      set(worklet?.parameters.get('ratio') ?? native!.ratio, values.ratio)
      set(worklet?.parameters.get('attack') ?? native!.attack, values.attack / 1000)
      set(worklet?.parameters.get('release') ?? native!.release, values.release / 1000)
      set(makeup.gain, amplitude(values.makeup))
    },
  }
}

function echo(ctx: BaseAudioContext, channels: number): Stage {
  const worklet = processor(ctx, 'melodock-echo-v1', channels)
  if (worklet) {
    const paths = parallel(ctx, worklet)
    return {
      ...paths,
      nodes: [...paths.nodes, worklet],
      dispose() {
        worklet.port.postMessage('close')
        worklet.port.close()
      },
      update(values, set) {
        set(worklet.parameters.get('time')!, values.time / 1000)
        set(worklet.parameters.get('feedback')!, values.feedback / 100)
        paths.setMix(values.mix, set)
      },
    }
  }
  const delay = ctx.createDelay(1.5)
  const feedback = ctx.createGain()
  delay.connect(feedback).connect(delay)
  const paths = parallel(ctx, delay)
  return {
    ...paths,
    nodes: [...paths.nodes, delay, feedback],
    update(values, set) {
      set(delay.delayTime, values.time / 1000)
      set(feedback.gain, values.feedback / 100)
      paths.setMix(values.mix, set)
    },
  }
}

function roomImpulse(ctx: BaseAudioContext, decay: number) {
  const length = Math.ceil(decay * ctx.sampleRate)
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate)
  for (let channel = 0; channel < 2; channel++) {
    let seed = 2463534242 - channel * 721
    const samples = buffer.getChannelData(channel)
    const onset = Math.round((0.015 + channel * 0.003) * ctx.sampleRate)
    const scale = Math.sqrt(110 / ctx.sampleRate)
    for (let frame = onset; frame < length; frame++) {
      seed ^= seed << 13
      seed ^= seed >>> 17
      seed ^= seed << 5
      const progress = (frame - onset) / (length - onset)
      samples[frame] = ((seed >>> 0) / 2147483648 - 1) * (1 - progress) ** 3 * scale
    }
    samples[onset] = 0.23
  }
  return buffer
}

function room(ctx: BaseAudioContext): Stage {
  const convolver = ctx.createConvolver()
  convolver.normalize = false
  const paths = parallel(ctx, convolver)
  let decay = 0
  return {
    ...paths,
    nodes: [...paths.nodes, convolver],
    update(values, set) {
      if (values.decay !== decay) {
        decay = values.decay
        convolver.buffer = roomImpulse(ctx, decay)
      }
      paths.setMix(values.mix, set)
    },
  }
}

function saturation(ctx: BaseAudioContext): Stage {
  const shaper = ctx.createWaveShaper()
  const output = ctx.createGain()
  shaper.connect(output)
  let drive = -1
  return {
    input: shaper,
    output,
    nodes: [shaper, output],
    update(values, set) {
      if (values.drive !== drive) {
        drive = values.drive
        const boost = amplitude(drive)
        const curve = new Float32Array(1025)
        for (let i = 0; i < curve.length; i++) {
          const input = (2 * i) / (curve.length - 1) - 1
          curve[i] = drive === 0 ? input : Math.tanh(boost * input)
        }
        shaper.curve = curve
      }
      set(output.gain, amplitude(values.output))
    },
  }
}

function parametricWorklet(node: AudioWorkletNode): Stage {
  return {
    input: node,
    output: node,
    nodes: [node],
    dispose() {
      node.port.postMessage('close')
      node.port.close()
    },
    update(values, set) {
      for (const [name, parameter] of node.parameters) set(parameter, values[name])
    },
  }
}

function noiseGate(ctx: BaseAudioContext, channels: number): Stage {
  const worklet = processor(ctx, 'melodock-gate-v1', channels)
  if (worklet) return parametricWorklet(worklet)
  // Keep the channel audible on hosts where the gate module is unavailable.
  const bypass = ctx.createGain()
  return { input: bypass, output: bypass, nodes: [bypass], update() {} }
}

function peakLimiter(ctx: BaseAudioContext, channels: number): Stage {
  const worklet = processor(ctx, 'melodock-limiter-v1', channels)
  if (worklet) return parametricWorklet(worklet)
  const input = ctx.createGain()
  const bound = ctx.createWaveShaper()
  const output = ctx.createGain()
  bound.curve = new Float32Array([-1, 0, 1])
  input.connect(bound).connect(output)
  return {
    input,
    output,
    nodes: [input, bound, output],
    update(values, set) {
      set(input.gain, amplitude(values.input - values.ceiling))
      set(output.gain, amplitude(values.ceiling))
    },
  }
}

function rhythmStage(
  ctx: BaseAudioContext,
  effect: TrackEffect<'half-speed' | 'beat-remap'>,
  channels: number,
  bpm: number,
): EffectStage {
  const steps = effect.kind === 'beat-remap' ? effect.steps : undefined
  const node = processor(ctx, 'melodock-rhythm-v1', channels, false, {
    kind: effect.kind,
    steps,
    bpm,
    channels,
  })
  if (!node) {
    const passthrough = ctx.createGain()
    return {
      id: effect.id,
      input: passthrough,
      output: passthrough,
      nodes: [passthrough],
      apply() {},
    }
  }
  const params = node.parameters
  let previous: Values | undefined
  let previousSteps: RhythmStep[] | undefined = steps
  return {
    id: effect.id,
    input: node,
    output: node,
    nodes: [node],
    dispose() {
      node.port.postMessage('dispose')
      node.port.close()
    },
    syncClock(when, origin) {
      // Split the clock origin because AudioParams carry float32 values.
      const whole = Math.floor(origin)
      params.get('originSeconds')!.setValueAtTime(whole, when)
      params.get('originFraction')!.setValueAtTime(origin - whole, when)
      params.get('active')!.setValueAtTime(1, when)
    },
    apply(next, set) {
      if (next.kind !== 'half-speed' && next.kind !== 'beat-remap') return
      // Discrete settings switch at the next block. Blending and edge fades can be smoothed.
      const values = next.params as Values
      if (next.kind === 'half-speed') {
        const { rate, window, band, crossover } = next.params
        if (rate !== previous?.rate) params.get('speed')!.value = halfSpeedRates[rate]
        if (window !== previous?.window) params.get('beats')!.value = halfSpeedWindows[window]
        if (band !== previous?.band) params.get('band')!.value = band
        if (crossover !== previous?.crossover) set(params.get('crossover')!, crossover)
      }
      if (next.params.mix !== previous?.mix) set(params.get('mix')!, next.params.mix / 100)
      if (next.params.smooth !== previous?.smooth) set(params.get('fade')!, next.params.smooth)
      if (
        next.kind === 'beat-remap' &&
        next.steps.some((step, index) => {
          const before = previousSteps?.[index]
          return (
            step.mode !== before?.mode ||
            step.lookback !== before.lookback ||
            step.gain !== before.gain
          )
        })
      ) {
        node.port.postMessage(next.steps)
        previousSteps = next.steps
      }
      previous = values
    },
  }
}

const builders: Record<
  Exclude<EffectKind, 'parametric' | 'compressor' | 'half-speed' | 'beat-remap'>,
  (ctx: BaseAudioContext, channels: number) => Stage
> = {
  eq: equalizer,
  delay: echo,
  reverb: room,
  drive: saturation,
  filter: passFilters,
  graphic: graphicEq,
  gate: noiseGate,
  limiter: peakLimiter,
  chorus,
  flanger,
  phaser,
  tremolo,
  width: stereoWidth,
  distortion: hardDistortion,
}
export function makeEffectStage(
  ctx: BaseAudioContext,
  effect: TrackEffect,
  channels: number,
  bpm = 108,
): EffectStage {
  if (effect.kind === 'half-speed' || effect.kind === 'beat-remap')
    return rhythmStage(ctx, effect, channels, bpm)
  if (effect.kind === 'parametric') return parametricStage(ctx, effect.id, channels)
  const stage =
    effect.kind === 'compressor'
      ? compressor(ctx, channels, Boolean(effect.sidechainTrackId))
      : builders[effect.kind](ctx, channels)
  let previous: Values | undefined
  return {
    ...stage,
    id: effect.id,
    apply(next, set) {
      const values = next.params as Values
      if (previous && Object.keys(values).every((key) => values[key] === previous?.[key])) return
      stage.update(values, set)
      previous = values
    },
  }
}
