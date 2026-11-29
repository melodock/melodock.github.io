const tonics = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'] as const
export type MusicalKey = `${(typeof tonics)[number]} ${'major' | 'minor'}`
export const musicalKeys: readonly MusicalKey[] = tonics.flatMap(
  (tonic) => [`${tonic} major`, `${tonic} minor`] as const,
)
export const clipPitchLimit = 12

export function isMusicalKey(value: unknown): value is MusicalKey {
  return musicalKeys.some((key) => key === value)
}

export function transposeKey(key: MusicalKey, semitones: number): MusicalKey {
  const index = musicalKeys.indexOf(key)
  return musicalKeys[(((index + semitones * 2) % 24) + 24) % 24]
}

export function semitonesBetween(source: MusicalKey, target: MusicalKey) {
  const step = (musicalKeys.indexOf(target) - musicalKeys.indexOf(source)) / 2
  return ((step + 18) % 12) - 6
}

export function matchableKey(source: MusicalKey, target: MusicalKey): MusicalKey {
  const minor = source.endsWith('minor')
  if (minor === target.endsWith('minor')) return target
  const index = musicalKeys.indexOf(target)
  return musicalKeys[(index + (minor ? -5 : 5) + 24) % 24]
}
