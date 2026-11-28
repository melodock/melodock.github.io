import { makeEffect, type EffectKind } from './effects'
import { isSampledInstrument, type InstrumentId } from './instruments'
import { makeTrack, midiClip, newProject, uid, type Note, type Project } from './model'

// Each starter has two two-bar phrases in the studio's current 4/4 grid.
export const starterBeats = 16
const bars = [0, 1, 2, 3] as const
type DraftNote = Omit<Note, 'id'>
type Part = {
  name: string
  instrument: InstrumentId
  gain: number
  notes: DraftNote[]
  pan?: number
  swing?: number
  effect?: EffectKind
}

type Starter = {
  name: string
  style: string
  bpm: number
  key: string
  description: string
  parts: Part[]
}

type Voicing = readonly number[]
type FourBars<Value> = readonly [Value, Value, Value, Value]
type ChordEvent = [beat: number, length: number, velocity: number]
type MelodyEvent = [beat: number, semitones: number, length: number, velocity: number]
type DrumEvent = [pitch: number, velocity: number, ...beats: number[]]

function note(beat: number, pitch: number, length: number, velocity: number): DraftNote {
  return { beat, pitch, length, velocity }
}

function chords(voicings: FourBars<Voicing>, events: ChordEvent[]) {
  return bars.flatMap((bar) =>
    events.flatMap(([beat, length, velocity]) =>
      voicings[bar].map((pitch) => note(bar * 4 + beat, pitch, length, velocity)),
    ),
  )
}

function riff(roots: FourBars<number>, opening: MelodyEvent[], variation = opening) {
  return bars.flatMap((bar) =>
    (bar < 2 ? opening : variation).map(([beat, semitones, length, velocity]) =>
      note(bar * 4 + beat, roots[bar] + semitones, length, velocity),
    ),
  )
}

function drums(opening: DrumEvent[], fill: DrumEvent[]) {
  return bars.flatMap((bar) =>
    (bar === 3 ? [...opening, ...fill] : opening).flatMap(([pitch, velocity, ...beats]) =>
      beats.map((beat) => note(bar * 4 + beat, pitch, 0.125, velocity)),
    ),
  )
}

