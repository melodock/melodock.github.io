import type { DrumKit } from './drums'
import { genreSynths } from './genre-synths'

export const instrumentFamilies = [
  'Keys',
  'Bass',
  'Plucks',
  'Strings',
  'Winds',
  'Brass',
  'Leads',
  'Pads',
  'Mallets',
  'Drums',
] as const
export type InstrumentFamily = (typeof instrumentFamilies)[number]

export interface VoiceLayer {
  wave: OscillatorType
  level: number
  ratio?: number
  cents?: number
  decay?: number
  pitchDrop?: { cents: number; timeConstant: number }
}

interface InstrumentInfo {
  name: string
  family: InstrumentFamily
  description: string
}

export interface SynthInstrument extends InstrumentInfo {
  layers: readonly VoiceLayer[]
  attack: number
  decay: number
  sustain: number
  release: number
  cutoff?: number
  filterMotion?: { rate: number; depth: number; resonance: number }
}

interface SampledInstrument extends InstrumentInfo {
  sampled: true
  release: number
  drums?: true
}

interface DrumInstrument extends InstrumentInfo {
  drums: true
}

export const defaultInstrument = 'signal'
export const defaultDrumKit: DrumKit = 'circuit'
export const samplerInstrument = 'sampler'

export const instruments = {
  'concert-upright': {
    name: 'Concert Upright',
    family: 'Keys',
    description: 'Recorded acoustic upright piano with two dynamic layers',
    sampled: true,
    release: 0.095,
  },
  'felt-room': {
    name: 'Felt Room',
    family: 'Keys',
    description: 'Soft acoustic-style piano with a quick hammer attack',
    layers: [
      { wave: 'triangle', level: 0.16 },
      { wave: 'sine', level: 0.065, ratio: 2, decay: 0.18 },
      { wave: 'sine', level: 0.048, ratio: 3.015, decay: 0.055 },
      { wave: 'sine', level: 0.025, ratio: 7.04, decay: 0.026 },
    ],
    attack: 0.004,
    decay: 0.72,
    sustain: 0.12,
    release: 0.075,
  },
  'copper-tine': {
    name: 'Copper Tine',
    family: 'Keys',
    description: 'Electric piano with a bright tine and rounded body',
    layers: [
      { wave: 'sine', level: 0.22 },
      { wave: 'sine', level: 0.095, ratio: 3, decay: 0.27 },
      { wave: 'sine', level: 0.06, ratio: 7.08, decay: 0.095 },
    ],
    attack: 0.005,
    decay: 0.91,
    sustain: 0.21,
    release: 0.09,
  },
  'station-organ': {
    name: 'Station Organ',
    family: 'Keys',
    description: 'Drawbar-style organ with octave and fifth harmonics',
    layers: [
      { wave: 'sine', level: 0.07, ratio: 0.5 },
      { wave: 'sine', level: 0.145 },
      { wave: 'sine', level: 0.065, ratio: 2 },
      { wave: 'sine', level: 0.05, ratio: 3 },
    ],
    attack: 0.013,
    decay: 0.06,
    sustain: 0.94,
    release: 0.035,
  },
  'underpass-sub': {
    name: 'Underpass Sub',
    family: 'Bass',
    description: 'Clean sine sub with a touch of octave harmonics',
    layers: [
      { wave: 'sine', level: 0.29 },
      { wave: 'sine', level: 0.035, ratio: 2 },
    ],
    attack: 0.019,
    decay: 0.15,
    sustain: 0.8,
    release: 0.065,
  },
  'pizzicato-bass': {
    name: 'Pizzicato Bass',
    family: 'Bass',
    description: 'Recorded upright bass plucks with a woody attack',
    sampled: true,
    release: 0.13,
  },
  'voltage-bass': {
    name: 'Voltage Bass',
    family: 'Bass',
    description: 'Tight analog-style bass with a filtered saw and sine',
    layers: [
      { wave: 'sawtooth', level: 0.2 },
      { wave: 'sine', level: 0.17 },
    ],
    attack: 0.006,
    decay: 0.16,
    sustain: 0.63,
    release: 0.05,
    cutoff: 1050,
  },
  'rubber-wire': {
    name: 'Rubber Wire',
    family: 'Bass',
    description: 'Picked electric-style bass with a short, buzzy attack',
    layers: [
      { wave: 'triangle', level: 0.22 },
      { wave: 'sawtooth', level: 0.17, decay: 0.12 },
      { wave: 'sine', level: 0.06, ratio: 3, decay: 0.055 },
    ],
    attack: 0.004,
    decay: 0.31,
    sustain: 0.31,
    release: 0.046,
    cutoff: 2120,
  },
  'nylon-reed': {
    name: 'Nylon Reed',
    family: 'Plucks',
    description: 'Nylon guitar-style pluck with a warm, short body',
    layers: [
      { wave: 'triangle', level: 0.18 },
      { wave: 'sine', level: 0.14, ratio: 2, decay: 0.18 },
      { wave: 'sine', level: 0.09, ratio: 3, decay: 0.095 },
      { wave: 'sine', level: 0.07, ratio: 5, decay: 0.045 },
    ],
    attack: 0.003,
    decay: 0.38,
    sustain: 0.06,
    release: 0.065,
    cutoff: 4000,
  },
  'classical-nylon': {
    name: 'Classical Nylon',
    family: 'Plucks',
    description: 'Recorded classical guitar with soft and firm nylon attacks',
    sampled: true,
    release: 0.085,
  },
  'acoustic-steel': {
    name: 'Acoustic Steel',
    family: 'Plucks',
    description: 'Recorded steel-string guitar with a bright picked attack',
    sampled: true,
    release: 0.075,
  },
  'pixel-spring': {
    name: 'Pixel Spring',
    family: 'Plucks',
    description: 'Short square-wave pulse with an arcade edge',
    layers: [
      { wave: 'square', level: 0.18 },
      { wave: 'triangle', level: 0.07, ratio: 2, decay: 0.055 },
    ],
    attack: 0.004,
    decay: 0.15,
    sustain: 0.045,
    release: 0.037,
    cutoff: 3500,
  },
  'silk-harp': {
    name: 'Silk Harp',
    family: 'Plucks',
    description: 'Gentle harp-like attack with a floating octave',
    layers: [
      { wave: 'sine', level: 0.21 },
      { wave: 'sine', level: 0.09, ratio: 2, decay: 0.38 },
      { wave: 'sine', level: 0.06, ratio: 4, decay: 0.09 },
    ],
    attack: 0.008,
    decay: 0.7,
    sustain: 0.075,
    release: 0.1,
  },
  signal: {
    name: 'Signal synth',
    family: 'Leads',
    description: 'Melodock’s original clean triangle-wave synth',
    layers: [{ wave: 'triangle', level: 0.22 }],
    attack: 0.009,
    decay: 0,
    sustain: 0.62,
    release: 0,
  },
  'prism-lead': {
    name: 'Prism Lead',
    family: 'Leads',
    description: 'Detuned saws with a focused, bright center',
    layers: [
      { wave: 'sawtooth', level: 0.14, cents: -7 },
      { wave: 'sawtooth', level: 0.14, cents: 7 },
      { wave: 'sine', level: 0.06 },
    ],
    attack: 0.012,
    decay: 0.18,
    sustain: 0.76,
    release: 0.055,
    cutoff: 5200,
  },
  'arcade-pulse': {
    name: 'Arcade Pulse',
    family: 'Leads',
    description: 'Chiptune square-wave lead with octave bite',
    layers: [
      { wave: 'square', level: 0.145 },
      { wave: 'triangle', level: 0.115, ratio: 2 },
    ],
    attack: 0.005,
    decay: 0.2,
    sustain: 0.78,
    release: 0.028,
    cutoff: 6800,
  },
  'haze-strings': {
    name: 'Haze Strings',
    family: 'Pads',
    description: 'Slow synth strings with gently detuned saw layers',
    layers: [
      { wave: 'sawtooth', level: 0.105, cents: -11 },
      { wave: 'sawtooth', level: 0.105, cents: 10 },
      { wave: 'triangle', level: 0.11 },
    ],
    attack: 0.29,
    decay: 0.32,
    sustain: 0.86,
    release: 0.22,
    cutoff: 2200,
  },
  'solo-violin': {
    name: 'Solo Violin',
    family: 'Strings',
    description: 'Recorded solo violin with bowed vibrato and soft and strong layers',
    sampled: true,
    release: 0.14,
  },
  'cello-ensemble': {
    name: 'Cello Ensemble',
    family: 'Strings',
    description: 'Recorded cello section with warm bowed vibrato',
    sampled: true,
    release: 0.17,
  },
  'concert-harp': {
    name: 'Concert Harp',
    family: 'Strings',
    description: 'Recorded harp plucks across a wide concert range',
    sampled: true,
    release: 0.14,
  },
  'concert-flute': {
    name: 'Concert Flute',
    family: 'Winds',
    description: 'Recorded flute sustains with a soft breath and clear upper register',
    sampled: true,
    release: 0.11,
  },
  'chamber-clarinet': {
    name: 'Chamber Clarinet',
    family: 'Winds',
    description: 'Recorded clarinet with dark low notes and a brighter upper register',
    sampled: true,
    release: 0.12,
  },
  'studio-trumpet': {
    name: 'Studio Trumpet',
    family: 'Brass',
    description: 'Recorded trumpet sustains with two dynamic layers',
    sampled: true,
    release: 0.1,
  },
  'tidal-glass': {
    name: 'Tidal Glass',
    family: 'Pads',
    description: 'Airy pad with beating harmonics and a glassy octave',
    layers: [
      { wave: 'sine', level: 0.098, cents: -5 },
      { wave: 'sine', level: 0.098, cents: 5 },
      { wave: 'sine', level: 0.075, ratio: 2, cents: 4 },
      { wave: 'sine', level: 0.039, ratio: 4, cents: -9 },
    ],
    attack: 0.38,
    decay: 0.5,
    sustain: 0.87,
    release: 0.25,
  },
  'velvet-drift': {
    name: 'Velvet Drift',
    family: 'Pads',
    description: 'Dark, mellow chord pad with a quiet lower octave',
    layers: [
      { wave: 'triangle', level: 0.14, cents: -8 },
      { wave: 'triangle', level: 0.14, cents: 6 },
      { wave: 'sine', level: 0.055, ratio: 0.5 },
    ],
    attack: 0.18,
    decay: 0.38,
    sustain: 0.78,
    release: 0.25,
    cutoff: 1240,
  },
  'cedar-mallet': {
    name: 'Cedar Mallet',
    family: 'Mallets',
    description: 'Dry marimba-style strike with a wooden knock',
    layers: [
      { wave: 'sine', level: 0.27 },
      { wave: 'sine', level: 0.13, ratio: 3.99, decay: 0.063 },
      { wave: 'sine', level: 0.08, ratio: 9.2, decay: 0.024 },
    ],
    attack: 0.003,
    decay: 0.28,
    sustain: 0.038,
    release: 0.047,
  },
  'rosewood-marimba': {
    name: 'Rosewood Marimba',
    family: 'Mallets',
    description: 'Recorded wooden bars with a rounded attack and resonator decay',
    sampled: true,
    release: 0.09,
  },
  'blue-vibes': {
    name: 'Blue Vibes',
    family: 'Mallets',
    description: 'Vibraphone-style tone with a long, metallic shimmer',
    layers: [
      { wave: 'sine', level: 0.22 },
      { wave: 'sine', level: 0.14, ratio: 4, decay: 0.27 },
      { wave: 'sine', level: 0.07, ratio: 4.03, decay: 0.2 },
      { wave: 'sine', level: 0.05, ratio: 9.8, decay: 0.045 },
    ],
    attack: 0.006,
    decay: 0.93,
    sustain: 0.13,
    release: 0.1,
  },
  'silver-bell': {
    name: 'Silver Bell',
    family: 'Mallets',
    description: 'Bright bell with slowly decaying inharmonic overtones',
    layers: [
      { wave: 'sine', level: 0.19 },
      { wave: 'sine', level: 0.13, ratio: 2.41, decay: 0.49 },
      { wave: 'sine', level: 0.082, ratio: 3.78, decay: 0.29 },
      { wave: 'sine', level: 0.055, ratio: 5.17, decay: 0.13 },
    ],
    attack: 0.004,
    decay: 0.87,
    sustain: 0.09,
    release: 0.14,
  },
  ...genreSynths,
  'finger-electric-bass': {
    name: 'Fingered Electric Bass',
    family: 'Bass',
    description: 'Recorded fingerstyle electric bass with a rounded attack and clear low end',
    sampled: true,
    release: 0.12,
  },
  'picked-electric-bass': {
    name: 'Picked Electric Bass',
    family: 'Bass',
    description: 'Recorded electric bass with a defined pick attack that cuts through guitars',
    sampled: true,
    release: 0.085,
  },
  'clean-electric-guitar': {
    name: 'Clean Electric Guitar',
    family: 'Plucks',
    description: 'Recorded amplified bridge pickup with a mellow, clean jazz tone',
    sampled: true,
    release: 0.12,
  },
  'tenor-sax': {
    name: 'Tenor Saxophone',
    family: 'Winds',
    description: 'Recorded breathy tenor sax sustains with two dynamic layers',
    sampled: true,
    release: 0.13,
  },
  'chromatic-harmonica': {
    name: 'Chromatic Harmonica',
    family: 'Winds',
    description: 'Recorded free-reed notes with natural breath and accented attacks',
    sampled: true,
    release: 0.1,
  },
  'fm-stage-keys': {
    name: 'FM Stage Keys',
    family: 'Keys',
    description: 'Sampled hardware FM electric piano with soft and bright strikes',
    sampled: true,
    release: 0.14,
  },
  circuit: {
    name: 'Circuit Kit',
    family: 'Drums',
    description: 'Tight electronic drums with a punchy kick and crisp hats',
    drums: true,
  },
  warehouse: {
    name: 'Warehouse Kit',
    family: 'Drums',
    description: 'Deeper kick, longer cymbals and a weightier snare',
    drums: true,
  },
  'tape-kit': {
    name: 'Tape Break Kit',
    family: 'Drums',
    description: 'Damped kick, dusty snare and soft hats for laid-back breaks',
    drums: true,
  },
  'trap-kit': {
    name: 'Trap Machine Kit',
    family: 'Drums',
    description: 'Low kick with a sharp clap and short hats for fast rolls',
    drums: true,
  },
  'garage-kit': {
    name: 'Garage Room Kit',
    family: 'Drums',
    description: 'Recorded acoustic drums, cymbals and handclap with two dynamic layers',
    drums: true,
    sampled: true,
    release: 0.02,
  },
  [samplerInstrument]: {
    name: 'Sampler',
    family: 'Drums',
    description: 'Play and sequence your own audio samples',
  },
} satisfies Record<string, InstrumentInfo | SynthInstrument | SampledInstrument | DrumInstrument>

export type InstrumentId = keyof typeof instruments
export type SampledInstrumentId = {
  [Id in InstrumentId]: (typeof instruments)[Id] extends SampledInstrument ? Id : never
}[InstrumentId]

export function isSampledInstrument(id: InstrumentId | undefined): id is SampledInstrumentId {
  return isInstrumentId(id) && 'sampled' in instruments[id]
}

export function isDrumKit(id: InstrumentId | undefined): id is DrumKit {
  return isInstrumentId(id) && 'drums' in instruments[id]
}

export function usesPadEditor(id: InstrumentId | undefined) {
  return id === samplerInstrument || isDrumKit(id)
}

export function isInstrumentId(value: unknown): value is InstrumentId {
  return typeof value === 'string' && Object.hasOwn(instruments, value)
}

export const instrumentIds = Object.keys(instruments).filter(
  (id) => isInstrumentId(id) && id !== samplerInstrument,
)

export function getInstrument(
  id: InstrumentId | undefined,
): InstrumentInfo | SynthInstrument | SampledInstrument | DrumInstrument {
  return instruments[isInstrumentId(id) ? id : defaultInstrument]
}
