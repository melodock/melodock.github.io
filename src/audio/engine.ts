import { prepareRegionSources } from './region-render'
import { audible, endOf, lengthOf, seconds, type Project, type Track } from '../project/model'
import {
  connectSidechains,
  makeStrip,
  makeSchedule,
  setStrip,
  type Buffers,
  type Strip,
} from './graph'
import { instrumentVoice, playInstrument, triangleVoice } from './instrument'
import { instrumentReady, prepareInstrument, prepareProjectInstruments } from './sample-instruments'
import { makeTransport } from './transport'
import { makeMixAutomation } from './mix-automation'
import { prepareEffectProcessors } from './effects'
import {
  activeEffects,
  effectLatency,
  projectLatency,
  sidechainSourceIds,
  trackTail,
  workletEffects,
} from '../project/effects'
import { getInstrument, samplerInstrument, type InstrumentId } from '../project/instruments'
import { resolveSamplePad, samplePadVoice } from './sampler'

export class Engine {
  context?: AudioContext
  readonly buffers: Buffers = new Map()
  strips = new Map<string, Strip>()
  master?: GainNode
  private sources = new Set<AudioScheduledSourceNode>()
  private timer?: ReturnType<typeof setInterval>
  private transport?: ReturnType<typeof makeTransport>
  private cursor = 0
  private latency = 0
  private tail = 0
  private clickDelay?: DelayNode
  private project?: Project
  private masterLevel = 0.85
  metro = false
  playing = false
  onEnd?: () => void
  init() {
    if (!this.context) {
      if (!window.AudioContext) throw new Error('This browser does not support Web Audio.')
      this.context = new AudioContext({ latencyHint: 'interactive' })
      this.master = this.context.createGain()
      this.master.gain.value = this.masterLevel
      this.master.connect(this.context.destination)
    }
    return this.context
  }
  async resume() {
    const context = this.init()
    await Promise.all([context.resume(), prepareEffectProcessors(context)])
    return context
  }
  async preparePlayback(recordTrack?: string) {
    const context = this.init()
    await Promise.all([
      this.resume(),
      prepareProjectInstruments(context, this.project, recordTrack),
    ])
  }
  async prepareInstrument(id: InstrumentId) {
    return prepareInstrument(this.init(), id)
  }
  position(eventTime?: number) {
    const delay =
      eventTime !== undefined && Number.isFinite(eventTime)
        ? Math.max(0, (performance.now() - eventTime) / 1000)
        : 0
    return this.context && this.transport
      ? this.transport.position(this.context.currentTime - this.latency - delay)
      : this.cursor
  }
  stop(beat = this.position()) {
    this.cursor = beat
    clearInterval(this.timer)
    this.playing = false
    this.transport = undefined
    for (const source of this.sources) {
      try {
        source.stop()
      } catch {
        /* Already ended. */
      }
    }
    this.sources.clear()
    for (const strip of this.strips.values()) strip.disconnect()
    this.strips.clear()
    this.clickDelay?.disconnect()
    this.clickDelay = undefined
  }
  mix(p: Project) {
    this.masterLevel = p.master
    this.project = p
    this.tail = mixDuration(p) - seconds(endOf(p), p.bpm)
    if (!this.context || !this.master) return
    this.master.gain.setTargetAtTime(p.master, this.context.currentTime, 0.006)
    for (const t of p.tracks) {
      const strip = this.strips.get(t.id)
      if (strip) setStrip(strip, t, p, this.context.currentTime, true)
    }
  }
  private register = (node: AudioScheduledSourceNode) => {
    this.sources.add(node)
    node.addEventListener('ended', () => this.sources.delete(node), { once: true })
  }
  play(p: Project, at: number, recording = false) {
    this.stop(at)
    const ctx = this.init()
    this.latency = projectLatency(p, ctx.sampleRate)
    if (this.latency > 0) {
      this.clickDelay = ctx.createDelay(Math.max(this.latency, 1))
      this.clickDelay.delayTime.value = this.latency
      this.clickDelay.connect(this.master!)
    }
    for (const track of p.tracks) {
      const strip = makeStrip(ctx, this.master!, track, this.latency, this.buffers, true, p.bpm)
      setStrip(strip, track, p, ctx.currentTime, false)
      this.strips.set(track.id, strip)
    }
    connectSidechains(ctx, p.tracks, this.strips)
    this.mix(p)
    const transport = makeTransport(
      ctx,
      p,
      this.buffers,
      this.strips,
      {
        cue: at,
        startsAt: ctx.currentTime + 0.025,
        recording,
      },
      this.register,
    )
    this.transport = transport
    this.playing = true
    const click = (beat: number, time: number, duration: number) =>
      this.register(
        triangleVoice(
          ctx,
          this.clickDelay ?? this.master!,
          beat % 4 === 0 ? 96 : 89,
          0.7,
          time,
          duration,
        ),
      )
    const tick = () => {
      if (ctx.currentTime >= transport.finishesAt + this.latency + this.tail) {
        this.stop(0)
        this.onEnd?.()
        return
      }
      transport.scheduleUntil(ctx.currentTime + 0.16, this.metro ? click : undefined)
    }
    this.timer = setInterval(tick, 40)
    tick()
  }
  private auditionStrip(ctx: AudioContext, track?: Track, project?: Project) {
    const strip = makeStrip(ctx, this.master!, track, 0, this.buffers, false, project?.bpm)
    if (track && project) {
      const now = ctx.currentTime
      setStrip(strip, track, project, now, false)
      strip.syncClock?.(now, now - seconds(this.position(), project.bpm))
    }
    return strip
  }
  async audition(pitch: number, trackId?: string, duration = 0.35, velocity = 0.75) {
    if (velocity <= 0) return
    const current = this.project
    const sampler = current?.tracks.find(
      (t) => t.id === trackId && t.instrument === samplerInstrument,
    )
    if (sampler && current) {
      if (audible(sampler, current)) await this.holdNote(sampler.id, pitch, velocity)
      return
    }
    const ctx = await this.resume()
    const project = this.project
    const track = project?.tracks.find((t) => t.id === trackId)
    if (track && project && !audible(track, project)) return
    await prepareInstrument(ctx, track?.instrument)
    if (this.project !== project) return
    const playingStrip = track ? this.strips.get(track.id) : undefined
    const strip = playingStrip ?? this.auditionStrip(ctx, track, project)
    const notes = playInstrument(
      ctx,
      strip.input,
      track?.instrument,
      pitch,
      velocity,
      ctx.currentTime,
      duration,
    )
    if (playingStrip) {
      notes.forEach(this.register)
      return
    }
    const source = notes.at(-1)
    if (!source) {
      strip.disconnect()
      return
    }
    source.addEventListener(
      'ended',
      () => {
        const remaining =
          track && project
            ? trackTail(track, project.bpm) + effectLatency(track, ctx.sampleRate)
            : 0
        if (remaining > 0) setTimeout(strip.disconnect, remaining * 1000 + 25)
        else strip.disconnect()
      },
      { once: true },
    )
  }

