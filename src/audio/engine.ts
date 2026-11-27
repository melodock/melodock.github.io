import { audible, beats, endOf, seconds, type Project } from '../project/model'
import { makeStrip, makeSchedule, setStrip, voice, type Buffers, type Strip } from './graph'

export class Engine {
  context?: AudioContext
  readonly buffers: Buffers = new Map()
  strips = new Map<string, Strip>()
  master?: GainNode
  private sources = new Set<AudioScheduledSourceNode>()
  private timer?: ReturnType<typeof setInterval>
  private origin = 0
  private cursor = 0
  private bpm = 108
  private project?: Project
  private masterLevel = 0.85
  metro = false
  playing = false
  onEnd?: (beat: number) => void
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
  position() {
    return this.playing && this.context
      ? Math.max(0, beats(this.context.currentTime - this.origin, this.bpm))
      : this.cursor
  }
  stop(beat = this.position()) {
    this.cursor = beat
    clearInterval(this.timer)
    this.playing = false
    for (const source of this.sources) {
      try {
        source.stop()
      } catch {
        /* Already ended. */
      }
    }
    this.sources.clear()
  }
  mix(p: Project) {
    this.masterLevel = p.master
    this.project = p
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
    for (const strip of this.strips.values()) {
      strip.input.disconnect()
      strip.pan.disconnect()
      strip.meter.disconnect()
    }
    this.strips.clear()
    for (const track of p.tracks) {
      const strip = makeStrip(ctx, this.master!)
      setStrip(strip, track, p, ctx.currentTime, false)
      this.strips.set(track.id, strip)
    }
    this.bpm = p.bpm
    this.mix(p)
    this.playing = true
    this.origin = ctx.currentTime + 0.025 - seconds(at, p.bpm)
    let from = seconds(at, p.bpm)
    const schedule = makeSchedule(ctx, p, this.buffers, this.strips)
    const end = recording ? Infinity : seconds(endOf(p), p.bpm)
    const tick = () => {
      const now = ctx.currentTime - this.origin
      if (now >= end) {
        this.stop(endOf(p))
        this.onEnd?.(this.cursor)
        return
      }
      const to = Math.min(end, now + 0.16)
      if (to <= from) return
      schedule(from, to, this.origin, this.register)
      if (this.metro) {
        for (let b = Math.ceil(beats(from, p.bpm) - 1e-9); seconds(b, p.bpm) < to - 1e-9; b++) {
          const start = this.origin + seconds(b, p.bpm)
          if (start >= ctx.currentTime)
            this.register(voice(ctx, this.master!, b % 4 === 0 ? 96 : 89, 0.7, start, 0.035))
        }
      }
      from = to
    }
    this.timer = setInterval(tick, 40)
    tick()
  }
  async audition(pitch: number, trackId?: string, duration = 0.35, velocity = 0.75) {
    const ctx = this.init()
    await ctx.resume()
    const track = this.project?.tracks.find((t) => t.id === trackId)
    if (track && this.project && !audible(track, this.project)) return
    const strip = makeStrip(ctx, this.master!)
    if (track && this.project) setStrip(strip, track, this.project, ctx.currentTime, false)
    const source = voice(ctx, strip.input, pitch, velocity, ctx.currentTime, duration)
    source.addEventListener(
      'ended',
      () => {
        strip.input.disconnect()
        strip.pan.disconnect()
        strip.meter.disconnect()
      },
      { once: true },
    )
  }
}
export async function renderMix(p: Project, buffers: Buffers, rate = 44100) {
  const frames = Math.max(1, Math.ceil(seconds(endOf(p), p.bpm) * rate))
  if (frames * 4 + 36 > 0xffffffff) throw new Error('This mix exceeds the RIFF WAV size limit.')
  const ctx = new OfflineAudioContext(2, frames, rate)
  const master = ctx.createGain()
  master.gain.value = p.master
  master.connect(ctx.destination)
  const strips = new Map<string, Strip>()
  for (const t of p.tracks) {
    const strip = makeStrip(ctx, master)
    setStrip(strip, t, p, 0, false)
    strips.set(t.id, strip)
  }
  makeSchedule(ctx, p, buffers, strips)(0, frames / rate, 0, () => {})
  return ctx.startRendering()
}
