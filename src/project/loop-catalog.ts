import catalog from './loop-catalog.json'
import type { LoopPack } from './loop-library'

export const loopPacks: readonly LoopPack[] = catalog
export const loopCategories = [
  ...new Set(loopPacks.flatMap((pack) => pack.loops.map((loop) => loop.category))),
]