  async previewInstrument(id: InstrumentId, signal: AbortSignal) {
    const ctx = this.init()
    await Promise.all([ctx.resume(), prepareInstrument(ctx, id)])
    if (signal.aborted) return

    const preview = ctx.createGain()
    preview.gain.value = 0.7
    preview.connect(this.master!)
    const { family } = getInstrument(id)
    const pitch = family === 'Bass' ? 36 : 60
    const start = ctx.currentTime + 0.015
    const sustain = family === 'Pads' ? 1.3 : 0.73
    const sources =
      family === 'Drums'
        ? [
            [36, 0, 0.85],
            [42, 0.18, 0.65],
            [38, 0.35, 0.78],
            [42, 0.53, 0.53],
            [36, 0.67, 0.78],
            [46, 0.81, 0.65],
            [49, 1.02, 0.58],
          ].flatMap(([note, delay, velocity]) =>
            playInstrument(ctx, preview, id, note, velocity, start + delay, 1),
          )
        : [
            ...playInstrument(ctx, preview, id, pitch, 0.82, start, 0.42),
            ...playInstrument(ctx, preview, id, pitch + 7, 0.73, start + 0.48, sustain),
          ]
    if (family === 'Pads' || family === 'Keys')
      sources.push(...playInstrument(ctx, preview, id, pitch + 12, 0.58, start + 0.48, sustain))

    return new Promise<void>((resolve) => {
      const finish = () => {
        preview.disconnect()
        signal.removeEventListener('abort', stop)
        resolve()
      }
      const stop = () => {
        const now = ctx.currentTime
        preview.gain.setValueAtTime(preview.gain.value, now)
        preview.gain.linearRampToValueAtTime(0, now + 0.01)
        for (const node of sources) node.stop(now + 0.01)
      }
      const last = sources.at(-1)
      if (last) {
        last.addEventListener('ended', finish, { once: true })
        signal.addEventListener('abort', stop, { once: true })
      } else finish()
    })
  }

