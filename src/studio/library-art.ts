import type { CSSProperties } from 'react'
import type { EffectKind } from '../project/effects'
import type { InstrumentFamily, InstrumentId } from '../project/instruments'

type Artwork = { sheet: 'effects' | 'acoustic' | 'electronic'; style: CSSProperties }

function tiles(sheet: Artwork['sheet']) {
  return Array.from({ length: 16 }, (_, tile): Artwork => ({
    sheet,
    style: {
      '--art-x': `${((tile % 4) * 100) / 3}%`,
      '--art-y': `${(Math.floor(tile / 4) * 100) / 3}%`,
    } as CSSProperties,
  }))
}

const acoustic = tiles('acoustic')
const electronic = tiles('electronic')
const effects = tiles('effects')

const instrumentFamilyArt: Record<InstrumentFamily, Artwork> = {
  Keys: acoustic[1],
  Bass: electronic[0],
  Plucks: electronic[14],
  Strings: acoustic[8],
  Winds: acoustic[11],
  Brass: acoustic[13],
  Leads: electronic[2],
  Pads: electronic[4],
  Mallets: electronic[15],
  Drums: electronic[8],
}

const instrumentArt: Partial<Record<InstrumentId, Artwork>> = {
  'concert-upright': acoustic[0],
  'felt-room': acoustic[0],
  'station-organ': acoustic[2],
  'classical-nylon': acoustic[3],
  'acoustic-steel': acoustic[4],
  'clean-electric-guitar': acoustic[5],
  'finger-electric-bass': acoustic[6],
  'picked-electric-bass': acoustic[6],
  'pizzicato-bass': acoustic[7],
  'cello-ensemble': acoustic[9],
  'haze-strings': acoustic[9],
  'concert-harp': acoustic[10],
  'silk-harp': acoustic[10],
  'chamber-clarinet': acoustic[12],
  'tenor-sax': acoustic[14],
  'chromatic-harmonica': acoustic[15],
  'fm-stage-keys': electronic[1],
  'tape-keys': electronic[10],
  'arcade-pulse': electronic[3],
  'pixel-spring': electronic[3],
  'tidal-glass': electronic[5],
  'silver-bell': electronic[5],
  'sugar-pluck': electronic[5],
  'rosewood-marimba': electronic[6],
  'blue-vibes': electronic[7],
  warehouse: electronic[9],
  'tape-kit': electronic[10],
  'trap-kit': electronic[11],
  'garage-kit': electronic[12],
  sampler: electronic[13],
}

export function artForInstrument(id: InstrumentId, family: InstrumentFamily): Artwork {
  return instrumentArt[id] ?? instrumentFamilyArt[family]
}

export const effectArt: Record<EffectKind, Artwork> = {
  'half-speed': electronic[10],
  'beat-remap': electronic[13],
  parametric: effects[15],
  eq: effects[0],
  compressor: effects[1],
  delay: effects[2],
  reverb: effects[3],
  drive: effects[4],
  filter: effects[5],
  graphic: effects[6],
  gate: effects[7],
  limiter: effects[8],
  chorus: effects[9],
  flanger: effects[10],
  phaser: effects[11],
  tremolo: effects[12],
  width: effects[13],
  distortion: effects[14],
}

export const presetArt = effects[15]
