import { uid, type Project, type Track } from './model'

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
  eq: {
    name: 'Three-band EQ',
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
    parameters: {
      time: parameter('Delay', 'ms', 250, 40, 1500, 1),
      feedback: parameter('Feedback', '%', 30, 0, 75, 1),
      mix: parameter('Wet mix', '%', 28, 0, 100, 1),
    },
  },
  reverb: {
    name: 'Room reverb',
    parameters: {
      decay: parameter('Decay', 's', 0.8, 0.15, 3, 0.05),
      mix: parameter('Wet mix', '%', 22, 0, 100, 1),
    },
  },
  drive: {
    name: 'Saturation',
    parameters: {
      drive: parameter('Drive', 'dB', 8, 0, 30, 0.5),
      output: parameter('Output', 'dB', -3, -24, 6, 0.5),
    },
  },
} satisfies Record<string, { name: string; parameters: Record<string, Parameter> }>

export type EffectKind = keyof typeof effectCatalog
export type TrackEffect = {
  [Kind in EffectKind]: {
    id: string
    kind: Kind
    enabled: boolean
    params: Record<keyof (typeof effectCatalog)[Kind]['parameters'], number>
  }
}[EffectKind]
export const effectKinds = Object.keys(effectCatalog) as EffectKind[]

export function makeEffect(kind: EffectKind): TrackEffect {
  const params = Object.fromEntries(
    Object.entries(effectCatalog[kind].parameters).map(([id, field]) => [id, field.initial]),
  )
  return { id: uid(), kind, enabled: true, params } as TrackEffect
}

export function activeEffects(track: Track) {
  return track.effects?.filter((effect) => effect.enabled) ?? []
}

export const compressorLookahead = 0.006
export function effectLatency(track: Track, sampleRate: number) {
  const lookahead = Math.floor(compressorLookahead * sampleRate) / sampleRate
  return activeEffects(track).filter((effect) => effect.kind === 'compressor').length * lookahead
}
export function projectLatency(project: Project, sampleRate: number) {
  return project.tracks.reduce((max, track) => Math.max(max, effectLatency(track, sampleRate)), 0)
}

export function trackTail(track: Track) {
  return activeEffects(track).reduce((tail, effect) => {
    if (effect.kind === 'reverb' && effect.params.mix > 0) return tail + effect.params.decay
    if (effect.kind === 'delay' && effect.params.mix > 0) {
      const { feedback, time } = effect.params
      const repeats = feedback ? 1 + Math.ceil(Math.log(0.001) / Math.log(feedback / 100)) : 1
      return tail + (time / 1000) * repeats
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
