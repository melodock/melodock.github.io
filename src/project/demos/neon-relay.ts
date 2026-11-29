import { bell, cut, eqRecipe, shelf, stageRecipe } from '../effect-recipes'
import { makeEffect } from '../effects'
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

const relay: Song = {
  name: 'Neon Relay',
  style: 'UK garage',
  bpm: 132,
  key: 'F minor',
  bars: 32,
  description: 'Two-step drums, an organ hook and a deep bassline through two drops.',
}
const relayMain = [
  chord(29, 56, 60, 63, 67), // Fm9
  chord(37, 56, 60, 65, 68), // D-flat major seventh
  chord(32, 55, 60, 63, 70), // A-flat major ninth
  chord(36, 55, 58, 62, 65), // C7sus
]
const relayBreak = [
  chord(34, 56, 60, 61, 65),
  chord(37, 56, 60, 65, 68),
  chord(39, 55, 58, 62, 65),
  chord(36, 55, 58, 61, 64),
]
const relaySections: Section[] = [
  { label: 'Night drive', start: 0, harmony: relayMain },
  { label: 'On the grid', start: 16, harmony: relayMain },
  { label: 'First drop', start: 32, harmony: relayMain },
  { label: 'Call and answer', start: 48, harmony: relayMain },
  { label: 'Half-lit', start: 64, harmony: relayBreak },
  { label: 'Second drop', start: 80, harmony: relayMain },
  { label: 'Tail lights', start: 96, harmony: relayMain },
  {
    label: 'Last transmission',
    start: 112,
    harmony: [relayBreak[0], relayMain[1], relayMain[3], relayMain[0]],
  },
]

const relayHook: Event[] = [
  [0.75, 72, 0.43, 0.67],
  [1.5, 68, 0.42, 0.58],
  [2.27, 70, 0.34, 0.55],
  [2.78, 75, 0.99, 0.73],
  [4.53, 72, 0.45, 0.63],
  [5.29, 68, 0.41, 0.55],
  [6.52, 65, 1.22, 0.58],
  [8.77, 72, 0.44, 0.62],
  [9.55, 77, 0.69, 0.72],
  [10.79, 75, 0.44, 0.59],
  [12.54, 70, 0.47, 0.58],
  [13.31, 67, 0.49, 0.55],
  [14.5, 65, 1.24, 0.6],
]
const relayAnswer: Event[] = [
  [0.53, 77, 0.62, 0.69],
  [1.77, 75, 0.44, 0.57],
  [2.53, 72, 0.62, 0.61],
  [4.77, 68, 0.33, 0.54],
  [5.29, 72, 0.42, 0.6],
  [6.27, 77, 0.78, 0.66],
  [8.52, 79, 0.81, 0.62],
  [10.03, 75, 0.61, 0.56],
  [11.09, 72, 0.46, 0.52],
  [12.53, 70, 0.51, 0.62],
  [13.3, 67, 0.46, 0.56],
  [14.5, 64, 0.9, 0.49],
]

