import { windowlightBpm, windowlightName } from './demo-info'
import { windowlight } from './windowlight'
import { amberHoursDemo } from './demos/amber-hours'
import type { Demo } from './demos/arrangement'
import { neonRelayDemo } from './demos/neon-relay'
import { nightSignalDemo } from './demos/night-signal'
import { overThePinesDemo } from './demos/over-the-pines'

export type { Demo } from './demos/arrangement'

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
  neonRelayDemo,
  amberHoursDemo,
  overThePinesDemo,
  nightSignalDemo,
]
