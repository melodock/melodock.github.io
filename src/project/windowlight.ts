import { windowlightBpm, windowlightName } from './demo-info'
import { bell, cut, eqRecipe, shelf, stageRecipe } from './effect-recipes'
import { makeEffect } from './effects'
import type { InstrumentId } from './instruments'
import {
  makeTrack,
  midiClip,
  newProject,
  seconds,
  uid,
  type AudioClip,
  type Note,
  type Track,
} from './model'

const beatSeconds = seconds(1, windowlightBpm)
const kickAsset = 'demo/windowlight/kick'
const roomAsset = 'demo/windowlight/room'
const chopAsset = 'demo/windowlight/chords'
const key = 'F minor'
type Event = [beat: number, pitch: number, length: number, velocity: number]

const harmony = {
  f: { root: 41, voicing: [53, 56, 60, 63, 67] }, // Fm9
  d: { root: 37, voicing: [53, 56, 60, 63, 65] }, // D♭maj9
  a: { root: 36, voicing: [51, 55, 60, 68, 70] }, // A♭maj9/C
  c: { root: 36, voicing: [52, 58, 61, 63, 68] }, // C7♭9♯9♭13
  e: { root: 39, voicing: [53, 56, 61, 65, 72] }, // E♭13sus
  g: { root: 43, voicing: [53, 58, 61, 65, 70] }, // Gm7♭5
}
type Chord = keyof typeof harmony
type Passage = { name: string; start: number; chords: readonly Chord[] }
const passages: Passage[] = [
  { name: 'Rain in', start: 0, chords: ['f', 'd'] },
  { name: 'Pocket', start: 8, chords: ['f', 'd', 'a', 'c'] },
  { name: 'Window refrain', start: 24, chords: ['d', 'e', 'a', 'c'] },
  { name: 'Tape break', start: 40, chords: ['d', 'g'] },
  { name: 'Late reprise', start: 48, chords: ['f', 'd', 'a', 'c'] },
  { name: 'Last light', start: 64, chords: ['d', 'e', 'f', 'f'] },
]

function note(beat: number, pitch: number, length: number, velocity: number): Note {
  return { id: uid(), beat, pitch, length, velocity }
}

function phrase(name: string, start: number, length: number, events: Event[], swing?: number) {
  return {
    ...midiClip(start),
    name,
    length,
    notes: events.map(([beat, pitch, length, velocity]) => note(beat, pitch, length, velocity)),
    ...(swing === undefined ? {} : { swing }),
  }
}

function chordPart({ name, start, chords }: Passage) {
  const keys: Event[] = chords.flatMap((chord, bar): Event[] => {
    const downbeat = bar * 4
    const voicing = harmony[chord].voicing
    const final = start === 64 && bar === chords.length - 1
    const strikes = final
      ? [[0, 3.45, 0.49]]
      : [
          [0, 2.25, 0.53],
          [2.5, 1.17, 0.41],
        ]
    return strikes.flatMap(([beat, length, velocity]) =>
      voicing.map((pitch, voice): Event => [
        downbeat + beat + voice * (beat === 0 ? 0.022 : 0.012),
        pitch,
        length - voice * 0.035,
        velocity + voice * 0.028 - (bar % 2) * 0.03,
      ]),
    )
  })
  return phrase(name + ' · piano', start, chords.length * 4, keys, 58)
}

function bassPart({ name, start, chords }: Passage, variation = false) {
  const notes: Event[] = chords.flatMap((chord, bar): Event[] => {
    const { root } = harmony[chord]
    const downbeat = bar * 4
    const nextRoot = harmony[chords[(bar + 1) % chords.length]].root
    return [
      [downbeat + 0.055, root, 1.47, 0.78],
      [downbeat + 1.75, root + (bar % 2 ? 7 : 0), 0.52, 0.61],
      [downbeat + 2.5, root + (variation && bar % 2 === 0 ? 12 : 0), 0.73, 0.7],
      [downbeat + 3.5, nextRoot + (bar % 2 ? 0 : 2), 0.32, 0.53],
    ]
  })
  return phrase(name + ' · bass', start, chords.length * 4, notes, 58)
}

