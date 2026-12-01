import { playInstrument } from './instrument'
import { isDrumKit, samplerInstrument, type InstrumentId } from '../project/instruments'
import { drumPadFor } from '../project/drums'
import { midiNoteTiming } from '../project/swing'
import { clipBuffer, scheduleClipGain } from './region-render'
import { resolveSamplePad, samplePadVoice } from './sampler'
import { makeEffectStage, type EffectStage } from './effects'
import { activeEffects, compressorLatency, effectLatency } from '../project/effects'
import type { MixParameter } from '../project/automation'
import { audible, seconds, type AudioClip, type Project, type Track } from '../project/model'

export type Buffers = Map<string, AudioBuffer>
export interface Strip {
  input: GainNode
  level: GainNode
  automation: Partial<Record<MixParameter, AudioParam>>
  pan: StereoPannerNode
  meter: AnalyserNode
  effects: EffectStage[]
  syncClock?: (when: number, origin: number) => void
  disconnect: () => void
}
export function makeStrip(
  ctx: BaseAudioContext,
  destination: AudioNode,
  track?: Track,
  latency = 0,
  buffers?: Buffers,
  automate = false,
  bpm = 108,
): Strip {
  const input = ctx.createGain()
  const level = ctx.createGain()
  const pan = ctx.createStereoPanner()
  const meter = ctx.createAnalyser()
  meter.fftSize = 256
  const active = track ? activeEffects(track) : []
  const stereo = (asset: string) => (buffers?.get(asset)?.numberOfChannels ?? 1) > 1
  const stereoClips = track?.clips.some((clip) => clip.kind === 'audio' && stereo(clip.asset))
  const stereoPads =
    track?.instrument === samplerInstrument && track.samplePads?.some((pad) => stereo(pad.asset))
  let channels = stereoClips || stereoPads ? 2 : 1
  // Keep the input width after a clip ends so stereo effect tails retain both channels.
  if (active.length) {
    input.channelCount = channels
    input.channelCountMode = 'explicit'
  }
  const effects: EffectStage[] = []
  const clocks: NonNullable<Strip['syncClock']>[] = []
  let upstreamLatency = 0
  let output: AudioNode = input
  for (const effect of active) {
    const stage = makeEffectStage(ctx, effect, channels, bpm)
    if (stage.syncClock) {
      const delay = upstreamLatency
      clocks.push((when, origin) => stage.syncClock!(when + delay, origin + delay))
    }
    if (effect.kind === 'compressor') upstreamLatency += compressorLatency(ctx.sampleRate)
    effects.push(stage)
    output.connect(stage.input)
    output = stage.output
    if (effect.kind === 'reverb' || effect.kind === 'chorus' || effect.kind === 'flanger')
      channels = 2
  }
  const automationLevel = automate && track?.automation?.gain?.length ? ctx.createGain() : undefined
  const automation: Strip['automation'] = {}
  if (automationLevel) {
    output.connect(automationLevel)
    automationLevel.connect(level)
    automation.gain = automationLevel.gain
  } else output.connect(level)
  if (automate && track?.automation?.pan?.length) automation.pan = pan.pan
  level.connect(pan).connect(meter)
  const padding = track ? Math.max(0, latency - effectLatency(track, ctx.sampleRate)) : 0
  const align = padding > 0 ? ctx.createDelay(Math.max(padding, 1)) : undefined
  if (align) {
    align.delayTime.value = padding
    meter.connect(align).connect(destination)
  } else meter.connect(destination)
  return {
    input,
    level,
    automation,
    pan,
    meter,
    effects,
    syncClock: clocks.length
      ? (when, origin) => {
          for (const sync of clocks) sync(when, origin)
        }
      : undefined,
    disconnect() {
      for (const node of [input, level, pan, meter, ...effects.flatMap((effect) => effect.nodes)])
        node.disconnect()
      for (const effect of effects) effect.dispose?.()
      automationLevel?.disconnect()
      align?.disconnect()
    },
  }
}
export function setStrip(strip: Strip, track: Track, p: Project, time: number, smooth: boolean) {
  const set = (parameter: AudioParam, value: number) => {
    if (smooth) parameter.setTargetAtTime(value, time, 0.006)
    else parameter.value = value
  }
  set(strip.level.gain, audible(track, p) ? (strip.automation.gain ? 1 : track.gain) : 0)
  if (!strip.automation.pan) set(strip.pan.pan, track.pan)
  const active = activeEffects(track)
  active.forEach((effect, i) => {
    if (effect.id === strip.effects[i]?.id) strip.effects[i].apply(effect, set)
  })
}

