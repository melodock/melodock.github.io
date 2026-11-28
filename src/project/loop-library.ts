import catalog from './loop-catalog.json'

export const loopPacks = catalog
export type LoopPack = (typeof loopPacks)[number]
export type LibraryLoop = LoopPack['loops'][number]
export const loopCategories = [
  ...new Set(loopPacks.flatMap((pack) => pack.loops.map((loop) => loop.category))),
]