  async holdNote(trackId: string, pitch: number, velocity: number, signal?: AbortSignal) {
    const ctx = this.init()
    const project = this.project
    const track = project?.tracks.find((candidate) => candidate.id === trackId)
    if (!track || !project || velocity <= 0) return
    const isSampler = track.instrument === samplerInstrument
    const pad = isSampler ? resolveSamplePad(track, pitch, this.buffers) : undefined
    if (isSampler && !pad) return
    if (!(
      this.strips.has(trackId) &&
      ctx.state === 'running' &&
      instrumentReady(track.instrument)
    )) {
      await Promise.all([
        ctx.resume(),
        prepareInstrument(ctx, track.instrument),
        prepareEffectProcessors(ctx),
      ])
    }
    if (signal?.aborted || this.project !== project) return

    const playingStrip = this.strips.get(trackId)
    const strip = playingStrip ?? this.auditionStrip(ctx, track, project)
    const note = pad
      ? samplePadVoice(ctx, strip.input, pad, velocity, ctx.currentTime)
      : instrumentVoice(ctx, strip.input, track.instrument, pitch, velocity, ctx.currentTime)
    const last = note?.sources.at(-1)
    if (!note || !last) {
      if (!playingStrip) strip.disconnect()
      return
    }
    if (playingStrip) note.sources.forEach(this.register)
    signal?.addEventListener('abort', note.release, { once: true })
    last.addEventListener(
      'ended',
      () => {
        signal?.removeEventListener('abort', note.release)
        if (!playingStrip) {
          const tail = trackTail(track, project.bpm) + effectLatency(track, ctx.sampleRate)
          if (tail > 0) setTimeout(strip.disconnect, tail * 1000 + 25)
          else strip.disconnect()
        }
      },
      { once: true },
    )
  }
}
function mixDuration(project: Project) {
  let duration = seconds(endOf(project), project.bpm)
  for (const track of project.tracks) {
    const tail = trackTail(track, project.bpm)
    if (!tail || !audible(track, project) || !track.gain) continue
    const content = track.clips.reduce((end, clip) => {
      if (clip.kind === 'midi' && clip.notes.length === 0) return end
      return Math.max(end, clip.start + lengthOf(clip, project.bpm))
    }, 0)
    if (content > 0) duration = Math.max(duration, seconds(content, project.bpm) + tail)
  }
  return duration
}

export async function renderMix(p: Project, buffers: Buffers, rate = 44100, minimumDuration = 0) {
  const duration = Math.max(mixDuration(p), minimumDuration)
  const frames = Math.max(1, Math.ceil(duration * rate))
  const latency = projectLatency(p, rate)
  const lead = Math.round(latency * rate)
  if (frames * 4 + 36 > 0xffffffff) throw new Error('This mix exceeds the RIFF WAV size limit.')
  const ctx = new OfflineAudioContext(2, frames + lead, rate)
  await prepareProjectInstruments(ctx, p)
  if (
    p.tracks.some((track) => activeEffects(track).some((effect) => workletEffects.has(effect.kind)))
  )
    await prepareEffectProcessors(ctx)
  await prepareRegionSources(ctx, p, buffers)
  const master = ctx.createGain()
  master.gain.value = p.master
  master.connect(ctx.destination)
  const strips = new Map<string, Strip>()
  for (const t of p.tracks) {
    const strip = makeStrip(ctx, master, t, latency, buffers, true, p.bpm)
    setStrip(strip, t, p, 0, false)
    strip.syncClock?.(0, 0)
    strips.set(t.id, strip)
  }
  connectSidechains(ctx, p.tracks, strips)
  makeMixAutomation(p, strips, rate)(0, frames / rate, 0)
  makeSchedule(ctx, p, buffers, strips)()(0, frames / rate, 0, (source) => {
    // Offline nodes die with the graph. Disconnecting ended sources during rendering
    // can change the graph on WebKit's rendering thread.
    source.onended = null
  })
  const output = await ctx.startRendering()
  if (lead === 0) return output
  const aligned = ctx.createBuffer(2, frames, rate)
  for (let channel = 0; channel < 2; channel++)
    aligned.getChannelData(channel).set(output.getChannelData(channel).subarray(lead))
  return aligned
}

export function renderStem(project: Project, trackId: string, buffers: Buffers, rate = 44100) {
  const track = project.tracks.find((candidate) => candidate.id === trackId)
  if (!track) throw new Error('Select a track to export its stem.')
  const sidechainIds = new Set(sidechainSourceIds(track))
  // Retain the raw trigger voices while keeping them out of the stem.
  const detectors = project.tracks
    .filter((candidate) => sidechainIds.has(candidate.id))
    .map((candidate) => ({ ...candidate, effects: undefined, mute: true, solo: false }))
  return renderMix(
    { ...project, tracks: [{ ...track, mute: false, solo: false }, ...detectors] },
    buffers,
    rate,
    mixDuration(project),
  )
}