// The piano leaves room between the pickup, falling third and held note.
const theme: Event[] = [
  [0.66, 72, 0.64, 0.52],
  [1.56, 68, 0.86, 0.46],
  [2.84, 70, 0.75, 0.45],
  [4.37, 65, 1.16, 0.47],
  [6.17, 68, 0.91, 0.49],
  [8.51, 75, 1.22, 0.51],
  [10.53, 72, 0.63, 0.42],
  [11.37, 70, 0.43, 0.36],
  [12.73, 68, 0.71, 0.43],
  [14.13, 64, 1.15, 0.39],
]
const refrain: Event[] = [
  [0.45, 68, 0.73, 0.49],
  [1.51, 72, 1.59, 0.51],
  [4.61, 70, 0.71, 0.45],
  [6.01, 65, 1.17, 0.43],
  [8.67, 67, 0.67, 0.46],
  [9.53, 70, 0.64, 0.46],
  [10.55, 72, 1.17, 0.52],
  [13.31, 73, 0.67, 0.44],
  [14.48, 70, 1.19, 0.4],
]

function drums(name: string, start: number, length: number, fill = false) {
  const hits: Event[] = []
  for (let bar = 0; bar < length / 4; bar++) {
    const downbeat = bar * 4
    hits.push(
      [downbeat + 1.021, 38, 0.16, 0.81 - (bar % 2) * 0.07],
      [downbeat + 3.035, 38, 0.17, 0.86 - (bar % 3) * 0.05],
      [downbeat + (bar % 2 ? 3.75 : 2.75), 38, 0.11, bar % 2 ? 0.24 : 0.31],
    )
    ;[0.24, 0.46, 0.23, 0.55, 0.27, 0.42, 0.23, 0.5].forEach((velocity, step) => {
      if (bar % 2 === 0 && step === 6) return
      hits.push([downbeat + step / 2, step === 7 && bar % 2 ? 46 : 42, 0.09, velocity])
    })
    if (fill && bar === length / 4 - 1) {
      hits.push([downbeat + 2.5, 37, 0.1, 0.35], [downbeat + 3.25, 39, 0.14, 0.34])
    }
  }
  return phrase(name, start, length, hits, 62)
}

function audio(
  asset: string,
  name: string,
  start: number,
  offset: number,
  length: number,
  edits: Partial<AudioClip> = {},
): AudioClip {
  return {
    kind: 'audio',
    id: uid(),
    asset,
    name,
    start,
    offset: offset * beatSeconds,
    seconds: length * beatSeconds,
    ...edits,
  }
}

function instrument(name: string, id: InstrumentId, index: number, gain: number, pan = 0): Track {
  return { ...makeTrack('midi', name, index), instrument: id, gain, pan }
}

