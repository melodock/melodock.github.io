import { expect, test } from 'vitest'
import {
  effectCatalog,
  effectKinds,
  isEffectChain,
  makeEffect,
  type TrackEffect,
} from '../src/project/effects'
import { effectPresetGroups, factoryEffectPresets } from '../src/project/factory-effect-chains'
import { factoryStagePresets } from '../src/project/factory-stage-presets'
import type { StageRecipe } from '../src/project/effect-recipes'

function settings({ id: _id, ...effect }: TrackEffect) {
  if (effect.kind !== 'parametric') return effect
  return { ...effect, bands: effect.bands.map(({ id: _id, ...band }) => band) }
}

function verifyRecipe(recipes: readonly StageRecipe[]) {
  const first = recipes.map((recipe) => recipe.create())
  const second = recipes.map((recipe) => recipe.create())
  expect(isEffectChain(first)).toBe(true)
  expect(first.map(settings)).toEqual(second.map(settings))
  first.forEach((effect, index) => {
    expect(effect.kind).toBe(recipes[index].kind)
    expect(effect.id).not.toBe(second[index].id)
    const parameters = effect.params as Record<string, number>
    for (const [key, { min, step }] of Object.entries(effectCatalog[effect.kind].parameters)) {
      const steps = (parameters[key] - min) / step
      expect(steps, `${effect.kind} ${key} must align with the editor's step`).toBeCloseTo(
        Math.round(steps),
        6,
      )
    }
    if (effect.kind === 'parametric') {
      const copy = second[index]
      expect(copy.kind).toBe('parametric')
      if (copy.kind === 'parametric') {
        expect(
          effect.bands.map(({ id }) => id).some((id) => copy.bands.some((band) => band.id === id)),
        ).toBe(false)
      }
    }
  })
  return first
}

test('factory chains cover all source categories and apply as valid independent effects', () => {
  expect(factoryEffectPresets).toHaveLength(32)
  expect(new Set(factoryEffectPresets.map(({ name }) => name)).size).toBe(32)
  expect(new Set(factoryEffectPresets.map(({ group }) => group))).toEqual(
    new Set(effectPresetGroups),
  )
  for (const { stages } of factoryEffectPresets) verifyRecipe(stages)
})

test('every factory effect offers distinct non-default and independently editable presets', () => {
  expect(Object.values(factoryStagePresets).flat()).toHaveLength(58)
  for (const kind of effectKinds) {
    const presets = factoryStagePresets[kind]
    expect(presets.length).toBeGreaterThanOrEqual(3)
    expect(new Set(presets.map(({ name }) => name)).size).toBe(presets.length)
    const configurations = presets.map(({ stage }) => settings(verifyRecipe([stage])[0]))
    const defaults = settings(makeEffect(kind))
    expect(configurations).not.toContainEqual(defaults)
    expect(new Set(configurations.map((configuration) => JSON.stringify(configuration))).size).toBe(
      presets.length,
    )
  }
})

test('rhythm settings reject invalid rate indices, step counts and history references', () => {
  for (const key of ['window', 'band', 'rate'] as const) {
    const half = makeEffect('half-speed')
    half.params[key] = 0.5
    expect(isEffectChain([half])).toBe(false)
  }
  const remap = makeEffect('beat-remap')
  expect(isEffectChain([remap])).toBe(true)
  expect(isEffectChain([{ ...remap, steps: remap.steps.slice(1) }])).toBe(false)
  for (const invalid of [{ mode: 'forward' }, { lookback: 0 }, { lookback: 17 }, { gain: NaN }]) {
    const steps = [{ ...remap.steps[0], ...invalid }, ...remap.steps.slice(1)]
    expect(isEffectChain([{ ...remap, steps }])).toBe(false)
  }
})
