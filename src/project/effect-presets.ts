import { isEffectChain, type TrackEffect } from './effects'
import { uid } from './model'

export type SavedEffectPreset = { id: string; name: string; chain: TrackEffect[] }
const storageKey = 'melodock-effect-presets-v1'
export const effectPresetNameLimit = 64

export function cloneEffectChain(chain: readonly TrackEffect[]): TrackEffect[] {
  const copy = structuredClone([...chain])
  for (const effect of copy) {
    effect.id = uid()
    if (effect.kind === 'compressor') delete effect.sidechainTrackId
  }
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
