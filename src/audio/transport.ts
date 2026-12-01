import { beats, endOf, seconds, type Project } from '../project/model'
import { makeSchedule, type Buffers, type Strip } from './graph'
import { makeMixAutomation } from './mix-automation'

interface TransportOptions {
  cue: number
  startsAt: number
  recording?: boolean
}
type Register = (node: AudioScheduledSourceNode) => void
type Click = (beat: number, when: number, duration: number) => void

export function makeTransport(
  context: BaseAudioContext,
  project: Project,
  buffers: Buffers,
  strips: Map<string, Strip>,
  { cue, startsAt, recording }: TransportOptions,
  register: Register,
) {
  const { bpm } = project
  const loop = !recording && project.loop?.enabled ? project.loop : undefined
  const start = loop ? seconds(loop.start, bpm) : 0
  const endBeat = loop?.end ?? (recording ? Infinity : endOf(project))
  const end = seconds(endBeat, bpm)
  const initialBeat = loop && (cue < loop.start || cue >= loop.end) ? loop.start : cue
  const initial = seconds(initialBeat, bpm)
  const firstLength = seconds(Math.max(0, endBeat - initialBeat), bpm)
  const period = seconds(endBeat - (loop?.start ?? 0), bpm)
  const finishesAt = loop ? Infinity : startsAt + firstLength
  const createCursor = makeSchedule(context, project, buffers, strips, {
    start: loop ? start : initial,
    end,
  })
  const automate = makeMixAutomation(project, strips, context.sampleRate)
  const clocks = [...strips.values()].flatMap((strip) => strip.syncClock ?? [])

  function passAt(elapsed: number) {
    if (!loop || elapsed < firstLength) return 0
    const pass = 1 + Math.floor((elapsed - firstLength) / period)
    // Compare to the same computed boundaries the scheduler uses.
    if (elapsed < passStart(pass)) return pass - 1
    return elapsed >= passStart(pass + 1) ? pass + 1 : pass
  }
  function passStart(pass: number) {
    return pass === 0 ? 0 : firstLength + (pass - 1) * period
  }

  let through = 0
  let pass = 0
  let automatedPass = -1
  let schedule = createCursor()
  return {
    finishesAt,
    position(time: number) {
      const elapsed = Math.max(0, Math.min(time - startsAt, loop ? Infinity : firstLength))
      const current = passAt(elapsed)
      return beats((current === 0 ? initial : start) + (elapsed - passStart(current)), bpm)
    },
    scheduleUntil(until: number, click?: Click) {
      const target = Math.min(until - startsAt, loop ? Infinity : firstLength)
      if (target <= through) return

      // If a timer was throttled, jump straight to the current pass. Only its
      // active events need reconstructing, regardless of the number missed.
      const now = context.currentTime
      through = Math.max(through, now - startsAt)
      const current = passAt(through)
      if (current !== pass) {
        pass = current
        schedule = createCursor()
      }
      while (through < target) {
        const passOffset = passStart(pass)
        const passEnd = loop ? passStart(pass + 1) : firstLength
        const cueTime = pass === 0 ? initial : start
        const origin = startsAt + passOffset - cueTime
        const next = Math.min(passEnd, target)
        const from = cueTime + (through - passOffset)
        const to = next === passEnd ? end : cueTime + (next - passOffset)
        if (automatedPass !== pass) {
          automate(from, loop ? end : Infinity, origin)
          for (const sync of clocks) sync(Math.max(now, origin + from), origin)
          automatedPass = pass
        }
        schedule(from, to, origin, register)
        if (click) {
          for (
            let beat = Math.ceil(beats(from, bpm) - 1e-9);
            seconds(beat, bpm) < to - 1e-9;
            beat++
          ) {
            const time = seconds(beat, bpm)
            const when = origin + time
            if (when >= now) click(beat, when, Math.min(0.035, end - time))
          }
        }
        through = next
        if (through === passEnd && loop) {
          pass++
          schedule = createCursor()
        }
      }
    },
  }
}