export const projectStarters: readonly Starter[] = [
  {
    name: 'Midnight Tape',
    style: 'Lo-fi',
    bpm: 78,
    key: 'D minor',
    description: 'Swung tape drums, mellow ninth chords and a thumb-piano motif.',
    parts: [
      {
        name: 'Tape break',
        instrument: 'tape-kit',
        gain: 0.82,
        swing: 62,
        notes: drums(
          [
            [36, 0.91, 0, 1.75, 2.75],
            [38, 0.76, 1, 3],
            [38, 0.34, 2.25],
            [42, 0.46, 0, 0.75, 1.5, 2, 2.75, 3.5],
          ],
          [[46, 0.43, 3.75]],
        ),
      },
      {
        name: 'Soft keys',
        instrument: 'tape-keys',
        gain: 0.68,
        pan: -0.1,
        notes: chords(
          [
            [53, 57, 60, 64],
            [53, 57, 60, 65],
            [52, 55, 57, 62],
            [52, 55, 58, 62],
          ],
          [
            [0, 2.5, 0.55],
            [2.75, 1.05, 0.43],
          ],
        ),
      },
      {
        name: 'Warm bass',
        instrument: 'underpass-sub',
        gain: 0.74,
        notes: riff(
          [38, 34, 43, 45],
          [
            [0, 0, 1.65, 0.75],
            [2.5, 0, 0.75, 0.62],
          ],
          [
            [0, 0, 1.3, 0.77],
            [1.75, 0, 0.65, 0.64],
            [3, 7, 0.6, 0.54],
          ],
        ),
      },
      {
        name: 'Thumb piano',
        instrument: 'wooden-tines',
        gain: 0.57,
        pan: 0.22,
        notes: riff(
          [69, 65, 67, 64],
          [
            [2, 0, 0.5, 0.61],
            [3.25, 3, 0.46, 0.56],
          ],
          [
            [0.5, 0, 0.5, 0.61],
            [1.75, 5, 0.46, 0.54],
            [3, 3, 0.75, 0.6],
          ],
        ),
      },
    ],
  },
  {
    name: 'Glass Signal',
    style: 'Trap',
    bpm: 144,
    key: 'F minor',
    description: 'Tuned 808 bass, half-time claps, fast hats and a dry bell hook.',
    parts: [
      {
        name: 'Trap drums',
        instrument: 'trap-kit',
        gain: 0.73,
        notes: drums(
          [
            [36, 0.91, 0, 1.5, 2.75],
            [39, 0.82, 2],
            [42, 0.67, 0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5],
            [42, 0.43, 1.75, 3.125, 3.25, 3.375],
          ],
          [[42, 0.52, 3.625, 3.75, 3.875]],
        ),
      },
      {
        name: '808 bass',
        instrument: 'deep-808',
        gain: 0.7,
        notes: riff(
          [29, 37, 32, 39],
          [
            [0, 0, 1.25, 0.89],
            [1.5, 0, 0.8, 0.77],
            [2.75, 0, 1.12, 0.84],
          ],
          [
            [0, 0, 1.25, 0.89],
            [1.5, 12, 0.55, 0.7],
            [2.75, 0, 0.62, 0.84],
            [3.5, 0, 0.375, 0.68],
          ],
        ),
      },
      {
        name: 'Glass bells',
        instrument: 'silver-bell',
        gain: 0.72,
        pan: 0.14,
        notes: riff(
          [72, 68, 72, 67],
          [
            [0.5, 0, 0.75, 0.56],
            [1.75, 5, 0.375, 0.62],
            [3, 0, 0.7, 0.48],
          ],
          [
            [0.5, 0, 0.75, 0.56],
            [1.5, 3, 0.75, 0.58],
            [3.25, 0, 0.72, 0.51],
          ],
        ),
      },
    ],
  },
  {
    name: 'Pressure Drop',
    style: 'Dubstep',
    bpm: 140,
    key: 'E minor',
    description: 'Half-time warehouse drums and an exchange between wobble and growl basses.',
    parts: [
      {
        name: 'Half-time drums',
        instrument: 'warehouse',
        gain: 0.72,
        notes: drums(
          [
            [36, 0.94, 0, 2.875],
            [38, 0.94, 2],
            [42, 0.55, 0.5, 1.5, 2.5, 3.5],
            [46, 0.47, 1.75],
          ],
          [[45, 0.72, 3.25, 3.75]],
        ),
      },
      {
        name: 'Wobble bass',
        instrument: 'pressure-wobble',
        gain: 0.59,
        notes: riff(
          [40, 40, 36, 38],
          [
            [0, 0, 1.25, 0.88],
            [2.5, 0, 0.62, 0.78],
          ],
          [
            [0, 0, 1.5, 0.88],
            [2.5, 7, 0.62, 0.75],
          ],
        ),
      },
      {
        name: 'Growl answer',
        instrument: 'aftershock-growl',
        gain: 0.53,
        pan: 0.08,
        notes: riff(
          [40, 40, 36, 38],
          [
            [1.5, 7, 0.46, 0.72],
            [3.25, 12, 0.5, 0.74],
          ],
          [
            [1.625, 0, 0.33, 0.77],
            [3.1875, 12, 0.32, 0.76],
            [3.625, 7, 0.31, 0.79],
          ],
        ),
      },
      {
        name: 'High signal',
        instrument: 'neon-stack',
        gain: 0.52,
        pan: -0.2,
        notes: riff(
          [76, 76, 72, 74],
          [
            [0, 0, 0.125, 0.48],
            [2, -5, 0.25, 0.52],
          ],
        ),
      },
    ],
  },
  {
    name: 'After Hours',
    style: 'Soul / R&B',
    bpm: 92,
    key: 'A minor',
    description: 'Electric piano voicings, fingered bass, live drums and a tenor sax answer.',
    parts: [
      {
        name: 'Room drums',
        instrument: 'garage-kit',
        gain: 0.8,
        swing: 56,
        notes: drums(
          [
            [36, 0.91, 0, 1.75, 2.5],
            [38, 0.78, 1, 3],
            [38, 0.39, 2.75],
            [42, 0.61, 0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5],
          ],
          [[51, 0.74, 3.75]],
        ),
      },
      {
        name: 'FM keys',
        instrument: 'fm-stage-keys',
        gain: 0.65,
        pan: -0.15,
        notes: chords(
          [
            [55, 59, 60, 64],
            [53, 57, 60, 64],
            [53, 57, 60, 64],
            [56, 62, 65, 67],
          ],
          [
            [0, 1.45, 0.64],
            [1.75, 1, 0.52],
            [3.25, 0.64, 0.46],
          ],
        ),
      },
      {
        name: 'Finger bass',
        instrument: 'finger-electric-bass',
        gain: 0.66,
        notes: riff(
          [33, 38, 41, 40],
          [
            [0, 0, 0.88, 0.74],
            [1.5, 0, 0.38, 0.62],
            [2.25, 7, 0.63, 0.72],
            [3.375, 0, 0.45, 0.69],
          ],
        ),
      },
      {
        name: 'Tenor answer',
        instrument: 'tenor-sax',
        gain: 0.6,
        pan: 0.24,
        notes: riff(
          [64, 65, 64, 62],
          [
            [2.5, 0, 0.68, 0.62],
            [3.375, -2, 0.55, 0.59],
          ],
          [
            [0.75, 3, 0.5, 0.67],
            [1.5, 0, 1.25, 0.58],
            [3.25, -2, 0.67, 0.72],
          ],
        ),
      },
    ],
  },
  {
    name: 'Side Street',
    style: 'Hip-hop',
    bpm: 94,
    key: 'C minor',
    description: 'Syncopated break hats, clipped clav stabs and a picked-style bass pocket.',
    parts: [
      {
        name: 'Dusty backbeat',
        instrument: 'tape-kit',
        gain: 0.84,
        swing: 59,
        notes: drums(
          [
            [36, 0.93, 0, 0.75, 2.5],
            [38, 0.87, 1, 3],
            [38, 0.38, 1.75, 3.75],
            [42, 0.52, 0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5],
          ],
          [[46, 0.6, 2.875]],
        ),
      },
      {
        name: 'Bass pocket',
        instrument: 'rubber-wire',
        gain: 0.71,
        notes: riff(
          [36, 39, 32, 43],
          [
            [0, 0, 0.6, 0.85],
            [0.75, 0, 0.44, 0.68],
            [2.5, 0, 1, 0.75],
          ],
          [
            [0, 0, 0.55, 0.83],
            [0.75, 7, 0.3, 0.7],
            [2.5, 0, 0.6, 0.75],
            [3.375, 5, 0.38, 0.62],
          ],
        ),
      },
      {
        name: 'Clav chops',
        instrument: 'pocket-clav',
        gain: 0.61,
        pan: 0.14,
        notes: chords(
          [
            [55, 58, 63],
            [55, 58, 62],
            [55, 60, 63],
            [53, 59, 63],
          ],
          [
            [0.5, 0.35, 0.57],
            [1.625, 0.3, 0.64],
            [2.875, 0.4, 0.53],
          ],
        ),
      },
    ],
  },
  {
    name: 'Daylight Hook',
    style: 'Pop',
    bpm: 116,
    key: 'G major',
    description: 'A bright four-chord loop with kick and claps, glass plucks and a synth hook.',
    parts: [
      {
        name: 'Pop drums',
        instrument: 'circuit',
        gain: 0.75,
        notes: drums(
          [
            [36, 0.88, 0, 1.5, 2, 3.25],
            [39, 0.79, 1, 3],
            [42, 0.56, 0.5, 1.5, 2.5, 3.5],
          ],
          [[46, 0.58, 3.75]],
        ),
      },
      {
        name: 'Analog bass',
        instrument: 'voltage-bass',
        gain: 0.58,
        notes: riff(
          [43, 38, 40, 36],
          [
            [0, 0, 1.42, 0.74],
            [2, 0, 0.85, 0.72],
            [3.25, 12, 0.6, 0.65],
          ],
        ),
      },
      {
        name: 'Glass chords',
        instrument: 'sugar-pluck',
        gain: 0.65,
        pan: -0.19,
        notes: chords(
          [
            [59, 62, 67],
            [57, 62, 66],
            [59, 64, 67],
            [60, 64, 67],
          ],
          [
            [0, 0.82, 0.55],
            [1.5, 0.42, 0.51],
            [2.5, 0.55, 0.58],
            [3.5, 0.38, 0.47],
          ],
        ),
      },
      {
        name: 'Topline',
        instrument: 'neon-stack',
        gain: 0.59,
        pan: 0.13,
        notes: riff(
          [74, 69, 71, 72],
          [
            [0.75, 0, 0.65, 0.57],
            [2, 0, 0.45, 0.64],
            [2.5, 2, 1.2, 0.6],
          ],
          [
            [0.75, 0, 0.6, 0.59],
            [1.5, 4, 0.48, 0.65],
            [2.5, 2, 1.2, 0.6],
          ],
        ),
      },
    ],
  },
  {
    name: 'Garage Run',
    style: 'Rock',
    bpm: 124,
    key: 'E minor',
    description: 'Acoustic drums, picked bass and a saturated electric power-chord riff.',
    parts: [
      {
        name: 'Garage drums',
        instrument: 'garage-kit',
        gain: 0.83,
        notes: drums(
          [
            [36, 0.92, 0, 2, 2.5],
            [38, 0.86, 1, 3],
            [42, 0.64, 0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5],
          ],
          [
            [45, 0.77, 3.25, 3.75],
            [49, 0.76, 0],
          ],
        ),
      },
      {
        name: 'Picked bass',
        instrument: 'picked-electric-bass',
        gain: 0.67,
        notes: riff(
          [40, 40, 36, 38],
          [
            [0, 0, 0.46, 0.86],
            [0.5, 0, 0.42, 0.69],
            [1, 0, 0.78, 0.81],
            [2, 0, 0.42, 0.85],
            [2.5, 7, 0.42, 0.75],
            [3, 12, 0.85, 0.75],
          ],
        ),
      },
      {
        name: 'Rhythm guitar',
        instrument: 'clean-electric-guitar',
        gain: 0.59,
        pan: -0.2,
        effect: 'drive',
        notes: chords(
          [
            [52, 59, 64],
            [52, 59, 64],
            [48, 55, 60],
            [50, 57, 62],
          ],
          [
            [0, 0.41, 0.68],
            [0.5, 0.41, 0.57],
            [1, 0.85, 0.68],
            [2, 0.38, 0.66],
            [2.5, 0.4, 0.6],
            [3, 0.85, 0.68],
          ],
        ),
      },
      {
        name: 'Organ accents',
        instrument: 'station-organ',
        gain: 0.41,
        pan: 0.23,
        notes: riff(
          [64, 67, 67, 69],
          [
            [1.5, 0, 0.36, 0.55],
            [3.5, 0, 0.35, 0.58],
          ],
          [
            [0.5, 0, 0.36, 0.55],
            [1.5, 0, 0.36, 0.55],
            [3.5, -2, 0.38, 0.58],
          ],
        ),
      },
    ],
  },
  {
    name: 'Cedar Trail',
    style: 'Folk',
    bpm: 104,
    key: 'G major',
    description: 'Steel-string arpeggios with upright bass and a bowed violin melody.',
    parts: [
      {
        name: 'Steel strings',
        instrument: 'acoustic-steel',
        gain: 0.66,
        pan: -0.18,
        notes: bars.flatMap((bar) => {
          const strings = [
            [43, 55, 59, 62],
            [47, 54, 59, 62],
            [40, 52, 55, 59],
            [48, 55, 60, 64],
          ][bar]
          return [0, 1, 2, 3, 0, 2, 1, 3].map((string, step) =>
            note(
              bar * 4 + step * 0.5,
              strings[string],
              Math.min(1.05, 4 - step * 0.5),
              string === 0 ? 0.72 : 0.52,
            ),
          )
        }),
      },
      {
        name: 'Upright bass',
        instrument: 'pizzicato-bass',
        gain: 0.63,
        notes: riff(
          [43, 47, 40, 48],
          [
            [0, 0, 1.45, 0.66],
            [2.5, 0, 1.08, 0.56],
          ],
          [
            [0, 0, 1.45, 0.66],
            [2.5, 7, 0.65, 0.55],
            [3.375, 0, 0.48, 0.57],
          ],
        ),
      },
      {
        name: 'Fiddle melody',
        instrument: 'solo-violin',
        gain: 0.57,
        pan: 0.24,
        notes: riff(
          [74, 74, 71, 72],
          [
            [1, 0, 1.1, 0.6],
            [2.5, -3, 0.58, 0.58],
            [3.25, -5, 0.75, 0.56],
          ],
          [
            [0.5, 0, 1.1, 0.62],
            [1.875, 2, 0.55, 0.64],
            [2.5, 0, 0.55, 0.58],
            [3.25, -5, 0.75, 0.55],
          ],
        ),
      },
    ],
  },
]

export function starterUsesRecordings(starter: Starter) {
  return starter.parts.some((part) => isSampledInstrument(part.instrument))
}

export function makeStarterProject(starter: Starter): Project {
  const project = newProject()
  const phraseLength = starterBeats / 2
  project.name = starter.name
  project.bpm = starter.bpm
  project.markers = [
    { id: uid(), name: 'Opening', beat: 0 },
    { id: uid(), name: 'Variation', beat: phraseLength },
  ]
  project.tracks = starter.parts.map((part, index) => {
    const track = makeTrack('midi', part.name, index)
    track.instrument = part.instrument
    track.gain = part.gain
    track.pan = part.pan ?? 0
    if (part.effect) track.effects = [makeEffect(part.effect)]
    track.clips = [0, phraseLength].map((start) => {
      const clip = midiClip(start, part.instrument)
      clip.name = `${part.name} · ${start === 0 ? 'A' : 'B'}`
      clip.length = phraseLength
      if (part.swing !== undefined) clip.swing = part.swing
      clip.notes = part.notes
        .filter((event) => event.beat >= start && event.beat < start + clip.length)
        .map((event) => ({ ...event, id: uid(), beat: event.beat - start }))
      return clip
    })
    return track
  })
  return project
}
