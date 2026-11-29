import { classicDemoName, windowlightBpm, windowlightName } from './demo-info'
import { nightSignal } from './demo'
import { windowlight } from './windowlight'
import { bell, cut, eqRecipe, shelf, stageRecipe } from './effect-recipes'
import { makeEffect } from './effects'
import type { InstrumentId } from './instruments'
import type { MusicalKey } from './musical-key'
import { makeTrack, midiClip, newProject, seconds, uid, type Project, type Track } from './model'

export type Demo = {
  name: string
  style: string
  bpm: number
  key: MusicalKey
  bars: number
  description: string
  create: () => Project
}

type Song = Omit<Demo, 'create'>
type Event = [beat: number, pitch: number, duration: number, velocity: number]
type Chord = { root: number; notes: number[] }
type Section = { label: string; start: number; harmony: readonly Chord[] }
type Rhythm = [beat: number, duration: number, velocity: number]

const chord = (root: number, ...notes: number[]): Chord => ({ root, notes })

function makeSong(info: Song, sections: readonly Section[]) {
  const project = newProject()
  project.name = info.name
  project.bpm = info.bpm
  project.musicalKey = info.key
  project.master = 0.88
  project.markers = sections.map(({ label, start }) => ({ id: uid(), name: label, beat: start }))
  project.loop = { start: sections[1].start, end: sections[2].start, enabled: false }
  return project
}

function channel(project: Project, name: string, gain: number, pan = 0, instrument?: InstrumentId) {
  const track = makeTrack(instrument ? 'midi' : 'audio', name, project.tracks.length)
  track.instrument = instrument
  track.gain = gain
  track.pan = pan
  project.tracks.push(track)
  return track
}

function phrase(track: Track, section: Section, notes: Event[], swing?: number) {
  track.clips.push({
    ...midiClip(section.start, track.instrument),
    name: section.label,
    length: section.harmony.length * 4,
    notes: notes.map(([beat, pitch, length, velocity]) => ({
      id: uid(),
      beat,
      pitch,
      length,
      velocity,
    })),
    ...(swing === undefined ? {} : { swing }),
  })
}

function keys(section: Section, rhythm: Rhythm[], spread: number) {
  return section.harmony.flatMap(({ notes }, bar) =>
    rhythm.flatMap(([beat, duration, velocity]) =>
      notes.map((pitch, index): Event => [
        bar * 4 + beat + spread * index,
        pitch,
        duration - spread * index,
        velocity + (index % 2 ? 0.035 : 0),
      ]),
    ),
  )
}

function bassNotes(section: Section, rhythms: readonly Event[][]) {
  return section.harmony.flatMap(({ root }, bar) =>
    rhythms[bar % rhythms.length].map(([beat, semitones, length, velocity]): Event => [
      bar * 4 + beat,
      root + semitones,
      length,
      velocity,
    ]),
  )
}

function audioBed(project: Project, track: Track, asset: string, sections: readonly Section[]) {
  track.clips = sections.map(({ label, start, harmony }, index) => {
    const length = seconds(harmony.length * 4, project.bpm)
    return {
      kind: 'audio',
      id: uid(),
      asset: 'demo/library/' + asset,
      name: label + ' · texture',
      start,
      offset: 0,
      seconds: length,
      gainDb: index === 2 ? 0 : -3,
      fades: index === 3 ? { high: { start: length - 1, end: length } } : undefined,
    }
  })
  project.loopScenes = [sections[1].label, sections[2].label].map((name, index) => ({
    id: uid(),
    name,
    pads: [{ trackId: track.id, clipId: track.clips[index + 1].id }],
  }))
}

