import { bell, cut, eqRecipe, shelf, stageRecipe } from '../effect-recipes'
import {
  audioBed,
  channel,
  chord,
  makeSong,
  phrase,
  type Event,
  type Section,
  type Song,
} from './arrangement'

const pines: Song = {
  name: 'Over the Pines',
  style: 'Ambient folk',
  bpm: 90,
  key: 'G major',
  bars: 28,
  description: 'Fingerpicked nylon guitar, upright piano and an answering cello line.',
}
const g = chord(43, 50, 55, 59, 62, 67)
const em = chord(40, 47, 55, 59, 62, 66)
const c = chord(48, 52, 55, 59, 62, 64)
const d = chord(42, 50, 57, 62, 64, 66)
const bm = chord(47, 54, 57, 59, 62, 66)
const am = chord(45, 52, 55, 60, 64, 67)
const pinesMain = [g, em, c, d]
const pinesSections: Section[] = [
  { label: 'First light', start: 0, harmony: pinesMain },
  { label: 'Footpath', start: 16, harmony: pinesMain },
  { label: 'Clearing', start: 32, harmony: [g, bm, c, d] },
  { label: 'Ridgeline', start: 48, harmony: [em, bm, c, d] },
  { label: 'Above the trees', start: 64, harmony: [c, g, am, d] },
  { label: 'Open sky', start: 80, harmony: pinesMain },
  { label: 'Homeward', start: 96, harmony: [c, d, g, g] },
]

const pinesTheme: Event[] = [
  [0.58, 74, 1.06, 0.64],
  [2.1, 71, 0.68, 0.57],
  [3.02, 67, 0.67, 0.51],
  [4.6, 69, 0.72, 0.52],
  [5.72, 71, 0.9, 0.57],
  [7.05, 66, 0.58, 0.44],
  [8.48, 67, 0.67, 0.58],
  [9.52, 72, 0.8, 0.59],
  [10.61, 76, 0.9, 0.63],
  [12.55, 74, 1.06, 0.59],
  [14.04, 69, 1.37, 0.53],
]
const pinesLift: Event[] = [
  [0.53, 71, 0.88, 0.54],
  [1.72, 74, 0.85, 0.58],
  [3.24, 76, 0.55, 0.51],
  [4.52, 78, 1.16, 0.63],
  [6.28, 74, 1.31, 0.58],
  [8.59, 76, 0.63, 0.62],
  [9.51, 79, 1.38, 0.66],
  [11.04, 76, 0.57, 0.52],
  [12.25, 74, 0.62, 0.58],
  [13.13, 69, 0.86, 0.55],
  [14.57, 66, 1.06, 0.44],
]

function pinesPicking(section: Section, index: number) {
  return section.harmony.flatMap(({ root, notes }, bar): Event[] => {
    const at = 4 * bar
    if (index === 6 && bar === 3)
      return [
        [0.03, root, 2.53, 0.66],
        [0.075, notes[2], 2.38, 0.54],
        [0.118, notes[3], 2.15, 0.53],
        [0.167, notes[4], 1.97, 0.49],
      ].map(([beat, pitch, duration, velocity]) => [at + beat, pitch, duration, velocity])
    if (index === 4 && bar < 2)
      return [
        [at + 0.06, root, 1.87, 0.48],
        [at + 1.53, notes[3], 1.47, 0.42],
      ]
    const even = bar % 2 === 0
    const bass: Event = [
      at + [0.025, 0.014, 0.037, 0.022][bar],
      root,
      1.94,
      index === 0 ? 0.55 : 0.64,
    ]
    const alternate: Event = [
      at + (bar % 2 ? 2.04 : 2.018),
      notes[0],
      1.74,
      bar === 3 ? 0.47 : 0.53,
    ]
    const fingers: Event[] = even
      ? [
          [0.46, notes[1], 1.14, 0.52],
          [0.99, notes[2], 1.52, 0.59],
          [1.52, notes[3], 1.61, 0.56],
          [2.48, notes[4], 1.17, 0.64],
          [3.22, notes[2], 0.62, 0.48],
        ]
      : [
          [0.45, notes[2], 1.2, 0.55],
          [1.04, notes[3], 1.42, 0.6],
          [1.67, notes[1], 0.51, 0.5],
          [2.55, notes[4], 0.83, 0.57],
          [3.44, notes[3], 0.47, 0.44],
        ]
    const handTiming = [0.012, -0.018, 0.023, 0][bar]
    return [
      bass,
      alternate,
      ...fingers.map(([beat, pitch, duration, velocity]): Event => [
        at + beat + handTiming,
        pitch,
        duration,
        velocity + (index === 5 ? 0.04 : index === 0 ? -0.025 : 0),
      ]),
    ]
  })
}

