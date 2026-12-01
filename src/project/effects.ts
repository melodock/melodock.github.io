import { uid, type Project, type Track } from './model'
import { eqGainLimit, eqTail, isEqBands, makeEqBand, type EqBand } from './parametric-eq'

import {
  halfSpeedRates,
  halfSpeedWindows,
  isRhythmSteps,
  makeRhythmSteps,
  type RhythmStep,
} from './rhythm-effects'

interface Parameter {
  label: string
  unit: string
  initial: number
  min: number
  max: number
  step: number
}
function parameter(
  label: string,
  unit: string,
  initial: number,
  min: number,
  max: number,
  step: number,
): Parameter {
  return { label, unit, initial, min, max, step }
}

export const effectCatalog = {
  'half-speed': {
    name: 'Half Speed',
    keywords: 'Halftime half-time tape slowdown',
    group: 'Rhythm & Time',
    description: 'Slow down tempo-synced slices for pitched-down melodies, pads and drums.',
    parameters: {
      window: parameter('Loop length', '', 4, 0, halfSpeedWindows.length - 1, 1),
      rate: parameter('Playback speed', '', 1, 0, halfSpeedRates.length - 1, 1),
      band: parameter('Frequency focus', '', 0, 0, 2, 1),
      crossover: parameter('Crossover', 'Hz', 480, 60, 8000, 1),
      mix: parameter('Wet mix', '%', 100, 0, 100, 1),
      smooth: parameter('Edge fade', 'ms', 7, 0, 40, 1),
    },
  },
  'beat-remap': {
    name: 'Beat Remap',
    keywords: 'Gross Beat beat repeat glitch gate',
    group: 'Rhythm & Time',
    description:
      'Repeat, reverse, slow, stutter or gate sixteenth-note slices on a four-beat grid.',
    parameters: {
      mix: parameter('Wet mix', '%', 100, 0, 100, 1),
      smooth: parameter('Edge fade', 'ms', 3, 0, 40, 1),
    },
  },
  parametric: {
    name: 'Parametric EQ',
    group: 'EQ & Filter',
    description:
      'Sculpt eight bands with a frequency response graph and live pre- and post-EQ spectra.',
    parameters: { output: parameter('Output (dB)', '', 0, -eqGainLimit, eqGainLimit, 0.1) },
  },
  eq: {
    name: 'Three-band EQ',
    group: 'EQ & Filter',
    description: 'Shape lows and highs with shelves and target the mids with a sweepable bell.',
    parameters: {
      low: parameter('Low shelf', 'dB', 0, -18, 18, 0.5),
      middle: parameter('Mid gain', 'dB', 0, -18, 18, 0.5),
      frequency: parameter('Mid frequency', 'Hz', 1000, 100, 12000, 10),
      width: parameter('Mid Q', '', 1, 0.2, 8, 0.1),
      high: parameter('High shelf', 'dB', 0, -18, 18, 0.5),
    },
  },
  compressor: {
    name: 'Compressor',
    group: 'Dynamics',
    description: 'Smooth peaks or use another track as a sidechain trigger for ducking.',
    parameters: {
      threshold: parameter('Threshold', 'dB', -18, -60, 0, 1),
      ratio: parameter('Ratio', ':1', 3, 1, 20, 0.5),
      attack: parameter('Attack', 'ms', 12, 1, 250, 1),
      release: parameter('Release', 'ms', 160, 10, 900, 5),
      makeup: parameter('Makeup gain', 'dB', 0, 0, 18, 0.5),
    },
  },
  delay: {
    name: 'Echo',
    group: 'Space',
    description: 'Add timed repeats with adjustable feedback and wet mix.',
    parameters: {
      time: parameter('Delay', 'ms', 250, 40, 1500, 1),
      feedback: parameter('Feedback', '%', 30, 0, 75, 1),
      mix: parameter('Wet mix', '%', 28, 0, 100, 1),
    },
  },
  reverb: {
    name: 'Room reverb',
    group: 'Space',
    description: 'Put the sound in a stereo room with a variable decay.',
    parameters: {
      decay: parameter('Decay', 's', 0.8, 0.15, 3, 0.05),
      mix: parameter('Wet mix', '%', 22, 0, 100, 1),
    },
  },
  drive: {
    name: 'Saturation',
    group: 'Drive',
    description: 'Soft-clip the signal for rounded harmonics and a denser tone.',
    parameters: {
      drive: parameter('Drive', 'dB', 8, 0, 30, 0.5),
      output: parameter('Output', 'dB', -3, -24, 6, 0.5),
    },
  },
  filter: {
    name: 'Pass filters',
    group: 'EQ & Filter',
    description: 'Cut rumble with a high-pass filter and tame brightness with a low-pass filter.',
    parameters: {
      highpass: parameter('High-pass', 'Hz', 80, 20, 4000, 1),
      lowpass: parameter('Low-pass', 'Hz', 12000, 200, 22000, 10),
    },
  },
  graphic: {
    name: 'Five-band EQ',
    group: 'EQ & Filter',
    description: 'Shape five fixed bands from the bass range through the air band.',
    parameters: {
      bass: parameter('80 Hz', 'dB', 0, -15, 15, 0.5),
      low: parameter('320 Hz', 'dB', 0, -15, 15, 0.5),
      middle: parameter('1 kHz', 'dB', 0, -15, 15, 0.5),
      high: parameter('3.2 kHz', 'dB', 0, -15, 15, 0.5),
      air: parameter('10 kHz', 'dB', 0, -15, 15, 0.5),
    },
  },
  gate: {
    name: 'Noise gate',
    group: 'Dynamics',
    description: 'Reduce the level between phrases when the input falls below the threshold.',
    parameters: {
      threshold: parameter('Threshold', 'dB', -42, -90, 0, 1),
      attack: parameter('Attack', 'ms', 3, 0.1, 100, 0.1),
      hold: parameter('Hold', 'ms', 40, 0, 500, 1),
      release: parameter('Release', 'ms', 100, 5, 800, 1),
      range: parameter('Reduction', 'dB', 60, 0, 90, 1),
    },
  },
  limiter: {
    name: 'Peak limiter',
    group: 'Dynamics',
    description: 'Cap sample peaks with stereo-linked gain and an adjustable release.',
    parameters: {
      input: parameter('Input gain', 'dB', 0, 0, 24, 0.5),
      ceiling: parameter('Ceiling', 'dBFS', -1, -18, 0, 0.1),
      release: parameter('Release', 'ms', 75, 5, 500, 1),
    },
  },
  chorus: {
    name: 'Chorus',
    group: 'Modulation',
    description: 'Thicken a part with a moving delayed copy and opposite stereo modulation.',
    parameters: {
      rate: parameter('Rate', 'Hz', 0.55, 0.05, 5, 0.01),
      depth: parameter('Depth', 'ms', 3.5, 0, 9, 0.1),
      mix: parameter('Wet mix', '%', 34, 0, 100, 1),
    },
  },
  flanger: {
    name: 'Flanger',
    group: 'Modulation',
    description: 'Sweep a short comb filter for a moving metallic tone.',
    parameters: {
      rate: parameter('Rate', 'Hz', 0.32, 0.05, 8, 0.01),
      depth: parameter('Depth', 'ms', 2, 0, 2.9, 0.1),
      mix: parameter('Wet mix', '%', 50, 0, 100, 1),
    },
  },
  phaser: {
    name: 'Phaser',
    group: 'Modulation',
    description: 'Move four all-pass stages to sweep notches through the signal.',
    parameters: {
      rate: parameter('Rate', 'Hz', 0.45, 0.05, 8, 0.01),
      center: parameter('Center', 'Hz', 850, 160, 2800, 10),
      depth: parameter('Spread', 'oct', 1.2, 0, 2, 0.1),
      mix: parameter('Wet mix', '%', 50, 0, 100, 1),
    },
  },
  tremolo: {
    name: 'Tremolo',
    group: 'Modulation',
    description: 'Pulse the volume at a steady rate from subtle movement to deep chop.',
    parameters: {
      rate: parameter('Rate', 'Hz', 4.5, 0.1, 18, 0.1),
      depth: parameter('Depth', '%', 55, 0, 100, 1),
    },
  },
  width: {
    name: 'Stereo width',
    group: 'Stereo',
    description: 'Blend a stereo track toward mono or widen it by changing the side level.',
    parameters: { width: parameter('Width', '%', 120, 0, 200, 1) },
  },
  distortion: {
    name: 'Hard distortion',
    group: 'Drive',
    description: 'Hard-clip the wet signal and shape its brightness with a post-drive tone filter.',
    parameters: {
      drive: parameter('Drive', 'dB', 15, 0, 36, 0.5),
      tone: parameter('Tone', 'Hz', 4300, 350, 12000, 10),
      output: parameter('Wet output', 'dB', -7, -24, 6, 0.5),
      mix: parameter('Wet mix', '%', 75, 0, 100, 1),
    },
  },
} satisfies Record<
  string,
  {
    name: string
    group: string
    description: string
    keywords?: string
    parameters: Record<string, Parameter>
  }
