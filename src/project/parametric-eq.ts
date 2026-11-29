import { uid } from './model'

export const eqShapes = {
  peaking: 'Bell',
  lowshelf: 'Low shelf',
  highshelf: 'High shelf',
  highpass: 'Low cut',
  lowpass: 'High cut',
  notch: 'Notch',
  bandpass: 'Band pass',
} as const

export type EqShape = keyof typeof eqShapes
export const eqSlopes = [12, 24, 36, 48] as const
export type EqSlope = (typeof eqSlopes)[number]
export const eqBandLimit = 8
export const eqMinHz = 20
export const eqMaxHz = 20000
export const eqGainLimit = 24
export const eqMinQ = 0.1
export const eqMaxQ = 20

export interface EqBand {
  id: string
  enabled: boolean
  shape: EqShape
  frequency: number
  gain: number
  q: number
  slope: EqSlope
}

export function makeEqBand(frequency: number, gain = 0, shape: EqShape = 'peaking'): EqBand {
  return { id: uid(), enabled: true, shape, frequency, gain, q: 1, slope: 12 }
}

export function eqHasGain(shape: EqShape) {
  return shape === 'peaking' || shape === 'lowshelf' || shape === 'highshelf'
}

export function eqHasSlope(shape: EqShape) {
  return shape === 'lowpass' || shape === 'highpass'
}

export function eqHasQ(shape: EqShape) {
  return shape === 'peaking' || shape === 'notch' || shape === 'bandpass'
}

function inRange(value: unknown, min: number, max: number) {
  return typeof value === 'number' && value >= min && value <= max
}

export function isEqBands(value: unknown): value is EqBand[] {
  if (!Array.isArray(value) || value.length > eqBandLimit) return false
  const ids = new Set<string>()
  return value.every((entry: unknown) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return false
    const { id, enabled, shape, frequency, gain, q, slope } = entry as Record<string, unknown>
    if (typeof id !== 'string' || !id || ids.has(id)) return false
    ids.add(id)
    return (
      typeof enabled === 'boolean' &&
      typeof shape === 'string' &&
      Object.hasOwn(eqShapes, shape) &&
      inRange(frequency, eqMinHz, eqMaxHz) &&
      inRange(gain, -eqGainLimit, eqGainLimit) &&
      inRange(q, eqMinQ, eqMaxQ) &&
      eqSlopes.some((step) => step === slope)
    )
  })
}

export function butterworthQ(section: number, total: number) {
  return 1 / (2 * Math.cos(((2 * section + 1) * Math.PI) / (4 * total)))
}

export function eqTail(bands: EqBand[]) {
  return bands.reduce((tail, band) => {
    if (!band.enabled || (eqHasGain(band.shape) && band.gain === 0)) return tail
    const q = eqHasSlope(band.shape)
      ? butterworthQ(band.slope / 12 - 1, band.slope / 12)
      : eqHasQ(band.shape)
        ? band.q
        : 1
    // Approximate the decay to −60 dB, including narrow resonant bands.
    const gain = eqHasGain(band.shape) ? Math.abs(band.gain) : 0
    return Math.max(tail, (Math.log(1000) * q * 10 ** (gain / 40)) / (Math.PI * band.frequency))
  }, 0)
}
