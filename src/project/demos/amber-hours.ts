import { bell, cut, eqRecipe, shelf, stageRecipe } from '../effect-recipes'
import {
  audioBed,
  bassNotes,
  channel,
  chord,
  keys,
  makeSong,
  phrase,
  type Event,
  type Section,
  type Song,
} from './arrangement'

const amber: Song = {
  name: 'Amber Hours',
  style: 'Neo-soul',
  bpm: 88,
  key: 'E♭ major',
  bars: 16,
  description: 'Ninth chords, upright bass and a late, relaxed backbeat.',
}
const amberMain = [
  chord(39, 55, 58, 62, 65),
  chord(36, 51, 55, 58, 62),
  chord(41, 56, 60, 63, 67),
  chord(34, 56, 60, 62, 67),
]
const amberBridge = [
  chord(44, 55, 58, 60, 63),
  chord(43, 53, 59, 63, 68),
  chord(36, 51, 55, 58, 62),
  chord(34, 56, 60, 62, 65),
]
const amberSections: Section[] = [
  { label: 'Warm up', start: 0, harmony: amberMain },
  { label: 'Pocket', start: 16, harmony: amberMain },
  { label: 'Lift', start: 32, harmony: amberBridge },
  {
    label: 'Soft landing',
    start: 48,
    harmony: [amberMain[2], amberMain[3], amberMain[0], amberMain[0]],
  },
]

function amberHours() {
  const project = makeSong(amber, amberSections)
  const drums = channel(project, 'Room kick and snare', 1.18, 0, 'garage-kit')
  const hats = channel(project, 'Brushes and hats', 0.62, 0.21, 'garage-kit')
  const bass = channel(project, 'Fingered upright', 0.88, 0, 'pizzicato-bass')
  const electricKeys = channel(project, 'Amber electric keys', 0.92, -0.15, 'reed-electric-keys')
  const melody = channel(project, 'Soft hammer', 0.82, 0.19, 'concert-upright')
  const pad = channel(project, 'Low strings', 0.28, -0.16, 'haze-strings')
  const texture = channel(project, 'Tape room', 0.66, 0)
  for (const [index, section] of amberSections.entries()) {
    const hits: Event[] = []
    const tops: Event[] = []
    for (let bar = 0; bar < 4; bar++) {
      if (index === 0 && bar < 2) continue
      if (index === 3 && bar === 3) continue
      const at = bar * 4
      hits.push(
        [at + 0.011, 36, 0.16, 0.82 - (bar % 2) * 0.08],
        [at + (bar % 2 ? 2.07 : 2.51), 36, 0.15, bar % 2 ? 0.56 : 0.66],
        [at + 1.035, 38, 0.15, 0.64 + (bar % 2) * 0.06],
        [at + 3.052, 38, 0.16, 0.73],
        [at + (bar % 2 ? 2.78 : 1.79), 38, 0.1, 0.23],
      )
      if (bar === 3 && index < 3) {
        hits.push([at + 3.34, 45, 0.13, 0.29], [at + 3.75, 38, 0.12, 0.37])
      }
      for (const [beat, velocity] of [
        [0.016, 0.22],
        [0.54, 0.38],
        [1.56, 0.33],
        [2.06, 0.26],
        [2.78, 0.23],
        [3.55, 0.4],
      ]) {
        if (bar % 2 === 0 && beat === 2.78) continue
        tops.push([at + beat, bar % 2 === 1 && beat === 3.55 ? 46 : 42, 0.1, velocity])
      }
    }
    phrase(drums, section, hits, 59)
    phrase(hats, section, tops, 60)
    phrase(
      electricKeys,
      section,
      keys(
        section,
        [
          [0.03, 2.11, 0.5],
          [2.46, 1.17, 0.45],
        ],
        0.025,
      ),
      58,
    )
    if (index > 0)
      phrase(
        bass,
        section,
        bassNotes(section, [
          [
            [0.03, 0, 1.58, 0.81],
            [1.86, 7, 0.47, 0.57],
            [2.47, 12, 0.77, 0.69],
            [3.49, 7, 0.32, 0.54],
          ],
          [
            [0.05, 0, 2.03, 0.78],
            [2.26, 0, 0.61, 0.64],
            [3.06, 7, 0.81, 0.65],
          ],
        ]),
        57,
      )
    if (index === 2) {
      const chords = section.harmony.flatMap(({ notes }, bar) =>
        notes
          .slice(-2)
          .map((pitch, voice): Event => [
            bar * 4 + 0.22 + voice * 0.08,
            pitch - 12,
            3.2,
            0.3 - voice * 0.05,
          ]),
      )
      phrase(pad, section, chords)
    }
  }
  phrase(melody, amberSections[1], [
    [0.64, 70, 0.83, 0.57],
    [1.72, 67, 1.22, 0.5],
    [3.24, 65, 0.49, 0.41],
    [4.34, 63, 1.04, 0.48],
    [6.12, 67, 1.08, 0.52],
    [8.61, 68, 0.77, 0.51],
    [9.61, 72, 1.42, 0.6],
    [12.71, 70, 0.58, 0.49],
    [14.0, 65, 1.34, 0.43],
  ])
  phrase(melody, amberSections[2], [
    [1.1, 72, 1.28, 0.55],
    [4.59, 71, 0.72, 0.52],
    [5.68, 67, 1.7, 0.52],
    [8.79, 63, 0.81, 0.47],
    [10.22, 67, 1.23, 0.52],
    [13.43, 65, 1.42, 0.44],
  ])
  phrase(melody, amberSections[3], [
    [1.1, 68, 1.32, 0.51],
    [4.57, 65, 0.78, 0.45],
    [6.31, 62, 0.7, 0.45],
    [8.47, 67, 1.5, 0.53],
    [10.45, 65, 0.76, 0.44],
    [12.45, 63, 2.42, 0.43],
  ])
  drums.effects = [
    eqRecipe([cut('highpass', 38), bell(320, -2.5), shelf('highshelf', 6500, -1.5)]).create(),
    stageRecipe('compressor', {
      threshold: -22,
      ratio: 2.5,
      attack: 18,
      release: 95,
      makeup: 2,
    }).create(),
    stageRecipe('reverb', { decay: 0.32, mix: 8 }).create(),
  ]
  hats.effects = [eqRecipe([cut('highpass', 320), shelf('highshelf', 7200, -3)]).create()]
  bass.effects = [eqRecipe([cut('highpass', 30), bell(250, -1.5)]).create()]
  electricKeys.effects = [
    stageRecipe('chorus', { rate: 0.34, depth: 3, mix: 21 }).create(),
    stageRecipe('reverb', { decay: 0.8, mix: 13 }).create(),
  ]
  melody.effects = [
    eqRecipe([cut('highpass', 150), shelf('highshelf', 2950, -3)]).create(),
    stageRecipe('reverb', { decay: 0.65, mix: 12 }).create(),
  ]
  texture.effects = [stageRecipe('filter', { highpass: 160, lowpass: 4600 }).create()]
  audioBed(project, texture, 'amber-hours-tape-room', amberSections)
  return project
}

export const amberHoursDemo = { ...amber, create: amberHours }