function overThePines() {
  const project = makeSong(pines, pinesSections)
  project.master = 0.96
  const guitar = channel(project, 'Fingerpicked nylon', 1.37, -0.17, 'classical-nylon')
  const piano = channel(project, 'Upright melody', 1.29, 0.15, 'concert-upright')
  const cello = channel(project, 'Cello response', 1.47, 0.04, 'cello-ensemble')
  const air = channel(project, 'Pine air', 0.67, 0)
  for (const [index, section] of pinesSections.entries()) {
    phrase(guitar, section, pinesPicking(section, index))
    if ([1, 2, 3, 4, 5].includes(index)) {
      const counterline: Event[] =
        index === 4
          ? [
              [0.33, 48, 2.24, 0.65],
              [3.12, 55, 1.89, 0.57],
              [5.54, 59, 1.49, 0.53],
              [7.25, 55, 0.71, 0.48],
              [8.23, 52, 2.41, 0.61],
              [11.28, 57, 1.36, 0.54],
              [12.96, 54, 1.97, 0.57],
            ]
          : section.harmony.flatMap(({ root, notes }, bar): Event[] => [
              [
                bar * 4 + 0.2,
                root < 45 ? root + 12 : root,
                2.29,
                [0.51, 0.57, 0.62, 0.55][index % 4],
              ],
              [bar * 4 + 2.75, notes[bar % 2 ? 1 : 2], 0.97, 0.42 + (index % 2) * 0.05],
            ])
      phrase(cello, section, counterline)
    }
  }
  phrase(piano, pinesSections[0], [
    [9.53, 67, 0.83, 0.49],
    [11.06, 64, 0.93, 0.5],
    [13.65, 66, 0.81, 0.52],
  ])
  phrase(piano, pinesSections[1], pinesTheme)
  phrase(piano, pinesSections[2], [
    [1.47, 67, 0.76, 0.54],
    [2.69, 71, 1.1, 0.54],
    [5.22, 66, 1.34, 0.49],
    [8.8, 76, 0.81, 0.61],
    [10.08, 74, 1.6, 0.55],
    [12.64, 69, 0.71, 0.53],
    [14.18, 74, 1.23, 0.48],
  ])
  phrase(piano, pinesSections[3], pinesLift)
  phrase(piano, pinesSections[4], [
    [1.35, 67, 1.08, 0.38],
    [2.92, 62, 1.19, 0.42],
    [5.66, 59, 1.57, 0.43],
    [8.72, 64, 1.16, 0.41],
    [13.64, 66, 1.2, 0.44],
  ])
  phrase(
    piano,
    pinesSections[5],
    pinesTheme.map(([beat, pitch, length, velocity]): Event => [
      beat,
      pitch,
      length,
      Math.min(0.75, velocity + 0.05),
    ]),
  )
  phrase(piano, pinesSections[6], [
    [0.76, 76, 0.78, 0.52],
    [2.05, 72, 0.93, 0.46],
    [4.67, 69, 1.05, 0.48],
    [6.48, 66, 0.74, 0.44],
    [8.82, 71, 1.36, 0.53],
    [10.59, 67, 2.14, 0.48],
    [12.26, 55, 2.51, 0.52],
    [12.33, 62, 2.31, 0.47],
    [12.4, 67, 2.39, 0.49],
  ])
  phrase(cello, pinesSections[6], [
    [0.12, 48, 2.86, 0.5],
    [4.22, 50, 2.48, 0.46],
    [8.19, 43, 2.81, 0.48],
    [12.12, 43, 2.93, 0.41],
  ])
  guitar.effects = [
    eqRecipe([cut('highpass', 73), bell(240, -1.6), bell(2100, -1)]).create(),
    stageRecipe('compressor', {
      threshold: -23,
      ratio: 2.5,
      attack: 15,
      release: 125,
      makeup: 3,
    }).create(),
    stageRecipe('reverb', { decay: 1.24, mix: 13 }).create(),
  ]
  piano.effects = [
    eqRecipe([cut('highpass', 112), shelf('highshelf', 5500, -2.5)]).create(),
    stageRecipe('compressor', {
      threshold: -22,
      ratio: 2.5,
      attack: 13,
      release: 145,
      makeup: 2,
    }).create(),
    stageRecipe('reverb', { decay: 1.55, mix: 17 }).create(),
  ]
  cello.effects = [
    eqRecipe([
      cut('highpass', 58),
      bell(240, 1.5),
      bell(520, -1),
      shelf('highshelf', 4400, -1.8),
    ]).create(),
    stageRecipe('compressor', {
      threshold: -29,
      ratio: 2,
      attack: 20,
      release: 165,
      makeup: 4,
    }).create(),
    stageRecipe('reverb', { decay: 1.02, mix: 11 }).create(),
  ]
  air.effects = [stageRecipe('filter', { highpass: 230, lowpass: 5600 }).create()]
  audioBed(project, air, 'over-the-pines-open-air', [
    pinesSections[0],
    pinesSections[4],
    pinesSections[5],
    pinesSections[6],
  ])
  return project
}

export const overThePinesDemo = { ...pines, create: overThePines }
