import { readFile } from 'node:fs/promises'
import { describe, expect, it } from 'vitest'
import { loopPacks } from '../src/project/loop-catalog'
import { keyCompatible, loopKeyMatch, packLayers } from '../src/project/loop-library'
import { isMusicalKey } from '../src/project/musical-key'

describe('original live loop library', () => {
  it('ships eight six-layer packs and one-bar fills with exact PCM durations', async () => {
    expect(loopPacks).toHaveLength(8)
    const files = new Set<string>()
    for (const pack of loopPacks) {
      expect(isMusicalKey(pack.key)).toBe(true)
      expect(packLayers(pack)).toHaveLength(6)
      expect(pack.loops.filter((loop) => loop.bars === 1)).toHaveLength(1)
      for (const loop of pack.loops) {
        expect(files.has(loop.file)).toBe(false)
        files.add(loop.file)
        const flac = await readFile(new URL('../public/' + loop.file, import.meta.url))
        expect(flac.toString('ascii', 0, 4)).toBe('fLaC')
        const info = flac.readBigUInt64BE(18)
        const rate = Number(info >> 44n)
        expect(rate).toBe(32000)
        expect(Number(info & ((1n << 36n) - 1n))).toBe(
          Math.round(((loop.bars ?? pack.bars) * 4 * 60 * rate) / pack.bpm),
        )
      }
    }
    expect(files.size).toBe(56)
  })

  it('recognizes relative keys and transposes only tonal material', () => {
    const city = loopPacks.find((pack) => pack.id === 'pulse-grid')!
    const [drums, bass] = city.loops
    expect(keyCompatible(city, 'E♭ major')).toBe(true)
    expect(keyCompatible(city, 'D minor')).toBe(false)
    expect(loopKeyMatch(city, bass, 'D minor')).toEqual({ sourceKey: 'D minor', semitones: 2 })
    expect(loopKeyMatch(city, bass, 'G major')).toEqual({ sourceKey: 'E minor', semitones: 4 })
    expect(loopKeyMatch(city, drums, 'D minor')).toEqual({ sourceKey: undefined, semitones: 0 })
  })
})