>

export type EffectKind = keyof typeof effectCatalog
export type EffectParameters<Kind extends EffectKind> = Record<
  keyof (typeof effectCatalog)[Kind]['parameters'],
  number
>
type EffectsByKind = {
  [Kind in EffectKind]: {
    id: string
    kind: Kind
    enabled: boolean
    params: EffectParameters<Kind>
  } & (Kind extends 'parametric'
    ? { bands: EqBand[] }
    : Kind extends 'compressor'
      ? { sidechainTrackId?: string }
      : Kind extends 'beat-remap'
        ? { steps: RhythmStep[] }
        : unknown)
}
export type TrackEffect<Kind extends EffectKind = EffectKind> = EffectsByKind[Kind]
export type ParametricEq = TrackEffect<'parametric'>
export const effectKinds = Object.keys(effectCatalog) as EffectKind[]
export const effectGroups = [...new Set(effectKinds.map((kind) => effectCatalog[kind].group))]

export function makeEffect<Kind extends EffectKind>(kind: Kind): TrackEffect<Kind> {
  const params = Object.fromEntries(
    Object.entries(effectCatalog[kind].parameters).map(([id, field]) => [id, field.initial]),
  )
  const bands =
    kind === 'parametric'
      ? {
          bands: [
            makeEqBand(120, 0, 'lowshelf'),
            makeEqBand(1000),
            makeEqBand(8500, 0, 'highshelf'),
          ],
        }
      : {}
  return {
    id: uid(),
    kind,
    enabled: true,
    params,
    ...bands,
    ...(kind === 'beat-remap' ? { steps: makeRhythmSteps() } : {}),
  } as TrackEffect<Kind>
}

