export const mixParameters = ['gain', 'pan'] as const
export type MixParameter = (typeof mixParameters)[number]
export interface AutomationPoint {
  beat: number
  value: number
}
export type TrackAutomation = Partial<Record<MixParameter, AutomationPoint[]>>

export const automationRanges = {
  gain: { min: 0, max: 1.5 },
  pan: { min: -1, max: 1 },
}

// Find the first point strictly after the requested beat.
export function nextAutomationPoint(points: readonly AutomationPoint[], beat: number) {
  let low = 0
  let high = points.length
  while (low < high) {
    const index = Math.floor((low + high) / 2)
    if (points[index].beat <= beat) low = index + 1
    else high = index
  }
  return low
}

export function automationValue(points: readonly AutomationPoint[], beat: number, next: number) {
  if (next === 0) return points[0].value
  if (next === points.length) return points[next - 1].value
  const a = points[next - 1]
  const b = points[next]
  return a.value + ((beat - a.beat) / (b.beat - a.beat)) * (b.value - a.value)
}
