import { isMusicalKey, matchableKey, semitonesBetween, type MusicalKey } from './musical-key'

export interface LibraryLoop {
  name: string
  category: string
  file: string
  tonal: boolean
  bars?: number
}

export interface LoopPack {
  id: string
  name: string
  bpm: number
  key: string
  bars: number
  style: string
  description: string
  loops: LibraryLoop[]
}

export const packLayers = (pack: LoopPack) => pack.loops.filter((loop) => !loop.bars)

export function loopKeyMatch(pack: LoopPack, loop: LibraryLoop, projectKey?: MusicalKey) {
  if (!loop.tonal || !isMusicalKey(pack.key)) return { sourceKey: undefined, semitones: 0 }
  const sourceKey = projectKey ? matchableKey(pack.key, projectKey) : pack.key
  return { sourceKey, semitones: semitonesBetween(pack.key, sourceKey) }
}

export function keyCompatible(pack: LoopPack, projectKey: MusicalKey) {
  return isMusicalKey(pack.key) && matchableKey(pack.key, projectKey) === pack.key
}