export function windowlight() {
  const project = newProject()
  project.name = windowlightName
  project.bpm = windowlightBpm
  project.musicalKey = key
  project.master = 0.93
  project.markers = passages.map(({ name, start }) => ({ id: uid(), name, beat: start }))
  project.loop = { start: 8, end: 24, enabled: false }

  const kick = { ...makeTrack('audio', 'Soft kick', 0), gain: 0.9 }
  kick.clips = [
    audio(kickAsset, 'Pocket thump', 8, 0, 16),
    audio(kickAsset, 'Refrain thump', 24, 0, 16, { gainDb: -0.5 }),
    audio(kickAsset, 'Back in', 48, 0, 16),
    audio(kickAsset, 'Last downbeat', 64, 0, 4, { gainDb: -2 }),
  ]
  kick.effects = [eqRecipe([cut('highpass', 28, 24), bell(220, -1.5, 1.15)]).create()]

  const kit = instrument('Tape drums', 'tape-kit', 1, 0.78)
  kit.clips = [
    drums('Swung backbeat', 8, 16, true),
    drums('Loose hats', 24, 16),
    drums('Backbeat variations', 48, 16, true),
    drums('Last brush', 64, 4),
  ]
  kit.effects = [
    eqRecipe([cut('highpass', 115), shelf('highshelf', 7200, -2)]).create(),
    stageRecipe('drive', { drive: 2.5, output: -1.5 }).create(),
    stageRecipe('reverb', { decay: 0.45, mix: 9 }).create(),
  ]

  const bass = instrument('Upright bass', 'pizzicato-bass', 2, 0.92)
  bass.clips = [
    bassPart(passages[1]),
    bassPart(passages[2], true),
    bassPart(passages[4], true),
    phrase('Bass resolves', 64, 12, [
      [0.08, 37, 2.8, 0.66],
      [4.1, 39, 2.7, 0.61],
      [8, 41, 2.3, 0.59],
    ]),
  ]
  const ducking = makeEffect('compressor')
  ducking.sidechainTrackId = kick.id
  ducking.params = { threshold: -20, ratio: 3, attack: 5, release: 125, makeup: 0 }
  bass.effects = [
    eqRecipe([cut('highpass', 34, 24), bell(250, -1.5), shelf('highshelf', 2400, -2)]).create(),
    ducking,
    stageRecipe('drive', { drive: 2.5, output: -1.5 }).create(),
  ]

  const piano = instrument('Tape piano', 'tape-keys', 3, 1.08, -0.12)
  piano.clips = passages.map(chordPart)
  piano.effects = [
    eqRecipe([cut('highpass', 92), bell(310, -1.7, 1.15), shelf('highshelf', 3500, -1)]).create(),
    stageRecipe('chorus', { rate: 0.29, depth: 2.3, mix: 23 }).create(),
    stageRecipe('reverb', { decay: 0.85, mix: 16 }).create(),
  ]

  const lead = instrument('Soft upright', 'concert-upright', 4, 0.9, 0.14)
  lead.clips = [
    phrase('First drops', 2, 6, [
      [0.32, 72, 0.65, 0.46],
      [1.2, 68, 1.22, 0.43],
      [3.02, 65, 0.77, 0.4],
      [4.14, 68, 1.23, 0.42],
    ]),
    phrase('Window theme', 8, 16, theme),
    phrase('Piano refrain', 24, 16, refrain),
    phrase('Falling light', 48, 16, [
      ...theme.slice(0, 6),
      [10.23, 72, 0.78, 0.45],
      [12.46, 70, 0.77, 0.44],
      [13.84, 68, 0.57, 0.42],
      [14.67, 64, 0.83, 0.38],
    ]),
    phrase('Piano goodnight', 64, 15, [
      [1.2, 72, 1.28, 0.45],
      [3.17, 68, 0.66, 0.38],
      [5.43, 70, 0.82, 0.42],
      [7.08, 67, 0.73, 0.37],
      [8.79, 68, 0.78, 0.41],
      [10.42, 65, 1.86, 0.38],
    ]),
  ]
  lead.effects = [
    eqRecipe([
      cut('highpass', 145),
      bell(540, -1.2, 0.95),
      shelf('highshelf', 1950, -3.8),
    ]).create(),
    stageRecipe('reverb', { decay: 0.65, mix: 10 }).create(),
  ]

  const strings = instrument('Soft strings', 'haze-strings', 5, 0.22, -0.17)
  strings.clips = [
    phrase('Air under the refrain', 24, 16, [
      [0.62, 56, 3.05, 0.3],
      [0.8, 63, 2.81, 0.23],
      [4.1, 58, 3.63, 0.26],
      [4.28, 61, 3.34, 0.24],
      [8.17, 55, 3.56, 0.28],
      [8.34, 63, 3.32, 0.24],
      [12.21, 58, 3.19, 0.25],
      [12.4, 64, 2.72, 0.2],
    ]),
    phrase('Soft return', 51, 13, [
      [0.12, 63, 3.3, 0.22],
      [1.1, 56, 3.15, 0.23],
      [5.15, 55, 3.29, 0.25],
      [5.43, 63, 2.94, 0.21],
      [9.16, 58, 2.78, 0.22],
      [9.33, 64, 2.55, 0.18],
    ]),
  ]
  strings.effects = [
    eqRecipe([
      cut('highpass', 235, 24),
      cut('lowpass', 2400),
      shelf('highshelf', 1100, -2.2),
    ]).create(),
    stageRecipe('reverb', { decay: 0.95, mix: 12 }).create(),
  ]

  const chops = { ...makeTrack('audio', 'Tape chops', 6), gain: 0.53, pan: -0.22 }
  chops.clips = [
    audio(chopAsset, 'Pressed chords', 0, 0, 8, { sourceKey: key, gainDb: -1 }),
    audio(chopAsset, 'Four chords on tape', 8, 0, 16, { sourceKey: key, gainDb: -6 }),
    audio(chopAsset, 'Backspin to refrain', 23.2, 14, 0.8, {
      sourceKey: key,
      reversed: true,
      pitchSemitones: 12,
      gainDb: -5,
    }),
    audio(chopAsset, 'Needle drop', 40, 4, 4, { sourceKey: key }),
    audio(chopAsset, 'Reverse into the pocket', 46, 0, 2, {
      sourceKey: key,
      reversed: true,
      pitchSemitones: -12,
      fades: { low: { start: 0, end: 0.35 }, high: { start: 0.95, end: 2 * beatSeconds } },
    }),
    audio(chopAsset, 'Late tape', 48, 0, 16, { sourceKey: key, gainDb: -7 }),
  ]
  chops.effects = [
    stageRecipe('filter', { highpass: 150, lowpass: 4900 }).create(),
    stageRecipe('width', { width: 135 }).create(),
  ]

  const sampler = instrument('Chop pads', 'sampler', 7, 0.47, 0.24)
  sampler.samplePads = [
    {
      pitch: 36,
      name: 'Fm chord',
      asset: chopAsset,
      offset: 0,
      seconds: 0.65,
      gainDb: -1,
      tuneCents: -8,
    },
    {
      pitch: 38,
      name: 'D♭ chord',
      asset: chopAsset,
      offset: 4 * beatSeconds,
      seconds: 0.53,
      gainDb: -2,
      tuneSemitones: 12,
    },
  ]
  sampler.clips = [
    phrase(
      'Resampled chords',
      40,
      8,
      [
        [0.1, 38, 0.25, 0.68],
        [2.75, 38, 0.25, 0.5],
        [6.25, 36, 0.25, 0.62],
      ],
      59,
    ),
    phrase(
      'Chop replies',
      49,
      15,
      [
        [1.48, 36, 0.25, 0.71],
        [3.45, 38, 0.25, 0.61],
        [7.45, 38, 0.25, 0.57],
        [11.61, 36, 0.25, 0.58],
        [14.32, 36, 0.25, 0.5],
      ],
      59,
    ),
  ]
  sampler.effects = [stageRecipe('delay', { time: 225, feedback: 19, mix: 24 }).create()]

  const room = { ...makeTrack('audio', 'Window room', 8), gain: 0.61 }
  room.clips = [
    audio(roomAsset, 'Crackle and rain', 0, 0, 16, { fades: { low: { start: 0, end: 1.15 } } }),
    audio(roomAsset, 'Tape floor', 16, 0, 16, { gainDb: -3 }),
    audio(roomAsset, 'Rain outside', 32, 0, 16, { gainDb: -2 }),
    audio(roomAsset, 'Tape floor', 48, 0, 16, { gainDb: -3 }),
    audio(roomAsset, 'Fade to the window', 64, 0, 16, {
      fades: { high: { start: 8.8, end: 16 * beatSeconds } },
    }),
  ]
  room.effects = [stageRecipe('width', { width: 122 }).create()]

  project.tracks = [kick, kit, bass, piano, lead, strings, chops, sampler, room]
  const pad = (track: Track, index: number) => ({
    trackId: track.id,
    clipId: track.clips[index].id,
  })
  project.loopScenes = [
    { id: uid(), name: 'Rain in', pads: [pad(chops, 0), pad(room, 0)] },
    { id: uid(), name: 'Pocket', pads: [pad(kick, 0), pad(chops, 1), pad(room, 1)] },
    { id: uid(), name: 'Tape break', pads: [pad(chops, 3), pad(room, 2)] },
  ]
  return project
}
