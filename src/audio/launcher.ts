import { projectLatency } from '../project/effects'
import { seconds, type AudioClip, type Project, type Track } from '../project/model'
import { makeStrip, setStrip, type Buffers, type Strip } from './graph'
import { reverseBuffer, scheduleClipGain } from './region-render'

const launchLookahead = 0.12
const launchLead = 0.025
const edge = 0.003

export function loopBars(clip: AudioClip, bpm: number) {
  return Math.max(1, Math.round(clip.seconds / seconds(4, bpm)))
}

interface Loop {
  clip: AudioClip
  buffer: AudioBuffer
  offset: number
  period: number
  rate: number
}
interface Voice {
  node: AudioBufferSourceNode
  edge: GainNode
  start: number
  end: number
}
interface Lane {
  track: Track
  loops: Map<string, Loop>
  strip?: Strip
  active?: { loop: Loop; at: number; pass: number }
  previous?: Loop
  changesAt: number
  pending?: { loop?: Loop; at: number }
  voices: Set<Voice>
}

export function createLoopLauncher(
  context: BaseAudioContext,
  destination: AudioNode,
  project: Project,
  buffers: Buffers,
  clock = () => context.currentTime,
) {
  const bar = seconds(4, project.bpm)
  const latency = projectLatency(project, context.sampleRate)
  const lanes = new Map<string, Lane>()
  let origin: number | undefined
  for (const track of project.tracks) {
    const loops = new Map<string, Loop>()
    for (const clip of track.clips) {
      if (clip.kind !== 'audio') continue
      const source = buffers.get(clip.asset)
      if (!source) throw new Error('Missing audio for ' + clip.name)
      const length = Math.min(clip.seconds, source.duration - clip.offset)
      if (length <= 0) continue
      const period = loopBars(clip, project.bpm) * bar
      loops.set(clip.id, {
        clip,
        buffer: clip.reversed ? reverseBuffer(source) : source,
        offset: clip.reversed ? Math.max(0, source.duration - clip.offset - length) : clip.offset,
        period,
        rate: length / period,
      })
    }
    if (loops.size) lanes.set(track.id, { track, loops, changesAt: -Infinity, voices: new Set() })
  }

  function play(lane: Lane, loop: Loop, start: number, end: number, elapsed: number) {
    if (!lane.strip) {
      lane.strip = makeStrip(context, destination, lane.track, latency, buffers)
      setStrip(lane.strip, lane.track, project, context.currentTime, false)
    }
    const node = context.createBufferSource()
    node.buffer = loop.buffer
    node.playbackRate.value = loop.rate
    const fade = context.createGain()
    const ramp = Math.min(edge, (end - start) / 3)
    fade.gain.setValueAtTime(0, start)
    fade.gain.linearRampToValueAtTime(1, start + ramp)
    fade.gain.setValueAtTime(1, end - ramp)
    fade.gain.linearRampToValueAtTime(0, end)
    fade.connect(lane.strip.input)
    const clipGain = context.createGain()
    scheduleClipGain(clipGain.gain, loop.clip, start, elapsed, end - start, loop.rate)
    node.connect(clipGain).connect(fade)
    const voice = { node, edge: fade, start, end }
    lane.voices.add(voice)
    node.onended = () => {
      node.disconnect()
      clipGain.disconnect()
      fade.disconnect()
      lane.voices.delete(voice)
    }
    node.start(start, loop.offset + elapsed * loop.rate, (end - start) * loop.rate)
    node.stop(end)
  }

  function scheduleLane(lane: Lane, now: number, horizon: number, cutoff = Infinity) {
    const run = lane.active
    if (!run) return
    const { loop, at } = run
    // Skip missed passes after a throttled timer and resume inside the current pass.
    run.pass = Math.max(run.pass, Math.floor((now - at) / loop.period))
    for (
      let from = at + run.pass * loop.period;
      from < horizon;
      from = at + ++run.pass * loop.period
    ) {
      const start = Math.max(from, now)
      const end = Math.min(from + loop.period, cutoff)
      if (end > start) play(lane, loop, start, end, start - from)
    }
  }

  function cut(lane: Lane, at: number, now: number) {
    for (const voice of lane.voices) {
      if (voice.end <= at) continue
      if (voice.start < at && at > now) {
        const fadeStart = Math.max(now, voice.start, at - edge)
        const parameter = voice.edge.gain
        if (typeof parameter.cancelAndHoldAtTime === 'function')
          parameter.cancelAndHoldAtTime(fadeStart)
        else {
          parameter.cancelScheduledValues(fadeStart)
          parameter.setValueAtTime(Math.min(1, (fadeStart - voice.start) / edge), fadeStart)
        }
        voice.edge.gain.linearRampToValueAtTime(0, at)
      }
      voice.end = at
      voice.node.stop(at)
    }
  }

  function queue(lane: Lane, loop?: Loop) {
    const now = clock()
    origin ??= now + 0.045
    const earliest = Math.max(now + launchLead, lane.changesAt + 1e-7)
    const at = origin + Math.max(0, Math.ceil((earliest - origin) / bar)) * bar
    lane.pending = { loop, at }
  }

  return {
    toggle(trackId: string, clipId: string) {
      const lane = lanes.get(trackId)
      const loop = lane?.loops.get(clipId)
      if (!lane || !loop) return
      if (
        lane.pending &&
        (lane.pending.loop === loop || (!lane.pending.loop && lane.active?.loop === loop))
      )
        lane.pending = undefined
      else queue(lane, lane.active?.loop === loop ? undefined : loop)
    },
    stopLane(trackId: string) {
      const lane = lanes.get(trackId)
      if (!lane) return
      if (lane.active) queue(lane)
      else lane.pending = undefined
    },
    scheduleUntil(horizon = clock() + launchLookahead) {
      const now = clock()
      for (const lane of lanes.values()) {
        const cue = lane.pending
        if (cue && cue.at < horizon) {
          scheduleLane(lane, now, cue.at, cue.at)
          cut(lane, Math.max(now, cue.at), now)
          lane.previous = lane.active?.loop
          lane.changesAt = cue.at
          lane.active = cue.loop ? { loop: cue.loop, at: cue.at, pass: 0 } : undefined
          lane.pending = undefined
        }
        scheduleLane(lane, now, horizon)
      }
    },
    view() {
      const now = clock() - latency
      return [...lanes].map(([trackId, lane]) => {
        const transitioning = now < lane.changesAt
        return {
          trackId,
          playing: (transitioning ? lane.previous : lane.active?.loop)?.clip.id,
          queued: (lane.pending ?? (transitioning ? { loop: lane.active?.loop } : undefined))?.loop
            ?.clip.id,
          stopping: lane.pending ? !lane.pending.loop : transitioning && !lane.active,
        }
      })
    },
    stop() {
      const now = clock()
      for (const lane of lanes.values()) {
        cut(lane, now, now)
        lane.voices.clear()
        lane.strip?.disconnect()
        lane.strip = lane.active = lane.previous = lane.pending = undefined
        lane.changesAt = -Infinity
      }
      origin = undefined
    },
  }
}
