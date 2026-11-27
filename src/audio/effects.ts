import type { EffectKind, TrackEffect } from '../project/effects'
import processorUrl from './effects.worklet.js?url&no-inline'

const ready = new WeakSet<BaseAudioContext>()
const loading = new WeakMap<BaseAudioContext, Promise<void>>()

export function prepareEffectProcessors(context: BaseAudioContext) {
  if (!context.audioWorklet || typeof AudioWorkletNode === 'undefined') return Promise.resolve()
  let task = loading.get(context)
  if (!task) {
    task = context.audioWorklet.addModule(processorUrl).then(
      () => {
        ready.add(context)
      },
      () => {
        // A restricted browser can still use the native processors.
        loading.delete(context)
      },
    )
    loading.set(context, task)
  }
  return task
}

function processor(ctx: BaseAudioContext, name: string, channels: number) {
  return ready.has(ctx)
    ? new AudioWorkletNode(ctx, name, {
        channelCount: channels,
        channelCountMode: 'explicit',
        outputChannelCount: [channels],
      })
    : undefined
}

export type SetParam = (parameter: AudioParam, value: number) => void
const amplitude = (db: number) => 10 ** (db / 20)
type Values = Record<string, number>
interface Stage {
  input: AudioNode
  output: AudioNode
  nodes: AudioNode[]
  update: (values: Values, set: SetParam) => void
  dispose?: () => void
}
export interface EffectStage extends Stage {
  id: string
  apply: (effect: TrackEffect, set: SetParam) => void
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

function compressor(ctx: BaseAudioContext, channels: number): Stage {
  const worklet = processor(ctx, 'melodock-compressor-v1', channels)
  const native = worklet ? undefined : ctx.createDynamicsCompressor()
  if (native) native.knee.value = 6
  const dynamics = worklet ?? native!
  const makeup = ctx.createGain()
  dynamics.connect(makeup)
  return {
    input: dynamics,
    output: makeup,
    nodes: [dynamics, makeup],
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

function parallel(ctx: BaseAudioContext, processor: AudioNode) {
  const input = ctx.createGain()
  const output = ctx.createGain()
  const dry = ctx.createGain()
  const wet = ctx.createGain()
  input.connect(dry).connect(output)
  input.connect(processor).connect(wet).connect(output)
  return {
    input,
    output,
    nodes: [input, dry, processor, wet, output],
    setMix(mix: number, set: SetParam) {
      set(dry.gain, 1 - mix / 100)
      set(wet.gain, mix / 100)
    },
  }
}

function echo(ctx: BaseAudioContext, channels: number): Stage {
  const worklet = processor(ctx, 'melodock-echo-v1', channels)
  if (worklet) {
    const paths = parallel(ctx, worklet)
    return {
      ...paths,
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
    nodes: [...paths.nodes, feedback],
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

const builders: Record<EffectKind, (ctx: BaseAudioContext, channels: number) => Stage> = {
  eq: equalizer,
  compressor,
  delay: echo,
  reverb: room,
  drive: saturation,
}
export function makeEffectStage(
  ctx: BaseAudioContext,
  effect: TrackEffect,
  channels: number,
): EffectStage {
  const stage = builders[effect.kind](ctx, channels)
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
