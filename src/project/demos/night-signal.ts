import { bell, cut, eqRecipe, shelf, stageRecipe } from '../effect-recipes'
import { nightSignal } from '../demo'
import { classicDemoName } from '../demo-info'
import { seconds, uid } from '../model'
import {
  bassNotes,
  channel,
  chord,
  keys,
  phrase,
  type Event,
  type Rhythm,
  type Section,
  type Song,
} from './arrangement'

const night: Song = {
  name: classicDemoName,
  style: 'Downtempo',
  bpm: 108,
  key: 'D minor',
  bars: 32,
  description: 'The original pocket groove opens into a bridge, reprise and soft outro.',
}
const nightMain = [
  chord(38, 53, 57, 60, 64),
  chord(34, 53, 57, 60, 62),
  chord(41, 55, 57, 60, 64),
  chord(36, 52, 55, 57, 62),
]
const nightBridge = [
  chord(43, 53, 57, 58, 62),
  chord(34, 53, 57, 60, 65),
  chord(41, 52, 57, 60, 65),
  chord(33, 55, 58, 61, 64),
]
const nightSections: Section[] = [
  { label: 'City glow', start: 0, harmony: nightMain },
  { label: 'First signal', start: 16, harmony: nightMain },
  { label: 'Switchback', start: 32, harmony: nightBridge },
  { label: 'Between stations', start: 48, harmony: nightBridge },
  { label: 'Back in phase', start: 64, harmony: nightMain },
  { label: 'Night flight', start: 80, harmony: nightMain },
  {
    label: 'Fading signal',
    start: 96,
    harmony: [nightBridge[0], nightBridge[1], nightMain[3], nightBridge[3]],
  },
  {
    label: 'Last light',
    start: 112,
    harmony: [nightMain[1], nightBridge[3], nightMain[0], nightMain[0]],
  },
]

