export const halfSpeedWindows = [0.25, 0.5, 1, 2, 4, 8] as const
export const halfSpeedRates = [2 / 3, 1 / 2, 1 / 4] as const
export const rhythmStepCount = 16
export const rhythmModes = ['play', 'repeat', 'reverse', 'stutter', 'slow'] as const
export type RhythmStep = {
  mode: (typeof rhythmModes)[number]
  lookback: number
  gain: number
}

export function makeRhythmSteps(getStep?: (index: number) => Partial<RhythmStep>) {
  return Array.from({ length: rhythmStepCount }, (_, index): RhythmStep => ({
    mode: 'play',
    lookback: 1,
    gain: 100,
    ...getStep?.(index),
  }))
}

export function isRhythmSteps(value: unknown): value is RhythmStep[] {
  return (
    Array.isArray(value) &&
    value.length === rhythmStepCount &&
    value.every(
      (step: Partial<RhythmStep> | null) =>
        step &&
        rhythmModes.some((mode) => mode === step.mode) &&
        typeof step.lookback === 'number' &&
        Number.isInteger(step.lookback) &&
        step.lookback >= 1 &&
        step.lookback <= rhythmStepCount &&
        typeof step.gain === 'number' &&
        step.gain >= 0 &&
        step.gain <= 100,
    )
  )
}
