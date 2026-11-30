import {
  automationValue,
  mixParameters,
  nextAutomationPoint,
  type AutomationPoint,
} from '../project/automation'
import { effectLatency } from '../project/effects'
import { beats, seconds, type Project } from '../project/model'
import type { Strip } from './graph'

export function makeMixAutomation(
  project: Project,
  strips: ReadonlyMap<string, Strip>,
  rate: number,
) {
  const { bpm } = project
  const lanes: { parameter: AudioParam; points: AutomationPoint[]; delay: number }[] = []
  for (const track of project.tracks) {
    if (!track.automation) continue
    const strip = strips.get(track.id)
    const delay = effectLatency(track, rate)
    for (const key of mixParameters) {
      const parameter = strip?.automation[key]
      const points = track.automation[key]
      if (parameter && points?.length) lanes.push({ parameter, points, delay })
    }
  }
  return (from: number, to: number, origin: number) => {
    const start = beats(from, bpm)
    const end = beats(to, bpm)
    for (const { parameter, points, delay } of lanes) {
      const offset = origin + delay
      let next = nextAutomationPoint(points, start)
      parameter.setValueAtTime(automationValue(points, start, next), offset + from)
      while (next < points.length && points[next].beat < end) {
        const { beat, value } = points[next++]
        parameter.linearRampToValueAtTime(value, offset + seconds(beat, bpm))
      }
      // Complete a partial ramp before the next loop pass resets the parameter.
      if (next > 0 && next < points.length) {
        parameter.linearRampToValueAtTime(automationValue(points, end, next), offset + to)
      }
    }
  }
}