export function activeEffects(track: Track) {
  return track.effectsBypassed ? [] : (track.effects?.filter((effect) => effect.enabled) ?? [])
}

export function isSidechainSource(trackId: string, sourceId: string, tracks: ReadonlySet<string>) {
  return sourceId !== trackId && tracks.has(sourceId)
}

export function sidechainSourceIds(track: Track) {
  return activeEffects(track).flatMap((effect) =>
    effect.kind === 'compressor' && effect.sidechainTrackId && effect.sidechainTrackId !== track.id
      ? [effect.sidechainTrackId]
      : [],
  )
}

export function pruneSidechains(project: Project) {
  const trackIds = new Set(project.tracks.map(({ id }) => id))
  for (const track of project.tracks) {
    for (const effect of track.effects ?? []) {
      if (
        effect.kind === 'compressor' &&
        effect.sidechainTrackId !== undefined &&
        !isSidechainSource(track.id, effect.sidechainTrackId, trackIds)
      ) {
        delete effect.sidechainTrackId
      }
    }
  }
}

export const workletEffects = new Set<EffectKind>([
  'compressor',
  'delay',
  'gate',
  'limiter',
  'half-speed',
  'beat-remap',
])
export const chorusDelay = 0.015
export const flangerDelay = 0.0032

export const compressorLookahead = 0.006
export function compressorLatency(sampleRate: number) {
  return Math.floor(compressorLookahead * sampleRate) / sampleRate
}

