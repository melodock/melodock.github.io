import { projectLatency, sidechainSourceIds } from '../project/effects'
import {
  seconds,
  type AudioClip,
  type LoopScenePad,
  type Project,
  type Track,
} from '../project/model'
import { connectSidechains, makeStrip, setStrip, type Buffers, type Strip } from './graph'
import { clipBuffer } from './region-render'
import {
  loopEdge,
  playLoopVoice,
  type CapturedPass,
  type LoopSource,
  type LoopTake,
} from './loop-take'

const launchLookahead = 0.12
const launchLead = 0.025

export function loopBars(clip: AudioClip, bpm: number) {
  return Math.max(1, Math.round(clip.seconds / seconds(4, bpm)))
}

interface Loop extends LoopSource {
  period: number
}
interface Voice {
  node: AudioBufferSourceNode
  edge: GainNode
  ramp: number
  start: number
  end: number
  pass?: CapturedPass
}
interface Lane {
  track: Track
  loops: Map<string, Loop>
  strip?: Strip
  active?: { loop: Loop; at: number; cue: number; pass: number }
  previous?: Loop
  changesAt: number
  pending?: { loop?: Loop; at: number; elapsed?: number }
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
  let recording: CapturedPass[] | undefined
  let routed = false
  function addTracks(tracks: readonly Track[]) {
    for (const track of tracks) {
      if (lanes.has(track.id)) continue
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
          buffer: clipBuffer(source, clip),
          offset: clip.reversed ? Math.max(0, source.duration - clip.offset - length) : clip.offset,
          period,
          rate: length / period,
        })
      }
      if (loops.size) lanes.set(track.id, { track, loops, changesAt: -Infinity, voices: new Set() })
    }
  }
  addTracks(project.tracks)

  function stripFor(lane: Lane) {
    if (!lane.strip) {
      lane.strip = makeStrip(context, destination, lane.track, latency, buffers, false, project.bpm)
      setStrip(lane.strip, lane.track, project, context.currentTime, false)
      const gridStart = origin ?? context.currentTime
      lane.strip.syncClock?.(Math.max(context.currentTime, gridStart), gridStart)
    }
    return lane.strip
  }

  function routeSidechains() {
    const strips = new Map<string, Strip>()
    for (const lane of lanes.values()) {
      for (const id of sidechainSourceIds(lane.track)) {
        const source = lanes.get(id)
        if (!source) continue
        strips.set(id, stripFor(source))
        strips.set(lane.track.id, stripFor(lane))
      }
    }
    connectSidechains(context, project.tracks, strips)
    routed = true
  }

  function play(lane: Lane, loop: Loop, start: number, end: number, elapsed: number) {
    if (!routed) routeSidechains()
    const { node, fade, clipGain, ramp } = playLoopVoice(
      context,
      stripFor(lane).input,
      loop,
      start,
      end,
      elapsed,
    )
    const voice: Voice = { node, edge: fade, ramp, start, end }
    if (recording) {
      voice.pass = { source: loop, trackId: lane.track.id, start, end, elapsed }
      recording.push(voice.pass)
    }
    lane.voices.add(voice)
    if (!('startRendering' in context)) {
      node.onended = () => {
        node.disconnect()
        clipGain.disconnect()
        fade.disconnect()
        lane.voices.delete(voice)
      }
    }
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
      const start = Math.max(from, now, run.cue)
      const end = Math.min(from + loop.period, cutoff)
      if (end > start) play(lane, loop, start, end, start - from)
    }
  }

  function cut(lane: Lane, at: number, now: number) {
    for (const voice of lane.voices) {
      if (voice.end <= at) continue
      if (voice.start < at && at > now) {
        const fadeStart = Math.max(now, voice.start, at - loopEdge)
        const parameter = voice.edge.gain
        const level = Math.min(
          1,
          (fadeStart - voice.start) / voice.ramp,
          (voice.end - fadeStart) / voice.ramp,
        )
        // Anchor the fade at the cutoff. A release after the attack alone would
        // begin fading across the whole outgoing clip.
        parameter.cancelScheduledValues(fadeStart)
        const attacking = fadeStart > voice.start && fadeStart <= voice.start + voice.ramp
        const releasing = fadeStart > voice.end - voice.ramp
        if (attacking || releasing) parameter.linearRampToValueAtTime(level, fadeStart)
        else parameter.setValueAtTime(level, fadeStart)
        parameter.linearRampToValueAtTime(0, at)
      }
      voice.end = at
      if (voice.pass) voice.pass.end = at
      voice.node.stop(at)
    }
  }

  function nextBar(now: number, after: number) {
    origin ??= now + 0.045
    const earliest = Math.max(now + launchLead, after + 1e-7)
    return origin + Math.max(0, Math.ceil((earliest - origin) / bar)) * bar
  }

  function queue(lane: Lane, loop?: Loop) {
    lane.pending = { loop, at: nextBar(clock(), lane.changesAt) }
  }

  function targetsFor(pads: readonly LoopScenePad[]) {
    const targets = new Map<Lane, Loop>()
    for (const { trackId, clipId } of pads) {
      const lane = lanes.get(trackId)
      const loop = lane?.loops.get(clipId)
      if (lane && loop) targets.set(lane, loop)
    }
    return targets
  }

  function phase(at: number, bars: number) {
    return (Math.round((at - (origin ?? at)) / bar) % bars) * bar
  }

  return {
    addTracks,
    previewCue(bars: number) {
      if (!Array.from(lanes.values()).some(({ active, pending }) => active || pending?.loop))
        return undefined
      const at = nextBar(clock(), -Infinity)
      return { when: at + latency, elapsed: phase(at, bars) }
    },
    layerPads(pads: readonly LoopScenePad[]) {
      const targets = targetsFor(pads)
      if (!targets.size) return
      const after = Math.max(...Array.from(targets.keys(), ({ changesAt }) => changesAt))
      const at = nextBar(clock(), after)
      for (const [lane, loop] of targets) {
        lane.pending = { loop, at, elapsed: phase(at, Math.round(loop.period / bar)) }
      }
    },
    beginTake() {
      recording = []
    },
    finishTake(): LoopTake | undefined {
      const cutoff = clock() - latency
      const passes = recording
        ?.map((pass) => ({ ...pass, end: Math.min(pass.end, cutoff) }))
        .filter((pass) => pass.end - pass.start >= 1 / context.sampleRate)
      recording = undefined
      if (origin === undefined || !passes?.length) return
      return { origin, passes, sampleRate: context.sampleRate }
    },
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
    launchScene(pads: readonly LoopScenePad[]) {
      const targets = targetsFor(pads)
      if (!targets.size) return
      // Share one boundary, even if an affected lane already committed an upcoming cue.
      let after = -Infinity
      for (const lane of lanes.values()) {
        if (lane.active || lane.previous || targets.has(lane))
          after = Math.max(after, lane.changesAt)
      }
      const at = nextBar(clock(), after)
      for (const lane of lanes.values()) {
        const loop = targets.get(lane)
        lane.pending = loop || lane.active ? { loop, at } : undefined
      }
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
          lane.active = cue.loop
            ? { loop: cue.loop, at: cue.at - (cue.elapsed ?? 0), cue: cue.at, pass: 0 }
            : undefined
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
      recording = undefined
      routed = false
    },
  }
}
