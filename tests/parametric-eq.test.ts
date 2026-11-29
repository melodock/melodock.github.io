import { expect, test } from 'vitest'
import { isEffectChain, makeEffect } from '../src/project/effects'
import { eqBandLimit, eqTail, makeEqBand } from '../src/project/parametric-eq'

test('validates editable parametric bands in effects chains without changing older chains', () => {
  const effect = makeEffect('parametric')
  expect(isEffectChain([makeEffect('eq'), effect])).toBe(true)
  expect(eqTail(effect.bands)).toBe(0)
  const band = effect.bands[0]
  for (const invalid of [
    { ...band, frequency: 0 },
    { ...band, gain: Number.NaN },
    { ...band, q: Infinity },
    { ...band, slope: 20 },
    { ...band, shape: 'allpass' },
    { ...effect.bands[1] },
  ])
    expect(isEffectChain([{ ...effect, bands: [invalid, ...effect.bands.slice(1)] }])).toBe(false)
  expect(
    isEffectChain([
      { ...effect, bands: Array.from({ length: eqBandLimit + 1 }, () => makeEqBand(1000)) },
    ]),
  ).toBe(false)
  expect(eqTail([makeEqBand(80, 0, 'notch')])).toBeGreaterThan(0)
})
