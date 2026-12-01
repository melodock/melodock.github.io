import { bell, cut, eqRecipe, shelf, stageRecipe, type StageRecipe } from './effect-recipes'
import { makeEffect, type EffectKind, type EffectParameters } from './effects'
import { makeRhythmSteps, type RhythmStep } from './rhythm-effects'

type StagePreset<Kind extends EffectKind = EffectKind> = {
  name: string
  description: string
  stage: StageRecipe<Kind>
}

function presets<Kind extends Exclude<EffectKind, 'parametric'>>(
  kind: Kind,
  ...entries: [
    name: string,
    description: string,
    params: Partial<EffectParameters<NoInfer<Kind>>>,
  ][]
): StagePreset<Kind>[] {
  return entries.map(([name, description, params]) => ({
    name,
    description,
    stage: stageRecipe(kind, params),
  }))
}

function rhythmPreset(
  name: string,
  description: string,
  getStep: (index: number) => Partial<RhythmStep>,
): StagePreset<'beat-remap'> {
  return {
    name,
    description,
    stage: {
      kind: 'beat-remap',
      create() {
        const effect = makeEffect('beat-remap')
        effect.steps = makeRhythmSteps(getStep)
        return effect
      },
    },
  }
}

export const factoryStagePresets: { [Kind in EffectKind]: readonly StagePreset<Kind>[] } = {
  'half-speed': presets(
    'half-speed',
    ['Classic half', 'Drop a four-beat phrase an octave with a soft edge.', { smooth: 12 }],
    [
      'Triplet drift',
      'Slow each beat to two-thirds speed and blend it with the original.',
      { rate: 0, window: 2, mix: 65 },
    ],
    [
      'Quarter-speed tape',
      'Stretch a two-beat slice down two octaves.',
      { rate: 2, window: 3, smooth: 16 },
    ],
    [
      'Keep the low end',
      'Slow the upper band while leaving the low band in time.',
      { band: 2, crossover: 360 },
    ],
  ),
  'beat-remap': [
    rhythmPreset(
      'Offbeat gate',
      'Mute alternating eighth notes to chop a held chord or pad.',
      (i) => (i % 4 < 2 ? { gain: 0 } : {}),
    ),
    rhythmPreset(
      'Reverse answers',
      'Reverse the previous slice on the last sixteenth of beats two and four.',
      (i) => (i % 8 === 7 ? { mode: 'reverse' } : {}),
    ),
    rhythmPreset(
      'Stutter fill',
      'Repeat short grains in the last half beat of each pattern.',
      (i) => (i >= 14 ? { mode: 'stutter', lookback: i - 13 } : {}),
    ),
    rhythmPreset(
      'Slow turnaround',
      'Slow alternate slices and repeat a pickup ahead of the downbeat.',
      (i) => (i === 15 ? { mode: 'repeat', lookback: 3 } : i % 4 === 3 ? { mode: 'slow' } : {}),
    ),
  ],
  parametric: [
    {
      name: 'Vocal cleanup',
      description: 'Cut rumble and boxiness, then add a little air to a close vocal.',
      stage: eqRecipe([
        cut('highpass', 85, 24),
        bell(290, -3, 1.35),
        shelf('highshelf', 10500, 1.8),
      ]),
    },
    {
      name: 'Mains hum notches',
      description: 'Notch 50, 60, 100 and 120 Hz for common mains tones and their first harmonics.',
      stage: eqRecipe(
        [50, 60, 100, 120].map((frequency) => ({ shape: 'notch', frequency, q: 18 })),
      ),
    },
    {
      name: 'Kick contour',
      description: 'Cut subsonic energy, pull back the boxy mids and bring out the beater.',
      stage: eqRecipe(
        [cut('highpass', 27, 24), bell(62, 2, 1.15), bell(290, -4, 1.4), bell(3400, 2, 1)],
        -1,
      ),
    },
  ],
  eq: presets(
    'eq',
    ['Air lift', 'Open up a dark recording with a gentle high shelf.', { high: 2.5 }],
    [
      'Low-mid cleanup',
      'Cut the woolly part of a guitar, vocal or key layer.',
      { middle: -3, frequency: 310, width: 1.4 },
    ],
    [
      'Bass body',
      'Add low weight and soften the top without a deep mid scoop.',
      { low: 2.5, high: -1.5 },
    ],
  ),
  compressor: presets(
    'compressor',
    [
      'Vocal leveling',
      'Smooth a vocal while preserving the front of each word.',
      { threshold: -22, ratio: 3, attack: 12, release: 135, makeup: 2 },
    ],
    [
      'Drum transients',
      'Let the first part of the hit through and recover before the next one.',
      { threshold: -16, ratio: 4, attack: 30, release: 85, makeup: 1 },
    ],
    [
      'Gentle glue',
      'Lightly level a bounced group or mix with a low ratio.',
      { threshold: -15, ratio: 1.5, attack: 32, release: 195 },
    ],
    [
      'Kick ducking',
      'Make room for a kick with fast attack and a short release. Pick the kick as Sidechain source.',
      { threshold: -24, ratio: 6, attack: 3, release: 110 },
    ],
    [
      'Voiceover ducking',
      'Make room for speech with a smoother release. Pick the narration as Sidechain source.',
      { threshold: -30, ratio: 4, attack: 15, release: 320 },
    ],
  ),
  delay: presets(
    'delay',
    [
      'Slapback',
      'One closely spaced reflection for a vocal or clean guitar.',
      { time: 105, feedback: 0, mix: 20 },
    ],
    [
      'Dotted eighth · 120 BPM',
      '375 ms repeats with a dotted-eighth feel at 120 BPM.',
      { time: 375, feedback: 27, mix: 22 },
    ],
    [
      'Long feedback wash',
      'Space out repeats for an ambient phrase or transition.',
      { time: 670, feedback: 53, mix: 34 },
    ],
  ),
  reverb: presets(
    'reverb',
    [
      'Close room',
      'Add a short stereo reflection to drums or a dry vocal.',
      { decay: 0.35, mix: 13 },
    ],
    [
      'Studio space',
      'Give keys and guitars an audible tail without pushing them back.',
      { decay: 1.05, mix: 21 },
    ],
    [
      'Ambient wash',
      'Turn a sustained pad or guitar note into a long stereo tail.',
      { decay: 2.75, mix: 38 },
    ],
  ),
  drive: presets(
    'drive',
    ['Light warmth', 'Round peaks and add subtle harmonics.', { drive: 2, output: -1 }],
    [
      'Tape crunch',
      'Thicken drums, keys or a bass loop with softer clipping.',
      { drive: 7.5, output: -4.5 },
    ],
    [
      'Driven bass',
      'Push sustained notes into stronger clipping and trim the output.',
      { drive: 15, output: -8 },
    ],
  ),
  filter: presets(
    'filter',
    [
      'Rumble cut',
      'Remove deep rumble while retaining most of the top end.',
      { highpass: 65, lowpass: 22000 },
    ],
    [
      'Pocket radio',
      'Confine the source to a narrow slice of midrange.',
      { highpass: 420, lowpass: 3050 },
    ],
    [
      'Muted sample',
      'Soften highs on a lo-fi loop or distant layer.',
      { highpass: 35, lowpass: 3100 },
    ],
  ),
  graphic: presets(
    'graphic',
    [
      'Air and presence',
      'Lift the two high bands and trim a little low-mid weight.',
      { low: -1, high: 1.5, air: 2 },
    ],
    [
      'Drum smile',
      'Bring forward low-end thump and high-end snap.',
      { bass: 2, low: -1.5, middle: -1, high: 2, air: 1 },
    ],
    [
      'Warm midrange',
      'Soften outer bands and move the center of the sound forward.',
      { bass: -1, low: 1.5, middle: 1, high: -1, air: -2 },
    ],
  ),
  gate: presets(
    'gate',
    [
      'Breath control',
      'Turn down gaps between phrases with partial attenuation and a gentle release.',
      { threshold: -46, attack: 3, hold: 85, release: 145, range: 18 },
    ],
    [
      'Tight drum gate',
      'Open quickly on hits and close between them to reduce bleed.',
      { threshold: -34, attack: 1, hold: 45, release: 95, range: 55 },
    ],
    [
      'Slow tail gate',
      'Use a longer hold and fade to let decaying notes breathe.',
      { threshold: -49, attack: 5, hold: 145, release: 280, range: 24 },
    ],
  ),
  limiter: presets(
    'limiter',
    [
      'Sample peak safety',
      'Set a −1 dBFS ceiling with a moderate release.',
      { ceiling: -1, release: 95 },
    ],
    [
      'Fast drum peaks',
      'Catch loud drum peaks and recover quickly.',
      { ceiling: -1.5, release: 35 },
    ],
    [
      'Controlled push',
      'Add 2 dB of input gain with slower recovery for sustained tones.',
      { input: 2, ceiling: -1.2, release: 145 },
    ],
  ),
  chorus: presets(
    'chorus',
    [
      'Soft double',
      'Give a lead or a clean guitar a subtle moving double.',
      { rate: 0.32, depth: 1.5, mix: 19 },
    ],
    [
      'Stereo electric keys',
      'Thicken electric piano with a medium stereo spread.',
      { rate: 0.56, depth: 3.7, mix: 32 },
    ],
    [
      'Slow ensemble',
      'Let deep modulation drift behind a pad or sustained guitar.',
      { rate: 0.19, depth: 6.8, mix: 44 },
    ],
  ),
  flanger: presets(
    'flanger',
    [
      'Subtle comb',
      'Color the top end with a shallow comb-filter sweep.',
      { rate: 0.24, depth: 0.8, mix: 23 },
    ],
    [
      'Jet sweep',
      'Use near-maximum delay movement for a metallic transition.',
      { rate: 0.42, depth: 2.8, mix: 64 },
    ],
    [
      'Fast shimmer',
      'Move a short comb through sustained notes several times a second.',
      { rate: 2.3, depth: 1.7, mix: 47 },
    ],
  ),
  phaser: presets(
    'phaser',
    [
      'Slow swirl',
      'Sweep gently through the lower mids of guitar or keys.',
      { rate: 0.29, center: 570, depth: 0.9, mix: 37 },
    ],
    [
      'Funk sweep',
      'Move the notches faster through the midrange for a brighter rhythm part.',
      { rate: 1.15, center: 1020, depth: 1.2, mix: 55 },
    ],
    [
      'Wide sweep',
      'Cover a broad frequency span for obvious movement.',
      { rate: 0.62, center: 1450, depth: 1.9, mix: 62 },
    ],
  ),
  tremolo: presets(
    'tremolo',
    [
      'Amp pulse',
      'Add a gentle volume wobble to clean guitar or electric keys.',
      { rate: 4.4, depth: 38 },
    ],
    ['Slow swell', 'Give a sustained part a gradual rise and fall.', { rate: 0.9, depth: 56 }],
    ['Deep chop', 'Use full depth for a pronounced rhythmic pulse.', { rate: 7.5, depth: 100 }],
  ),
  width: presets(
    'width',
    ['Mono fold', 'Center a stereo source or check how it sounds in mono.', { width: 0 }],
    ['Near center', 'Keep a little stereo information around a focused center.', { width: 55 }],
    [
      'Wide sides',
      'Lift existing sides on a stereo pad or effect return recording.',
      { width: 145 },
    ],
  ),
  distortion: presets(
    'distortion',
    [
      'Parallel grit',
      'Blend a little hard clipping under the dry signal.',
      { drive: 10, tone: 5100, output: -6, mix: 25 },
    ],
    [
      'Rock bite',
      'Drive the wet signal and roll off its upper fizz.',
      { drive: 19, tone: 4600, output: -8.5, mix: 78 },
    ],
    [
      'Dark fuzz',
      'Use strong clipping and a low tone cutoff for a dark texture.',
      { drive: 29, tone: 2450, output: -12, mix: 89 },
    ],
  ),
}
