import { makeEffect, type EffectKind, type EffectParameters, type TrackEffect } from './effects'
import { makeEqBand, type EqBand, type EqShape, type EqSlope } from './parametric-eq'

export type StageRecipe<Kind extends EffectKind = EffectKind> = {
  kind: Kind
  create: () => TrackEffect<Kind>
}

export function stageRecipe<Kind extends Exclude<EffectKind, 'parametric'>>(
  kind: Kind,
  params: Partial<EffectParameters<NoInfer<Kind>>>,
): StageRecipe<Kind> {
  return {
    kind,
    create() {
      const effect = makeEffect(kind)
      Object.assign(effect.params, params)
      return effect
    },
  }
}

type BandRecipe = Pick<EqBand, 'shape' | 'frequency'> &
  Partial<Pick<EqBand, 'gain' | 'q' | 'slope'>>

export function bell(frequency: number, gain: number, q = 1): BandRecipe {
  return { shape: 'peaking', frequency, gain, q }
}

export function shelf(
  shape: Extract<EqShape, 'lowshelf' | 'highshelf'>,
  frequency: number,
  gain: number,
): BandRecipe {
  return { shape, frequency, gain }
}

export function cut(
  shape: Extract<EqShape, 'highpass' | 'lowpass'>,
  frequency: number,
  slope: EqSlope = 12,
): BandRecipe {
  return { shape, frequency, slope }
}

export function eqRecipe(bands: readonly BandRecipe[], output = 0): StageRecipe<'parametric'> {
  return {
    kind: 'parametric',
    create() {
      const effect = makeEffect('parametric')
      effect.params.output = output
      effect.bands = bands.map((band) => ({ ...makeEqBand(band.frequency), ...band }))
      return effect
    },
  }
}
