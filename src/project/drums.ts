import { uid, type MidiClip, type Note } from './model'

export const drumPads = [
  { name: 'Kick', pitch: 36, key: 'A', seconds: 0.36 },
  { name: 'Snare', pitch: 38, key: 'S', seconds: 0.24 },
  { name: 'Clap', pitch: 39, key: 'D', seconds: 0.22 },
  { name: 'Closed hat', pitch: 42, key: 'F', seconds: 0.092 },
  { name: 'Open hat', pitch: 46, key: 'G', seconds: 0.45 },
  { name: 'Tom', pitch: 45, key: 'H', seconds: 0.37 },
  { name: 'Crash', pitch: 49, key: 'J', seconds: 0.85 },
  { name: 'Ride', pitch: 51, key: 'K', seconds: 0.74 },
] as const

export type DrumPad = (typeof drumPads)[number]
export type GeneratedDrumKit = 'circuit' | 'warehouse' | 'tape-kit' | 'trap-kit'
export type DrumKit = GeneratedDrumKit | 'garage-kit'

const aliases: Readonly<Record<number, DrumPad['pitch']>> = {
  35: 36,
  37: 38,
  40: 38,
  41: 45,
  43: 45,
  44: 42,
  47: 45,
  48: 45,
  50: 45,
  52: 49,
  53: 51,
  55: 49,
  57: 49,
  59: 51,
}
export function drumPadFor(pitch: number) {
  return drumPads.find((pad) => pad.pitch === (aliases[pitch] ?? pitch))
}

export const stepsPerBar = 16
export const beatsPerStep = 0.25

export function drumSteps(clip: MidiClip, bar: number) {
  const cells = new Map<number, Note[]>()
  for (const note of clip.notes) {
    const step = Math.floor((note.beat - bar * 4 + 1e-10) / beatsPerStep)
    if (step < 0 || step >= stepsPerBar) continue
    const pad = drumPadFor(note.pitch)
    if (!pad) continue
    const key = pad.pitch * stepsPerBar + step
    const hits = cells.get(key)
    if (hits) hits.push(note)
    else cells.set(key, [note])
  }
  return cells
}

export function editDrumStep(
  clip: MidiClip,
  hits: Note[],
  pitch: number,
  beat: number,
  velocity: number,
  velocityMode: boolean,
) {
  if (hits.length) {
    const ids = new Set(hits.map((hit) => hit.id))
    return velocityMode
      ? clip.notes.map((note) => (ids.has(note.id) ? { ...note, velocity } : note))
      : clip.notes.filter((note) => !ids.has(note.id))
  }
  return [
    ...clip.notes,
    { id: uid(), pitch, beat, length: Math.min(beatsPerStep, clip.length - beat), velocity },
  ]
}

export type DrumHit = Omit<Note, 'id'>

function hits(pitch: DrumPad['pitch'], velocity: number, ...steps: number[]): DrumHit[] {
  return steps.map((step) => ({
    pitch,
    beat: (step - 1) * beatsPerStep,
    length: beatsPerStep,
    velocity: velocity / 127,
  }))
}

export const drumGrooves = [
  {
    name: 'Four on the Floor',
    description: 'Quarter-note kick, backbeat clap and open offbeat hats',
    hits: [
      ...hits(36, 106, 1, 5, 9, 13),
      ...hits(39, 83, 5, 13),
      ...hits(46, 69, 3, 7, 11, 15),
      ...hits(42, 41, 2, 6, 10, 14),
    ],
  },
  {
    name: 'Half Time',
    description: 'A spacious third-beat snare with a rolling hi-hat',
    hits: [
      ...hits(36, 112, 1, 7, 11),
      ...hits(38, 106, 9),
      ...hits(42, 71, 1, 5, 9, 13),
      ...hits(42, 43, 3, 6, 7, 11, 14, 16),
      ...hits(45, 59, 16),
    ],
  },
  {
    name: 'Broken Beat',
    description: 'Syncopated kicks and ghost notes around the backbeat',
    hits: [
      ...hits(36, 109, 1, 4, 7, 11, 15),
      ...hits(38, 98, 5, 13),
      ...hits(38, 40, 8, 12),
      ...hits(42, 71, 1, 3, 5, 7, 9, 11, 13, 15),
      ...hits(46, 54, 16),
    ],
  },
  {
    name: 'Ride Pocket',
    description: 'Light ride accents with a kick and snare pocket',
    hits: [
      ...hits(36, 102, 1, 8, 10),
      ...hits(38, 91, 5, 13),
      ...hits(51, 77, 1, 5, 9, 13),
      ...hits(51, 47, 3, 7, 11, 15),
      ...hits(39, 48, 16),
    ],
  },
] as const

export function copyDrumBar(clip: MidiClip, bar: number): DrumHit[] {
  const first = bar * 4
  return clip.notes
    .filter((note) => note.beat >= first && note.beat < first + 4)
    .map(({ beat, length, pitch, velocity }) => ({
      beat: beat - first,
      length: Math.min(length, first + 4 - beat),
      pitch,
      velocity,
    }))
}

export function replaceDrumBar(clip: MidiClip, bar: number, hits: readonly DrumHit[]) {
  const first = bar * 4
  const end = Math.min(first + 4, clip.length)
  const notes = clip.notes.filter((note) => note.beat < first || note.beat >= end)
  for (const hit of hits) {
    const beat = first + hit.beat
    if (beat < end)
      notes.push({ ...hit, beat, length: Math.min(hit.length, end - beat), id: uid() })
  }
  return notes
}
