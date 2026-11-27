import { audible, seconds, type Project, type Track } from '../project/model'

export type Buffers = Map<string, AudioBuffer>
export interface Strip {
  input: GainNode
  pan: StereoPannerNode
  meter: AnalyserNode
}
export function makeStrip(ctx: BaseAudioContext, destination: AudioNode): Strip {
  const input = ctx.createGain()
  const pan = ctx.createStereoPanner()
  const meter = ctx.createAnalyser()
  meter.fftSize = 256
  input.connect(pan).connect(meter).connect(destination)
  return { input, pan, meter }
}
export function setStrip(strip: Strip, track: Track, p: Project, time: number, smooth: boolean) {
  const gain = audible(track, p) ? track.gain : 0
  if (smooth) {
    strip.input.gain.setTargetAtTime(gain, time, 0.006)
    strip.pan.pan.setTargetAtTime(track.pan, time, 0.006)
  } else {
    strip.input.gain.value = gain
    strip.pan.pan.value = track.pan
  }
}
export function voice(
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
  osc.frequency.value = 440 * 2 ** ((pitch - 69) / 12)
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
interface EventBase {
  start: number
  duration: number
  target: AudioNode
}
type Scheduled = EventBase &
  (
    | { kind: 'audio'; buffer: AudioBuffer; offset: number }
    | { kind: 'note'; pitch: number; velocity: number }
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
    for (const clip of track.clips) {
      const start = seconds(clip.start, p.bpm)
      if (clip.kind === 'audio') {
        const buffer = buffers.get(clip.asset)
        if (!buffer) throw new Error('Missing audio for ' + clip.name)
        events.push({
          kind: 'audio',
          target,
          start,
          buffer,
          offset: clip.offset,
          duration: Math.min(clip.seconds, buffer.duration - clip.offset),
        })
      } else {
        for (const n of clip.notes)
          events.push({
            kind: 'note',
            target,
            pitch: n.pitch,
            velocity: n.velocity,
            start: start + seconds(n.beat, p.bpm),
            duration: seconds(Math.min(n.length, clip.length - n.beat), p.bpm),
          })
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
          source.connect(event.target)
          source.onended = () => source.disconnect()
          source.start(when, event.offset + elapsed, remaining)
          register(source)
        } else register(voice(ctx, event.target, event.pitch, event.velocity, when, remaining))
      }
    }
  }
}
