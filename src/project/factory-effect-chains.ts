import { bell, cut, eqRecipe, shelf, stageRecipe, type StageRecipe } from './effect-recipes'

export const effectPresetGroups = [
  'Voice',
  'Drums',
  'Keys',
  'Guitar',
  'Bass',
  'Mix',
  'Creative',
] as const

type FactoryChain = {
  name: string
  group: (typeof effectPresetGroups)[number]
  description: string
  keywords?: string
  stages: readonly [StageRecipe, ...StageRecipe[]]
}

export const factoryEffectPresets: readonly FactoryChain[] = [
  {
    name: 'Vocal clarity',
    group: 'Voice',
    description: 'Remove rumble, even out the lead and add a small room.',
    stages: [
      stageRecipe('filter', { highpass: 95, lowpass: 20000 }),
      stageRecipe('compressor', { threshold: -21, ratio: 2.5, makeup: 2 }),
      stageRecipe('reverb', { decay: 0.5, mix: 12 }),
    ],
  },
  {
    name: 'Quiet dialogue',
    group: 'Voice',
    description: 'Reduce room noise between phrases and contain loud peaks.',
    stages: [
      stageRecipe('filter', { highpass: 80 }),
      stageRecipe('gate', { threshold: -42, hold: 70, range: 38 }),
      stageRecipe('limiter', { ceiling: -2, release: 60 }),
    ],
  },
  {
    name: 'Drum punch',
    group: 'Drums',
    description: 'Bring out the shell attack and catch the strongest hits.',
    stages: [
      stageRecipe('graphic', { bass: 2, low: -2, high: 2.5 }),
      stageRecipe('compressor', { attack: 28, release: 90, threshold: -16 }),
      stageRecipe('limiter', { ceiling: -1 }),
    ],
  },
  {
    name: 'Dusty keys',
    group: 'Keys',
    description: 'Band-limit the keys, soften peaks and add slow movement.',
    stages: [
      stageRecipe('filter', { highpass: 105, lowpass: 3600 }),
      stageRecipe('drive', { drive: 6, output: -2 }),
      stageRecipe('chorus', { rate: 0.36, depth: 2.4, mix: 25 }),
    ],
  },
  {
    name: 'Wide clean guitar',
    group: 'Guitar',
    description: 'A moving stereo doubling effect followed by a short room.',
    stages: [
      stageRecipe('filter', { highpass: 95, lowpass: 12500 }),
      stageRecipe('chorus', { rate: 0.58, depth: 3.8, mix: 30 }),
      stageRecipe('reverb', { decay: 0.7, mix: 17 }),
    ],
  },
  {
    name: 'Garage drive',
    group: 'Guitar',
    description: 'Grit with the high end rolled off and peaks kept in check.',
    stages: [
      stageRecipe('filter', { highpass: 92, lowpass: 13000 }),
      stageRecipe('distortion', { drive: 19, tone: 3650, output: -9, mix: 85 }),
      stageRecipe('limiter', { ceiling: -1.5 }),
    ],
  },
  {
    name: 'Bass focus',
    group: 'Bass',
    description: 'Center the bass and tighten dynamics while retaining the low end.',
    stages: [
      stageRecipe('width', { width: 0 }),
      stageRecipe('graphic', { bass: 1, low: -2 }),
      stageRecipe('compressor', { ratio: 3, attack: 18, release: 135, threshold: -19 }),
    ],
  },
  {
    name: 'Moving texture',
    group: 'Creative',
    description: 'Shape a sweeping pad with phaser and rhythmic echoes.',
    stages: [
      stageRecipe('phaser', { rate: 0.37, center: 740, depth: 1.4, mix: 47 }),
      stageRecipe('delay', { time: 330, feedback: 29, mix: 23 }),
    ],
  },
  {
    name: 'Pop lead vocal',
    group: 'Voice',
    description: 'Lift the air band, smooth the lead and keep the room close.',
    keywords: 'pop singing bright studio',
    stages: [
      eqRecipe([cut('highpass', 90, 24), bell(310, -2.5, 1.25), shelf('highshelf', 10500, 2)]),
      stageRecipe('compressor', {
        threshold: -20,
        ratio: 3,
        attack: 14,
        release: 120,
        makeup: 1.5,
      }),
      stageRecipe('reverb', { decay: 0.6, mix: 9 }),
    ],
  },
  {
    name: 'Close rap vocal',
    group: 'Voice',
    description: 'Keep words forward and dry, with light harmonic drive and firm leveling.',
    keywords: 'rap trap hip-hop hiphop spoken lead',
    stages: [
      eqRecipe([cut('highpass', 85, 24), bell(240, -2.5), bell(2850, 1.5, 0.8)]),
      stageRecipe('compressor', { threshold: -23, ratio: 4, attack: 8, release: 95, makeup: 2 }),
      stageRecipe('drive', { drive: 2.5, output: -1 }),
      stageRecipe('limiter', { ceiling: -1.5, release: 65 }),
    ],
  },
  {
    name: 'Soul vocal space',
    group: 'Voice',
    description: 'Soften edge and place a short reflection in front of a smooth tail.',
    keywords: 'soul rnb r&b neo soul sung lead',
    stages: [
      eqRecipe([cut('highpass', 75), bell(3400, -1.5, 1.2), shelf('highshelf', 10000, 1)]),
      stageRecipe('compressor', {
        threshold: -21,
        ratio: 2,
        attack: 22,
        release: 155,
        makeup: 1.5,
      }),
      stageRecipe('delay', { time: 108, feedback: 9, mix: 9 }),
      stageRecipe('reverb', { decay: 1.25, mix: 15 }),
    ],
  },
  {
    name: 'Floating harmonies',
    group: 'Voice',
    description: 'Thin out doubles, then spread them with slow chorus and a long tail.',
    keywords: 'pop backing vocals harmony dream ambient',
    stages: [
      eqRecipe([cut('highpass', 155, 24), bell(2300, -2, 0.9), shelf('highshelf', 9000, -2)]),
      stageRecipe('chorus', { rate: 0.24, depth: 3.1, mix: 27 }),
      stageRecipe('reverb', { decay: 1.9, mix: 22 }),
    ],
  },
  {
    name: 'Boom bap break',
    group: 'Drums',
    description: 'Darken a drum loop, round its peaks and emphasize the knock.',
    keywords: 'hip-hop hiphop boom bap lofi breakbeat',
    stages: [
      eqRecipe([cut('highpass', 42), bell(180, 2, 0.9), cut('lowpass', 8100)]),
      stageRecipe('drive', { drive: 4.5, output: -2.5 }),
      stageRecipe('compressor', { threshold: -19, ratio: 3.5, attack: 21, release: 105 }),
    ],
  },
  {
    name: 'Trap hi-hat polish',
    group: 'Drums',
    description: 'Leave space for the kick and take the sting out of sharp hats.',
    keywords: 'trap hip-hop hiphop hats percussion',
    stages: [
      eqRecipe([cut('highpass', 330, 24), bell(7800, -3, 2.4), shelf('highshelf', 13000, -1)]),
      stageRecipe('limiter', { ceiling: -2, release: 35 }),
    ],
  },
  {
    name: 'Tight rock shells',
    group: 'Drums',
    description: 'Reduce bleed between tom or snare hits and add a short room.',
    keywords: 'rock live kit tom snare acoustic',
    stages: [
      stageRecipe('gate', { threshold: -37, attack: 1.5, hold: 64, release: 155, range: 24 }),
      eqRecipe([cut('highpass', 54), bell(420, -3, 1.35), bell(3400, 1.5, 1)]),
      stageRecipe('compressor', { threshold: -17, ratio: 3.5, attack: 23, release: 115 }),
      stageRecipe('reverb', { decay: 0.4, mix: 8 }),
    ],
  },
  {
    name: 'Club kick',
    group: 'Drums',
    description: 'Remove subsonic energy and shape the kick body and attack.',
    keywords: 'dance edm house dubstep kick electronic',
    stages: [
      eqRecipe([cut('highpass', 29, 24), bell(64, 1.5, 1.2), bell(260, -3, 1.4), bell(3100, 1.5)]),
      stageRecipe('compressor', { threshold: -15, ratio: 3, attack: 24, release: 80 }),
      stageRecipe('limiter', { ceiling: -1.2, release: 44 }),
    ],
  },
  {
    name: 'Lo-fi piano',
    group: 'Keys',
    description: 'Roll off the top and add gentle drive and slow stereo drift to keys.',
    keywords: 'lo-fi lofi piano chillhop tape',
    stages: [
      eqRecipe([cut('highpass', 95), bell(1250, -1.5, 1.15), cut('lowpass', 5200)]),
      stageRecipe('drive', { drive: 3.5, output: -2 }),
      stageRecipe('chorus', { rate: 0.18, depth: 1.9, mix: 23 }),
      stageRecipe('reverb', { decay: 0.55, mix: 11 }),
    ],
  },
  {
    name: 'Neo-soul electric keys',
    group: 'Keys',
    description: 'Give electric piano a soft midrange dip and a slow stereo chorus.',
    keywords: 'r&b rnb soul rhodes electric piano',
    stages: [
      eqRecipe([cut('highpass', 75), bell(460, -2, 1.1), shelf('highshelf', 6800, -1.5)]),
      stageRecipe('chorus', { rate: 0.42, depth: 3.6, mix: 29 }),
      stageRecipe('reverb', { decay: 0.85, mix: 12 }),
    ],
  },
  {
    name: 'Glass arpeggio',
    group: 'Keys',
    description: 'Give bright synth notes a short series of repeats and a spacious tail.',
    keywords: 'pop synth arp arpeggiator electronic',
    stages: [
      eqRecipe([cut('highpass', 145, 24), bell(3100, -2, 1.2)]),
      stageRecipe('delay', { time: 375, feedback: 24, mix: 23 }),
      stageRecipe('reverb', { decay: 1.4, mix: 12 }),
    ],
  },
  {
    name: 'Folk acoustic detail',
    group: 'Guitar',
    description: 'Clear out body resonance and keep picked strings close and defined.',
    keywords: 'folk acoustic fingerstyle nylon steel',
    stages: [
      eqRecipe([cut('highpass', 83, 24), bell(190, -2.5, 1.4), bell(2850, 1.5, 0.95)]),
      stageRecipe('compressor', { threshold: -20, ratio: 2, attack: 25, release: 145 }),
      stageRecipe('reverb', { decay: 0.5, mix: 8 }),
    ],
  },
  {
    name: 'Surf slapback guitar',
    group: 'Guitar',
    description: 'Pair a single short echo with a pulsing tremolo and light room.',
    keywords: 'surf rockabilly indie clean electric guitar',
    stages: [
      stageRecipe('filter', { highpass: 95, lowpass: 10500 }),
      stageRecipe('tremolo', { rate: 4.6, depth: 38 }),
      stageRecipe('delay', { time: 105, feedback: 8, mix: 23 }),
      stageRecipe('reverb', { decay: 0.75, mix: 14 }),
    ],
  },
  {
    name: 'Alt-rock rhythm',
    group: 'Guitar',
    description: 'Thicken a rhythm part with clipping, then pull back the high-end fizz.',
    keywords: 'rock punk indie grunge distortion rhythm',
    stages: [
      stageRecipe('distortion', { drive: 21, tone: 5200, output: -9, mix: 78 }),
      eqRecipe([cut('highpass', 86, 24), bell(820, 1.5), cut('lowpass', 7800)]),
      stageRecipe('limiter', { ceiling: -1.5, release: 50 }),
    ],
  },
  {
    name: 'Trap 808 translate',
    group: 'Bass',
    description: 'Center the 808 and add harmonics to make its pitch easier to hear.',
    keywords: 'trap 808 hip-hop hiphop sub bass saturation',
    stages: [
      stageRecipe('width', { width: 0 }),
      eqRecipe([cut('highpass', 24), bell(230, -1.5, 0.9)]),
      stageRecipe('drive', { drive: 5, output: -3 }),
      stageRecipe('limiter', { ceiling: -1.2, release: 90 }),
    ],
  },
  {
    name: 'Dubstep bass growl',
    group: 'Bass',
    description: 'Add upper harmonics and a shallow sweep to a separate mid-bass layer.',
    keywords: 'dubstep edm mid bass resample growl wobble',
    stages: [
      eqRecipe([cut('highpass', 125, 24), bell(520, 2.5, 1.15), cut('lowpass', 8800)]),
      stageRecipe('distortion', { drive: 15, tone: 4100, output: -8, mix: 60 }),
      stageRecipe('phaser', { rate: 0.68, center: 930, depth: 0.7, mix: 20 }),
      stageRecipe('limiter', { ceiling: -2, release: 62 }),
    ],
  },
  {
    name: 'Soul finger bass',
    group: 'Bass',
    description: 'Even the level while leaving the pluck and warm lower mids intact.',
    keywords: 'soul r&b rnb funk finger bass electric',
    stages: [
      eqRecipe([cut('highpass', 37), bell(720, 1.5, 0.95), shelf('highshelf', 5400, -2)]),
      stageRecipe('compressor', {
        threshold: -21,
        ratio: 3,
        attack: 27,
        release: 155,
        makeup: 1.5,
      }),
      stageRecipe('drive', { drive: 2.5, output: -1 }),
    ],
  },
  {
    name: 'Picked rock bass',
    group: 'Bass',
    description: 'Open up the pick attack and blend a little edge into the low end.',
    keywords: 'rock indie picked bass pop-punk',
    stages: [
      eqRecipe([cut('highpass', 39, 24), bell(330, -2, 1.3), bell(1750, 2, 0.9)]),
      stageRecipe('distortion', { drive: 9, tone: 3900, output: -7, mix: 23 }),
      stageRecipe('compressor', { threshold: -18, ratio: 3, attack: 17, release: 105 }),
    ],
  },
  {
    name: 'Gentle mix glue',
    group: 'Mix',
    description: 'Use mild compression and a small air lift on a bounced group or stereo mix.',
    keywords: 'mix stereo bus glue master pop',
    stages: [
      eqRecipe([cut('highpass', 25), shelf('highshelf', 11500, 0.8)]),
      stageRecipe('compressor', { threshold: -15, ratio: 1.5, attack: 32, release: 190 }),
      stageRecipe('limiter', { ceiling: -1.2, release: 100 }),
    ],
  },
  {
    name: 'Warm mix finish',
    group: 'Mix',
    description: 'Soften the high end and add light drive to a bounced stereo mix.',
    keywords: 'mix stereo master warm tape mellow lofi',
    stages: [
      eqRecipe([shelf('lowshelf', 105, 0.7), shelf('highshelf', 8500, -1.3)]),
      stageRecipe('drive', { drive: 1.5, output: -1 }),
      stageRecipe('limiter', { ceiling: -1.3, release: 105 }),
    ],
  },
  {
    name: 'Pocket radio',
    group: 'Creative',
    description: 'Narrow the band and center it for a small-speaker texture.',
    keywords: 'telephone radio lofi lo-fi break transition',
    stages: [
      eqRecipe([cut('highpass', 425, 24), bell(1550, 2.5, 1.3), cut('lowpass', 3150, 24)]),
      stageRecipe('drive', { drive: 7, output: -4 }),
      stageRecipe('width', { width: 0 }),
    ],
  },
  {
    name: 'Dream haze',
    group: 'Creative',
    description: 'Pull a pad behind the mix with chorus, dark highs and a long stereo tail.',
    keywords: 'ambient shoegaze chill dream pop pad',
    stages: [
      stageRecipe('chorus', { rate: 0.21, depth: 4.5, mix: 33 }),
      stageRecipe('reverb', { decay: 2.7, mix: 38 }),
      eqRecipe([cut('highpass', 180, 24), shelf('highshelf', 5400, -3.5)]),
    ],
  },
  {
    name: 'Metallic flyby',
    group: 'Creative',
    description: 'Sweep a metallic layer into fast repeats for fills and transitions.',
    keywords: 'dubstep edm sci-fi transition fill',
    stages: [
      stageRecipe('flanger', { rate: 0.76, depth: 2.8, mix: 58 }),
      stageRecipe('delay', { time: 165, feedback: 31, mix: 28 }),
      eqRecipe([cut('highpass', 240), cut('lowpass', 7600)]),
    ],
  },
  {
    name: 'Pulsing cloud',
    group: 'Creative',
    description: 'Turn a sustained layer into a slow pulse with overlapping echoes.',
    keywords: 'ambient soundtrack slow pad tremolo electronic',
    stages: [
      stageRecipe('tremolo', { rate: 2, depth: 66 }),
      stageRecipe('delay', { time: 430, feedback: 34, mix: 24 }),
      stageRecipe('reverb', { decay: 2.25, mix: 29 }),
    ],
  },
]