export function connectSidechains(
  ctx: BaseAudioContext,
  tracks: readonly Track[],
  strips: ReadonlyMap<string, Strip>,
) {
  for (const track of tracks) {
    const strip = strips.get(track.id)
    if (!strip) continue
    let latency = 0
    for (const [index, effect] of activeEffects(track).entries()) {
      if (effect.kind !== 'compressor') continue
      const stage = strip.effects[index]
      const source =
        effect.sidechainTrackId && effect.sidechainTrackId !== track.id
          ? strips.get(effect.sidechainTrackId)
          : undefined
      if (source && stage.sidechain) {
        if (latency > 0) {
          // Match the program's latency from compressors earlier in this rack.
          const delay = ctx.createDelay(Math.max(1, latency))
          delay.delayTime.value = latency
          source.input.connect(delay).connect(stage.sidechain, 0, 1)
          stage.nodes.push(delay)
        } else source.input.connect(stage.sidechain, 0, 1)
      }
      latency += compressorLatency(ctx.sampleRate)
    }
  }
}

interface EventBase {
  start: number
  duration: number
  target: AudioNode
}
type Scheduled = EventBase &
  (
    | { kind: 'audio'; buffer: AudioBuffer; offset: number; clip: AudioClip }
    | { kind: 'note'; pitch: number; velocity: number; instrument?: InstrumentId }
    | { kind: 'sample'; pad: NonNullable<ReturnType<typeof resolveSamplePad>>; velocity: number }
  )

// Compile once per transport start, then give each loop pass its own cursor.
export function makeSchedule(
  ctx: BaseAudioContext,
  p: Project,
  buffers: Buffers,
  strips: Map<string, Strip>,
  bounds = { start: 0, end: Infinity },
) {
  const events: Scheduled[] = []
  for (const track of p.tracks) {
    const target = strips.get(track.id)?.input
    if (!target) continue
    const drums = isDrumKit(track.instrument)
    const sampler = track.instrument === samplerInstrument
    for (const clip of track.clips) {
      const start = seconds(clip.start, p.bpm)
      if (clip.kind === 'audio') {
        const source = buffers.get(clip.asset)
        if (!source) throw new Error('Missing audio for ' + clip.name)
        const duration = Math.min(clip.seconds, source.duration - clip.offset)
        if (duration <= 0) continue
        events.push({
          kind: 'audio',
          target,
          start,
          buffer: clipBuffer(source, clip),
          offset: clip.reversed
            ? Math.max(0, source.duration - clip.offset - duration)
            : clip.offset,
          duration,
          clip,
        })
      } else {
        for (const n of clip.notes) {
          if (n.velocity <= 0) continue
          const { beat, end } = midiNoteTiming(clip, n)
          const noteStart = start + seconds(beat, p.bpm)
          const clipRemaining = seconds(clip.length - beat, p.bpm)
          if (sampler) {
            const pad = resolveSamplePad(track, n.pitch, buffers)
            const duration = Math.min(pad?.duration ?? 0, clipRemaining)
            if (pad && duration > 0)
              events.push({
                kind: 'sample',
                target,
                start: noteStart,
                pad,
                velocity: n.velocity,
                duration,
              })
            continue
          }
          const duration = drums
            ? Math.min(drumPadFor(n.pitch)?.seconds ?? 0, clipRemaining)
            : seconds(end - beat, p.bpm)
          if (duration <= 0) continue
          events.push({
            kind: 'note',
            target,
            instrument: track.instrument,
            pitch: n.pitch,
            velocity: n.velocity,
            start: noteStart,
            duration,
          })
        }
      }
    }
  }
  const playable = events
    .filter((event) => event.start < bounds.end && event.start + event.duration > bounds.start)
    .sort((a, b) => a.start - b.start)
  return () => {
    let index = 0
    return (
      from: number,
      to: number,
      origin: number,
      register: (s: AudioScheduledSourceNode) => void,
    ) => {
      while (index < playable.length && playable[index].start < to) {
        const event = playable[index++]
        const elapsed = Math.max(0, from - event.start, ctx.currentTime - (origin + event.start))
        const remaining = Math.min(event.duration, bounds.end - event.start) - elapsed
        if (remaining <= 0) continue
        const when = origin + event.start + elapsed
        if (event.kind === 'audio') {
          const source = ctx.createBufferSource()
          source.buffer = event.buffer
          const clip = event.clip
          if (clip.gainDb || clip.fades) {
            const gain = ctx.createGain()
            source.connect(gain).connect(event.target)
            scheduleClipGain(gain.gain, clip, when, elapsed, remaining)
            source.onended = () => {
              source.disconnect()
              gain.disconnect()
            }
          } else {
            source.connect(event.target)
            source.onended = () => source.disconnect()
          }
          source.start(when, event.offset + elapsed, remaining)
          register(source)
        } else if (event.kind === 'sample') {
          samplePadVoice(
            ctx,
            event.target,
            event.pad,
            event.velocity,
            when,
            remaining,
            elapsed,
          )?.sources.forEach(register)
        } else {
          playInstrument(
            ctx,
            event.target,
            event.instrument,
            event.pitch,
            event.velocity,
            when,
            remaining,
            elapsed,
          ).forEach(register)
        }
      }
    }
  }
}
