import type { InstrumentId } from './instruments'

export const instrumentGenres = {
  'Lo-fi': [
    'tape-keys',
    'felt-room',
    'concert-upright',
    'wooden-tines',
    'blue-vibes',
    'velvet-drift',
    'pizzicato-bass',
    'tape-kit',
  ],
  Trap: [
    'deep-808',
    'knock-808',
    'trap-kit',
    'silver-bell',
    'sugar-pluck',
    'concert-flute',
    'air-vox',
  ],
  Dubstep: [
    'pressure-wobble',
    'alloy-reese',
    'aftershock-growl',
    'underpass-sub',
    'neon-stack',
    'warehouse',
    'trap-kit',
  ],
  Soul: [
    'reed-electric-keys',
    'fm-stage-keys',
    'pocket-clav',
    'station-organ',
    'finger-electric-bass',
    'clean-electric-guitar',
    'tenor-sax',
    'garage-kit',
  ],
  'R&B': [
    'fm-stage-keys',
    'copper-tine',
    'reed-electric-keys',
    'finger-electric-bass',
    'clean-electric-guitar',
    'tenor-sax',
    'air-vox',
    'tape-kit',
  ],
  'Hip-hop': [
    'tape-kit',
    'trap-kit',
    'deep-808',
    'knock-808',
    'finger-electric-bass',
    'pizzicato-bass',
    'tape-keys',
    'concert-upright',
    'tenor-sax',
  ],
  Pop: [
    'concert-upright',
    'fm-stage-keys',
    'clean-electric-guitar',
    'finger-electric-bass',
    'sugar-pluck',
    'neon-stack',
    'air-vox',
    'tidal-glass',
    'circuit',
    'garage-kit',
  ],
  Rock: [
    'clean-electric-guitar',
    'picked-electric-bass',
    'station-organ',
    'concert-upright',
    'chromatic-harmonica',
    'prism-lead',
    'garage-kit',
  ],
  Folk: [
    'acoustic-steel',
    'classical-nylon',
    'solo-violin',
    'chromatic-harmonica',
    'concert-harp',
    'wooden-tines',
    'pizzicato-bass',
    'garage-kit',
  ],
  Funk: [
    'pocket-clav',
    'reed-electric-keys',
    'finger-electric-bass',
    'clean-electric-guitar',
    'tenor-sax',
    'studio-trumpet',
    'garage-kit',
  ],
} satisfies Record<string, readonly Exclude<InstrumentId, 'sampler'>[]>

export type InstrumentGenre = keyof typeof instrumentGenres
export const genreNames = Object.keys(instrumentGenres) as InstrumentGenre[]

export function soundGenres(id: InstrumentId) {
  return genreNames.filter((genre) =>
    (instrumentGenres[genre] as readonly InstrumentId[]).includes(id),
  )
}

export function normalizeSoundSearch(text: string) {
  return text
    .toLowerCase()
    .replace(/\br\s*(?:&|and|n)?\s*b\b/g, 'rnb')
    .replace(/\b(lo|hip)[- ](fi|hop)\b/g, '$1$2')
}