const relay: Song = {
  name: 'Neon Relay',
  style: 'UK garage',
  bpm: 132,
  key: 'F minor',
  bars: 16,
  description: 'A swung two-step beat, rubbery sub and a chopped synth hook.',
}
const relayMain = [
  chord(29, 56, 60, 63, 67),
  chord(37, 53, 56, 60, 63),
  chord(32, 55, 60, 63, 70),
  chord(39, 53, 56, 61, 70),
]
const relayBridge = [
  chord(34, 53, 56, 60, 65),
  chord(37, 53, 56, 60, 63),
  chord(41, 55, 56, 60, 63),
  chord(36, 52, 58, 61, 68),
]
const relaySections: Section[] = [
  { label: 'Signal in', start: 0, harmony: relayMain },
  { label: 'Two-step', start: 16, harmony: relayMain },
  { label: 'Chop break', start: 32, harmony: relayBridge },
  { label: 'Final relay', start: 48, harmony: relayMain },
]

function neonRelay() {
  const project = makeSong(relay, relaySections)
  const kick = channel(project, 'Relay kick', 0.93, 0, 'circuit')
  const drums = channel(project, 'Two-step kit', 0.78, 0, 'warehouse')
  const bass = channel(project, 'Rubber sub', 0.72, 0, 'rubber-wire')
  const playingKeys = channel(project, 'Clav stabs', 0.72, -0.15, 'pocket-clav')
  const hook = channel(project, 'Vowel lead', 0.56, 0.17, 'air-vox')
  const texture = channel(project, 'Tape syllables', 0.52, 0.14)
  for (const [index, section] of relaySections.entries()) {
    const kicks: Event[] = []
    const hats: Event[] = []
    for (let bar = 0; bar < 4; bar++) {
      const at = bar * 4
      if (index !== 2 || bar > 1) {
        kicks.push([at, 36, 0.16, 0.9], [at + 2.5, 36, 0.16, 0.76])
        if (bar % 2) kicks.push([at + 1.75, 36, 0.15, 0.69])
      }
      hats.push([at + 1.015, 39, 0.15, 0.78], [at + 3.01, 38, 0.14, 0.77])
      for (const [tick, accent] of [0.5, 1.75, 2.25, 2.75, 3.5].entries())
        hats.push([at + accent, tick === 4 && bar % 2 ? 46 : 42, 0.11, 0.34 + (tick % 2) * 0.16])
      if (bar === 3) hats.push([at + 3.75, 37, 0.12, 0.48])
    }
    phrase(kick, section, kicks, 57)
    phrase(drums, section, hats, 61)
    phrase(
      playingKeys,
      section,
      keys(
        section,
        index === 2
          ? [
              [0.63, 0.61, 0.38],
              [2.83, 0.55, 0.42],
            ]
          : [
              [0.5, 0.44, 0.53],
              [1.72, 0.35, 0.39],
              [2.86, 0.48, 0.48],
            ],
        0.008,
      ),
      57,
    )
    if (index !== 0)
      phrase(
        bass,
        section,
        bassNotes(section, [
          [
            [0, 0, 0.66, 0.84],
            [1.25, 0, 0.48, 0.63],
            [2.49, 12, 0.38, 0.66],
            [3.03, 7, 0.69, 0.7],
          ],
          [
            [0.06, 0, 0.94, 0.85],
            [1.81, 0, 0.65, 0.67],
            [2.8, 0, 0.47, 0.75],
            [3.54, 7, 0.35, 0.56],
          ],
        ]),
        57,
      )
    if (index > 0)
      phrase(
        hook,
        section,
        index === 2
          ? [
              [0.74, 72, 0.63, 0.53],
              [4.53, 68, 0.51, 0.56],
              [6.23, 72, 0.72, 0.52],
              [9.07, 75, 0.47, 0.58],
              [10.72, 72, 0.49, 0.5],
              [14.4, 70, 0.9, 0.5],
            ]
          : [
              [0.77, 77, 0.37, 0.63],
              [1.52, 72, 0.51, 0.56],
              [2.77, 75, 0.38, 0.54],
              [4.61, 72, 0.44, 0.61],
              [5.68, 68, 0.42, 0.58],
              [7.22, 72, 0.33, 0.5],
              [8.75, 75, 0.42, 0.66],
              [9.52, 77, 0.36, 0.61],
              [10.76, 72, 0.62, 0.52],
              [12.56, 70, 0.46, 0.54],
              [14.18, 68, 0.45, 0.53],
              [15.12, 67, 0.54, 0.49],
            ],
        58,
      )
  }
  const pump = makeEffect('compressor')
  pump.sidechainTrackId = kick.id
  pump.params = { threshold: -24, ratio: 4, attack: 4, release: 110, makeup: 0 }
  bass.effects = [pump, stageRecipe('drive', { drive: 3, output: -2 }).create()]
  drums.effects = [eqRecipe([cut('highpass', 110), shelf('highshelf', 7200, -2)]).create()]
  playingKeys.effects = [stageRecipe('chorus', { rate: 0.6, depth: 2.1, mix: 21 }).create()]
  hook.effects = [stageRecipe('delay', { time: 341, feedback: 21, mix: 20 }).create()]
  texture.effects = [stageRecipe('filter', { highpass: 215, lowpass: 6200 }).create()]
  audioBed(project, texture, 'neon-relay', relaySections)
  return project
}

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
  const drums = channel(project, 'Late pocket', 0.69, 0, 'tape-kit')
  const bass = channel(project, 'Fingered upright', 0.88, 0, 'pizzicato-bass')
  const electricKeys = channel(project, 'Amber electric keys', 0.92, -0.15, 'reed-electric-keys')
  const melody = channel(project, 'Soft hammer', 0.82, 0.19, 'concert-upright')
  const pad = channel(project, 'Low strings', 0.28, -0.16, 'haze-strings')
  const texture = channel(project, 'Room grain', 0.64, 0)
  for (const [index, section] of amberSections.entries()) {
    const hits: Event[] = []
    for (let bar = 0; bar < 4; bar++) {
      if (index === 0 && bar < 2) continue
      const at = bar * 4
      hits.push(
        [at, 36, 0.16, 0.88],
        [at + 2.41, 36, 0.14, 0.71],
        [at + 1.036, 38, 0.16, 0.69],
        [at + 3.076, 38, 0.16, 0.73],
        [at + (bar % 2 ? 3.74 : 2.74), 38, 0.11, 0.29],
      )
      for (const beat of [0.48, 1.53, 2.02, 2.74, 3.53])
        hits.push([at + beat, 42, 0.1, 0.37 + (beat % 1) / 6])
    }
    phrase(drums, section, hits, 60)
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
  drums.effects = [stageRecipe('drive', { drive: 3, output: -1.5 }).create()]
  bass.effects = [eqRecipe([cut('highpass', 30), bell(250, -1.5)]).create()]
  electricKeys.effects = [
    stageRecipe('chorus', { rate: 0.34, depth: 3, mix: 21 }).create(),
    stageRecipe('reverb', { decay: 0.8, mix: 13 }).create(),
  ]
  melody.effects = [
    eqRecipe([cut('highpass', 150), shelf('highshelf', 2950, -3)]).create(),
    stageRecipe('reverb', { decay: 0.65, mix: 12 }).create(),
  ]
  texture.effects = [stageRecipe('width', { width: 116 }).create()]
  audioBed(project, texture, 'amber-hours', amberSections)
  return project
}

