import { isEffectChain, makeEffect, type EffectKind, type TrackEffect } from './effects'
import { uid } from './model'

function settings<Kind extends EffectKind>(
  kind: Kind,
  values: Partial<Extract<TrackEffect, { kind: Kind }>['params']>,
) {
  const effect = makeEffect(kind)
  Object.assign(effect.params, values)
  return effect
}

export const factoryEffectPresets = [
  {
    name: 'Vocal clarity',
    group: 'Voice',
    description: 'Remove rumble, even out the lead and add a small room.',
    effects: () => [
      settings('filter', { highpass: 95, lowpass: 20000 }),
      settings('compressor', { threshold: -21, ratio: 2.5, makeup: 2 }),
      settings('reverb', { decay: 0.48, mix: 12 }),
    ],
  },
  {
    name: 'Quiet dialogue',
    group: 'Voice',
    description: 'Reduce room noise between phrases and contain loud peaks.',
    effects: () => [
      settings('filter', { highpass: 80 }),
      settings('gate', { threshold: -42, hold: 70, range: 38 }),
      settings('limiter', { ceiling: -2, release: 60 }),
    ],
  },
  {
    name: 'Drum punch',
    group: 'Drums',
    description: 'Bring out the shell attack and catch the strongest hits.',
    effects: () => [
      settings('graphic', { bass: 2, low: -2, high: 2.5 }),
      settings('compressor', { attack: 28, release: 90, threshold: -16 }),
      settings('limiter', { ceiling: -1 }),
    ],
  },
  {
    name: 'Dusty keys',
    group: 'Keys',
    description: 'Band-limit the keys, soften peaks and add slow movement.',
    effects: () => [
      settings('filter', { highpass: 105, lowpass: 3600 }),
      settings('drive', { drive: 6, output: -2 }),
      settings('chorus', { rate: 0.36, depth: 2.4, mix: 25 }),
    ],
  },
  {
    name: 'Wide clean guitar',
    group: 'Guitar',
    description: 'A moving stereo doubling effect followed by a short room.',
    effects: () => [
      settings('filter', { highpass: 95, lowpass: 12500 }),
      settings('chorus', { rate: 0.58, depth: 3.8, mix: 30 }),
      settings('reverb', { decay: 0.7, mix: 17 }),
    ],
  },
  {
    name: 'Garage drive',
    group: 'Guitar',
    description: 'Grit with the high end rolled off and peaks kept in check.',
    effects: () => [
      settings('filter', { highpass: 92, lowpass: 13000 }),
      settings('distortion', { drive: 19, tone: 3650, output: -9, mix: 85 }),
      settings('limiter', { ceiling: -1.5 }),
    ],
  },
  {
    name: 'Bass focus',
    group: 'Bass',
    description: 'Center the bass and tighten dynamics while retaining the low end.',
    effects: () => [
      settings('width', { width: 0 }),
      settings('graphic', { bass: 1, low: -2 }),
      settings('compressor', { ratio: 3, attack: 18, release: 135, threshold: -19 }),
    ],
  },
  {
    name: 'Moving texture',
    group: 'Creative',
    description: 'Shape a sweeping pad with phaser and rhythmic echoes.',
    effects: () => [
      settings('phaser', { rate: 0.37, center: 740, depth: 1.4, mix: 47 }),
      settings('delay', { time: 330, feedback: 29, mix: 23 }),
    ],
  },
]

export type SavedEffectPreset = { id: string; name: string; chain: TrackEffect[] }
const storageKey = 'melodock-effect-presets-v1'
export const effectPresetNameLimit = 64

export function cloneEffectChain(chain: readonly TrackEffect[]): TrackEffect[] {
  const copy = structuredClone([...chain])
  for (const effect of copy) effect.id = uid()
  return copy
}

export function readEffectPresets(): SavedEffectPreset[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
    if (!Array.isArray(stored)) return []
    return stored.filter(
      (value): value is SavedEffectPreset =>
        typeof value?.id === 'string' &&
        typeof value.name === 'string' &&
        value.name.trim().length > 0 &&
        value.name.length <= effectPresetNameLimit &&
        isEffectChain(value.chain) &&
        value.chain.length > 0,
    )
  } catch {
    return []
  }
}

export function writeEffectPresets(presets: SavedEffectPreset[]) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(presets))
  } catch {
    throw new Error('This browser could not save your effect presets.')
  }
}