export function effectLatency(track: Track, sampleRate: number) {
  return (
    activeEffects(track).filter((effect) => effect.kind === 'compressor').length *
    compressorLatency(sampleRate)
  )
}
export function projectLatency(project: Project, sampleRate: number) {
  return project.tracks.reduce((max, track) => Math.max(max, effectLatency(track, sampleRate)), 0)
}

export function trackTail(track: Track, bpm: number) {
  return activeEffects(track).reduce((tail, effect) => {
    if (effect.kind === 'reverb' && effect.params.mix > 0) return tail + effect.params.decay
    if (effect.kind === 'delay' && effect.params.mix > 0) {
      const { feedback, time } = effect.params
      const repeats = feedback ? 1 + Math.ceil(Math.log(0.001) / Math.log(feedback / 100)) : 1
      return tail + (time / 1000) * repeats
    }
    if (effect.kind === 'chorus' && effect.params.mix > 0)
      return tail + chorusDelay + effect.params.depth / 1000
    if (effect.kind === 'flanger' && effect.params.mix > 0)
      return tail + flangerDelay + effect.params.depth / 1000
    if (effect.kind === 'phaser' && effect.params.mix > 0) return tail + 0.09
    if (effect.kind === 'parametric') return tail + eqTail(effect.bands)
    if (effect.kind === 'half-speed' && effect.params.mix > 0) {
      const { rate, window } = effect.params
      return tail + halfSpeedWindows[window] * (1 - halfSpeedRates[rate]) * (60 / bpm)
    }
    if (effect.kind === 'beat-remap' && effect.params.mix > 0) {
      const lookback = Math.max(
        0,
        ...effect.steps.map((step) => (step.mode === 'play' ? 0 : step.lookback + 1)),
      )
      return tail + (lookback * (60 / bpm)) / 4
    }
    return tail
  }, 0)
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isEffectChain(value: unknown): value is TrackEffect[] {
  if (!Array.isArray(value)) return false
  const ids = new Set<string>()
  return value.every((effect: unknown) => {
    if (
      !record(effect) ||
      typeof effect.id !== 'string' ||
      !effect.id ||
      ids.has(effect.id) ||
      typeof effect.enabled !== 'boolean' ||
      typeof effect.kind !== 'string' ||
      !Object.hasOwn(effectCatalog, effect.kind) ||
      !record(effect.params)
    )
      return false
    if (effect.kind === 'parametric' && !isEqBands(effect.bands)) return false
    if (effect.kind === 'beat-remap' && !isRhythmSteps(effect.steps)) return false
    if (
      effect.kind === 'half-speed' &&
      ![effect.params.window, effect.params.rate, effect.params.band].every(Number.isInteger)
    )
      return false
    if (
      effect.sidechainTrackId !== undefined &&
      (effect.kind !== 'compressor' ||
        typeof effect.sidechainTrackId !== 'string' ||
        !effect.sidechainTrackId)
    ) {
      return false
    }
    ids.add(effect.id)
    const params = effect.params
    return Object.entries(effectCatalog[effect.kind as EffectKind].parameters).every(
      ([name, field]) => {
        const value = params[name]
        return typeof value === 'number' && value >= field.min && value <= field.max
      },
    )
  })
}