const pines: Song = {
  name: 'Over the Pines',
  style: 'Ambient folk',
  bpm: 96,
  key: 'G major',
  bars: 16,
  description: 'Fingerpicked chords, quiet keys and a wide, airy closing phrase.',
}
const pinesMain = [
  chord(43, 55, 59, 62, 67),
  chord(40, 52, 55, 59, 66),
  chord(36, 55, 59, 62, 64),
  chord(38, 54, 57, 62, 69),
]
const pinesBridge = [
  chord(36, 52, 55, 62, 67),
  chord(43, 55, 59, 62, 67),
  chord(45, 55, 60, 64, 69),
  chord(38, 54, 57, 62, 66),
]
const pinesSections: Section[] = [
  { label: 'First light', start: 0, harmony: pinesMain },
  { label: 'Footpath', start: 16, harmony: pinesMain },
  { label: 'Ridgeline', start: 32, harmony: pinesBridge },
  {
    label: 'Open sky',
    start: 48,
    harmony: [pinesMain[1], pinesMain[2], pinesMain[3], pinesMain[0]],
  },
]

function overThePines() {
  const project = makeSong(pines, pinesSections)
  const strings = channel(project, 'Picked nylon', 0.77, -0.16, 'nylon-reed')
  const piano = channel(project, 'Open upright', 0.81, 0.16, 'concert-upright')
  const cello = channel(project, 'Low bow', 0.47, -0.08, 'haze-strings')
  const percussion = channel(project, 'Soft steps', 0.48, 0, 'tape-kit')
  const air = channel(project, 'Air and wood', 0.74, 0)
  for (const [index, section] of pinesSections.entries()) {
    const picked = section.harmony.flatMap(({ root, notes }, bar) => {
      const order = index === 2 ? [0, 2, 3, 1, 2, 3] : [0, 1, 2, 3, 2, 1]
      const part = order.map((note, i): Event => [
        bar * 4 + [0, 0.52, 1.02, 1.55, 2.52, 3.08][i],
        notes[note],
        0.63,
        [0.65, 0.48, 0.56, 0.61, 0.52, 0.44][i],
      ])
      return [[bar * 4 + 0.018, root, 1.81, 0.6] as Event, ...part]
    })
    phrase(strings, section, picked)
    if (index > 0)
      phrase(
        cello,
        section,
        bassNotes(section, [
          [[0.19, 12, 3.47, 0.31]],
          [
            [0.3, 12, 2.88, 0.28],
            [3.32, 19, 0.55, 0.21],
          ],
        ]),
      )
    if (index === 1 || index === 3) {
      const steps = section.harmony.flatMap((_, bar): Event[] => [
        [bar * 4 + 0.035, 36, 0.12, 0.61],
        [bar * 4 + 2.14, 37, 0.1, 0.4],
        [bar * 4 + 3.55, 42, 0.08, 0.3],
      ])
      phrase(percussion, section, steps, 56)
    }
  }
  phrase(piano, pinesSections[0], [
    [4.72, 71, 1.18, 0.42],
    [6.28, 67, 1.31, 0.43],
    [9.38, 64, 1.67, 0.48],
    [12.71, 66, 0.62, 0.42],
    [14.24, 69, 1.11, 0.44],
  ])
  phrase(piano, pinesSections[2], [
    [0.38, 67, 0.91, 0.53],
    [1.64, 71, 1.01, 0.51],
    [3.05, 74, 0.72, 0.55],
    [5.22, 71, 1.45, 0.53],
    [8.4, 72, 0.67, 0.49],
    [9.54, 76, 0.82, 0.55],
    [11.06, 72, 0.61, 0.45],
    [13.04, 69, 1.41, 0.48],
    [15.22, 66, 0.58, 0.42],
  ])
  phrase(piano, pinesSections[3], [
    [0.58, 71, 0.92, 0.48],
    [2.14, 67, 1.24, 0.47],
    [5.13, 64, 1.48, 0.51],
    [8.88, 66, 0.76, 0.43],
    [10.3, 69, 0.89, 0.51],
    [12.11, 67, 2.94, 0.49],
  ])
  strings.effects = [
    eqRecipe([cut('highpass', 95), bell(440, -2), shelf('highshelf', 5000, -2)]).create(),
    stageRecipe('reverb', { decay: 0.76, mix: 13 }).create(),
  ]
  piano.effects = [stageRecipe('reverb', { decay: 1.15, mix: 18 }).create()]
  cello.effects = [stageRecipe('filter', { highpass: 120, lowpass: 2650 }).create()]
  air.effects = [stageRecipe('width', { width: 132 }).create()]
  audioBed(project, air, 'over-the-pines', pinesSections)
  return project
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
  { ...relay, create: neonRelay },
  { ...amber, create: amberHours },
  { ...pines, create: overThePines },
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
