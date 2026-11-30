import { classicDemoName, windowlightBpm, windowlightName } from './demo-info'
import { nightSignal } from './demo'
import type { Project } from './model'
import type { MusicalKey } from './musical-key'
import { windowlight } from './windowlight'

export type Demo = {
  name: string
  style: string
  bpm: number
  key: MusicalKey
  bars: number
  description: string
  create: () => Project
}

export const projectDemos: readonly Demo[] = [
  {
    name: windowlightName,
    style: 'Lo-fi',
    bpm: windowlightBpm,
    key: 'F minor',
    bars: 20,
    description: 'Tape piano, softened upright and a swung beat with a sampler break.',
    create: windowlight,
  },
  {
    name: classicDemoName,
    style: 'Downtempo',
    bpm: 108,
    key: 'D minor',
    bars: 8,
    description: 'Electronic drums, electric keys and a late synth melody.',
    create: nightSignal,
  },
]