function neonRelay() {
  const project = makeSong(relay, relaySections)
  project.master = 0.95
  const kick = channel(project, 'Two-step kick', 1.16, 0, 'circuit')
  const backbeat = channel(project, 'Clap and rim', 0.94, 0, 'warehouse')
  const hats = channel(project, 'Shuffled hats', 0.79, 0.14, 'circuit')
  const bass = channel(project, 'Ducking sub', 0.98, 0, 'voltage-bass')
  const stabs = channel(project, 'Organ chords', 0.84, -0.19, 'station-organ')
  const wash = channel(project, 'FM chords', 0.93, 0.2, 'copper-tine')
  const lead = channel(project, 'Pulse refrain', 1.29, 0.07, 'prism-lead')
  const texture = channel(project, 'Band-pass sweeps', 0.78, 0)
  for (const [index, section] of relaySections.entries()) {
    const full = [2, 3, 5, 6].includes(index)
    if (full || index === 1) {
      const patterns = [
        [0, 2.52],
        [0.0, 1.76, 2.76],
        [0, 2.27],
        [0, 1.76, 2.5, 3.76],
      ]
      phrase(
        kick,
        section,
        patterns.flatMap((pattern, bar) => {
          const entries = full || bar >= 2 ? pattern : pattern.slice(0, 1)
          return entries.map((at, hit): Event => [
            bar * 4 + at,
            36,
            0.15,
            [0.93, 0.72, 0.8, 0.62][hit] * (full ? 1 : 0.64),
          ])
        }),
        57,
      )
    }
    if (full || index === 1 || index === 7) {
      const snare: Event[] = []
      const cymbals: Event[] = []
      for (let bar = 0; bar < 4; bar++) {
        if (index === 7 && bar > 1) break
        const at = bar * 4
        if (full || bar > 0 || index === 7)
          snare.push(
            [at + 1.018, 39, 0.15, full ? 0.78 : 0.56],
            [at + 3.025, 39, 0.15, full ? 0.83 : 0.62],
          )
        if (full) {
          snare.push([at + (bar % 2 ? 2.765 : 0.77), 38, 0.11, 0.24])
          if (bar === 3 && index !== 6) snare.push([at + 3.53, 38, 0.12, 0.38])
        }
        for (const [beat, velocity] of [
          [0.5, 0.54],
          [1.26, 0.27],
          [1.75, 0.36],
          [2.52, 0.65],
          [3.51, 0.52],
          [3.76, 0.25],
        ])
          cymbals.push([
            at + beat,
            full && bar % 2 === 0 && beat === 2.52 ? 46 : 42,
            0.11,
            velocity,
          ])
      }
      phrase(backbeat, section, snare, 60)
      phrase(hats, section, cymbals, 62)
    }
    if (full)
      phrase(
        bass,
        section,
        bassNotes(section, [
          [
            [0.14, 0, 0.87, 0.79],
            [1.31, 12, 0.34, 0.58],
            [2.67, 0, 0.53, 0.75],
            [3.42, 7, 0.29, 0.52],
          ],
          [
            [0.15, 0, 0.99, 0.79],
            [1.93, 0, 0.48, 0.65],
            [2.85, 7, 0.41, 0.62],
            [3.57, 0, 0.3, 0.54],
          ],
        ]),
        57,
      )
    if (full)
      phrase(
        stabs,
        section,
        keys(
          section,
          [
            [0.51, 0.31, 0.58],
            [1.75, 0.28, 0.52],
            [3.26, 0.28, 0.45],
          ],
          0.009,
        ),
        60,
      )
    if (!full || index === 5)
      phrase(
        wash,
        section,
        keys(
          section,
          [
            [0.05, 2.5, index < 2 ? 0.4 : 0.52],
            [2.71, 1.15, index < 2 ? 0.36 : 0.45],
          ],
          0.019,
        ),
      )
    if (index === 0)
      phrase(lead, section, [
        [8.77, 72, 0.44, 0.49],
        [9.55, 77, 0.69, 0.52],
        [10.79, 75, 0.44, 0.47],
      ])
    if (index === 2 || index === 5) phrase(lead, section, relayHook)
    if (index === 3 || index === 6) phrase(lead, section, relayAnswer)
    if (index === 4)
      phrase(lead, section, [
        [1.52, 72, 1.07, 0.52],
        [4.91, 68, 1.1, 0.52],
        [8.69, 70, 0.61, 0.51],
        [10.28, 74, 0.66, 0.57],
        [13.53, 73, 0.64, 0.52],
        [15.14, 72, 0.64, 0.46],
      ])
    if (index === 7)
      phrase(lead, section, [
        [0.78, 72, 0.5, 0.5],
        [1.54, 68, 0.7, 0.48],
        [4.76, 65, 0.8, 0.47],
        [9.04, 64, 0.78, 0.39],
        [12.2, 65, 2.78, 0.43],
      ])
  }
  project.loop = { start: 32, end: 48, enabled: false }
  kick.effects = [eqRecipe([cut('highpass', 31), bell(270, -3)]).create()]
  const pump = makeEffect('compressor')
  pump.sidechainTrackId = kick.id
  pump.params = { threshold: -23, ratio: 3.5, attack: 3, release: 82, makeup: 0 }
  bass.effects = [
    eqRecipe([cut('highpass', 28), bell(156, 1.8), cut('lowpass', 980)]).create(),
    stageRecipe('drive', { drive: 2.5, output: -2 }).create(),
    pump,
  ]
  backbeat.effects = [
    eqRecipe([cut('highpass', 155), bell(900, -2), shelf('highshelf', 6500, -2)]).create(),
    stageRecipe('reverb', { decay: 0.3, mix: 8 }).create(),
  ]
  hats.effects = [eqRecipe([cut('highpass', 680), shelf('highshelf', 7200, -3)]).create()]
  stabs.effects = [
    eqRecipe([cut('highpass', 180), bell(1350, -1.8)]).create(),
    stageRecipe('chorus', { rate: 0.43, depth: 2.8, mix: 22 }).create(),
  ]
  wash.effects = [
    eqRecipe([cut('highpass', 118), shelf('highshelf', 4300, -3)]).create(),
    stageRecipe('reverb', { decay: 1, mix: 16 }).create(),
  ]
  lead.effects = [
    eqRecipe([cut('highpass', 180), bell(1050, 1.6), shelf('highshelf', 4600, -3)]).create(),
    stageRecipe('delay', { time: 341, feedback: 17, mix: 13 }).create(),
    stageRecipe('reverb', { decay: 0.7, mix: 10 }).create(),
  ]
  texture.effects = [stageRecipe('filter', { highpass: 230, lowpass: 7300 }).create()]
  audioBed(project, texture, 'neon-relay-sweeps', [
    relaySections[0],
    relaySections[3],
    relaySections[4],
    relaySections[7],
  ])
  return project
}

export const neonRelayDemo = { ...relay, create: neonRelay }
