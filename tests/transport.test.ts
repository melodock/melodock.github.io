import { expect, it } from 'vitest'
import { makeTransport } from '../src/audio/transport'
import { newProject, seconds } from '../src/project/model'

it('skips elapsed repeats after a delayed timer and resumes without clock drift', () => {
  const clock = { currentTime: 10 }
  const project = newProject()
  project.bpm = 137
  project.loop = { start: 1, end: 2, enabled: true }
  const startsAt = 10.125
  const interval = seconds(1, project.bpm)
  const transport = makeTransport(
    clock as BaseAudioContext,
    project,
    new Map(),
    new Map(),
    { cue: 2.5, startsAt },
    () => {},
  )
  const clicks: { beat: number; time: number }[] = []
  const click = (beat: number, time: number) => clicks.push({ beat, time })
  transport.scheduleUntil(startsAt + 0.12, click)
  expect(clicks).toEqual([{ beat: 1, time: startsAt }])

  const afterPause = startsAt + 1234 * interval
  clock.currentTime = afterPause + 0.01
  expect(transport.position(afterPause + interval / 2)).toBeCloseTo(1.5, 8)
  transport.scheduleUntil(afterPause + interval * 1.5, click)
  expect(clicks).toHaveLength(2)
  expect(clicks[1].beat).toBe(1)
  expect(clicks[1].time).toBeCloseTo(afterPause + interval, 8)
  transport.scheduleUntil(afterPause + interval * 1.6, click)
  expect(clicks).toHaveLength(2)
})