function longNightSignal() {
  const project = nightSignal()
  const [drums, printedBass, printedKeys, air, lead] = project.tracks
  project.master = 0.93
  project.markers = nightSections.map(({ label, start }) => ({
    id: uid(),
    name: label,
    beat: start,
  }))
  project.loop = { start: 64, end: 80, enabled: false }
  drums.gain = 1.14
  printedBass.gain = 0.9
  printedKeys.gain = 1.18
  air.gain = 0.47
  lead.gain = 1.13
  lead.instrument = 'reed-electric-keys'
  const bridgeKit = channel(project, 'Switchback beat', 1.08, 0, 'tape-kit')
  const bridgeBass = channel(project, 'Analog bass', 0.99, 0, 'voltage-bass')
  const keysTrack = channel(project, 'Night electric piano', 1.18, 0.2, 'copper-tine')
  const pad = channel(project, 'Longwave pad', 0.69, -0.15, 'velvet-drift')
  const replies = channel(project, 'Vibe replies', 1.12, 0.2, 'blue-vibes')
  for (const index of [4, 5]) {
    const section = nightSections[index]
    for (const track of [drums, printedBass, printedKeys, air]) {
      const original = track.clips.find(
        (clip) =>
          clip.kind === 'audio' &&
          clip.offset === 0 &&
          clip.seconds >= seconds(16, project.bpm) - 0.001,
      )
      if (!original) continue
      track.clips.push({
        ...original,
        id: uid(),
        name: section.label + ' · ' + original.name,
        start: section.start,
      })
    }
  }
  for (const index of [2, 3, 6, 7]) {
    const section = nightSections[index]
    const rhythm: Rhythm[] =
      index === 7
        ? [[0.04, 3.01, 0.52]]
        : [
            [0.05, 1.9, 0.61],
            [2.43, 1.25, 0.54],
          ]
    const voicings = keys(section, rhythm, index === 7 ? 0.062 : 0.019)
    phrase(
      keysTrack,
      section,
      index === 7
        ? voicings.map(([beat, pitch, duration, velocity]): Event => [
            beat,
            pitch,
            duration,
            beat >= 12 ? velocity * 0.65 : velocity,
          ])
        : voicings,
    )
    if (index !== 3)
      phrase(
        bridgeBass,
        section,
        bassNotes(
          section,
          index === 7
            ? [[[0.04, 0, 2.58, 0.54]]]
            : [
                [
                  [0.015, 0, 1.36, 0.76],
                  [1.84, 7, 0.37, 0.55],
                  [2.52, 0, 0.9, 0.68],
                ],
                [
                  [0.05, 0, 1.8, 0.73],
                  [2.27, 0, 0.59, 0.62],
                  [3.15, 7, 0.54, 0.57],
                ],
              ],
        ).filter(([beat]) => index !== 7 || beat < 12),
        57,
      )
    if (index === 2 || index === 6) {
      const beat = section.harmony.flatMap((_, bar): Event[] => {
        const at = bar * 4
        const hits: Event[] = [
          [at + 0.015, 36, 0.15, 0.87],
          [at + 1.038, 38, 0.17, 0.73],
          [at + 1.53, 42, 0.09, 0.47],
          [at + 2.66, 36, 0.145, 0.71],
          [at + 3.047, 38, 0.15, 0.81],
          [at + 3.55, 42, 0.1, 0.43],
        ]
        if (bar === 3) hits.push([at + 2.83, 45, 0.12, 0.42], [at + 3.72, 38, 0.12, 0.4])
        return hits
      })
      phrase(bridgeKit, section, beat, 58)
    }
  }
  for (const i of [0, 3, 5, 7]) {
    const section = nightSections[i]
    const notes = section.harmony.flatMap(({ notes }, bar) =>
      notes
        .slice(1, 4)
        .map((pitch, voice): Event => [
          bar * 4 + 0.1 + voice * 0.28,
          pitch + (voice === 2 ? 12 : 0),
          i === 7 && bar === 3 ? 2.29 : 2.94 - voice * 0.18,
          (i === 0 ? 0.39 : i === 7 && bar === 3 ? 0.31 : 0.54) - voice * 0.05,
        ]),
    )
    phrase(pad, section, notes)
  }
  phrase(lead, nightSections[0], [
    [8.64, 69, 0.64, 0.45],
    [10.15, 67, 0.51, 0.41],
    [12.67, 64, 0.96, 0.45],
    [14.34, 62, 1.15, 0.44],
  ])
  phrase(replies, nightSections[2], [
    [0.82, 74, 0.72, 0.61],
    [2.3, 77, 0.52, 0.55],
    [4.61, 81, 0.94, 0.62],
    [6.57, 77, 0.55, 0.53],
    [8.76, 76, 0.73, 0.54],
    [10.33, 72, 1.18, 0.52],
    [13.4, 73, 0.57, 0.5],
    [14.5, 76, 0.82, 0.52],
  ])
  phrase(replies, nightSections[3], [
    [1.73, 77, 1.01, 0.46],
    [4.74, 74, 1.13, 0.44],
    [7.16, 70, 0.69, 0.44],
    [9.55, 72, 0.83, 0.47],
    [14.5, 73, 0.94, 0.43],
  ])
  phrase(lead, nightSections[4], [
    [0.52, 69, 0.66, 0.66],
    [1.62, 65, 0.57, 0.63],
    [2.75, 64, 0.49, 0.55],
    [3.27, 65, 0.57, 0.6],
    [4.58, 74, 0.71, 0.67],
    [6.48, 72, 0.69, 0.6],
    [8.69, 69, 0.66, 0.57],
    [9.58, 67, 0.76, 0.6],
    [12.51, 64, 0.55, 0.55],
    [13.78, 67, 0.61, 0.62],
    [14.9, 62, 0.87, 0.53],
  ])
  phrase(lead, nightSections[5], [
    [0.54, 77, 0.63, 0.63],
    [1.78, 76, 0.52, 0.56],
    [2.61, 74, 1.15, 0.63],
    [4.66, 72, 0.68, 0.57],
    [5.85, 70, 0.52, 0.57],
    [6.53, 69, 0.85, 0.55],
    [8.54, 72, 0.63, 0.59],
    [9.86, 77, 0.73, 0.64],
    [11.28, 76, 0.54, 0.51],
    [12.59, 74, 0.71, 0.59],
    [14.16, 67, 0.64, 0.52],
    [15.2, 62, 0.71, 0.49],
  ])
  phrase(replies, nightSections[6], [
    [1.47, 70, 0.8, 0.52],
    [2.76, 74, 0.75, 0.53],
    [6.55, 77, 0.92, 0.5],
    [8.86, 76, 0.85, 0.57],
    [10.32, 72, 0.92, 0.51],
    [14.27, 73, 0.84, 0.47],
  ])
  phrase(replies, nightSections[7], [
    [1.08, 77, 0.85, 0.54],
    [4.71, 76, 0.82, 0.48],
    [6.42, 73, 1.15, 0.45],
    [8.61, 74, 1.43, 0.59],
    [11.0, 69, 0.82, 0.48],
    [12.62, 62, 2.18, 0.43],
  ])
  drums.effects = [eqRecipe([cut('highpass', 32), bell(350, -1.9)]).create()]
  printedKeys.effects = [
    eqRecipe([cut('highpass', 122), bell(330, -1.6), shelf('highshelf', 3800, -2)]).create(),
  ]
  bridgeBass.effects = [eqRecipe([cut('highpass', 34), bell(305, -2.3)]).create()]
  lead.effects = [
    eqRecipe([cut('highpass', 145), bell(1280, 1.4), shelf('highshelf', 4900, -2)]).create(),
    stageRecipe('delay', { time: 417, feedback: 15, mix: 16 }).create(),
  ]
  keysTrack.effects = [
    stageRecipe('chorus', { rate: 0.46, depth: 2.3, mix: 17 }).create(),
    stageRecipe('reverb', { decay: 0.95, mix: 14 }).create(),
  ]
  pad.effects = [
    eqRecipe([cut('highpass', 122), bell(350, -2)]).create(),
    stageRecipe('reverb', { decay: 1.2, mix: 20 }).create(),
  ]
  replies.effects = [
    stageRecipe('delay', { time: 417, feedback: 15, mix: 17 }).create(),
    stageRecipe('reverb', { decay: 0.84, mix: 12 }).create(),
  ]
  project.loopScenes?.push({
    id: uid(),
    name: 'Back in phase',
    pads: [drums, printedBass, printedKeys, air].flatMap((track) => {
      const clip = track.clips.find((item) => item.start === 64)
      return clip ? [{ trackId: track.id, clipId: clip.id }] : []
    }),
  })
  return project
}

export const nightSignalDemo = { ...night, create: longNightSignal }
