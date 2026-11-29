import { musicalKeys, type MusicalKey } from '../project/musical-key'

export function keyWindowSize(rate: number) {
  return 2 ** Math.round(Math.log2(rate * 0.18))
}

// Mean-centered Krumhansl–Kessler profiles, normalized for correlation.
const profiles = /* @__PURE__ */ [
  [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88],
  [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17],
].map((profile) => {
  const mean = profile.reduce((sum, value) => sum + value) / 12
  const centered = profile.map((value) => value - mean)
  const scale = Math.hypot(...centered)
  return centered.map((value) => value / scale)
})

function spectrumWindow(size: number) {
  const real = new Float64Array(size)
  const imag = new Float64Array(size)
  const order = new Uint32Array(size)
  for (let i = 1; i < size; i++) order[i] = (order[i >>> 1] >>> 1) | ((i & 1) * (size / 2))
  const window = Float64Array.from(
    { length: size },
    (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size),
  )
  const cos = Float64Array.from({ length: size / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / size))
  const sin = Float64Array.from({ length: size / 2 }, (_, i) => Math.sin((-2 * Math.PI * i) / size))
  const power = new Float64Array(size / 2)

  return (samples: Float32Array, start: number) => {
    let energy = 0
    imag.fill(0)
    for (let i = 0; i < size; i++) {
      const sample = samples[start + i] * window[i]
      real[order[i]] = sample
      energy += sample * sample
    }
    if (energy / size < 1e-7) return undefined
    for (let span = 2; span <= size; span *= 2) {
      const half = span / 2
      const step = size / span
      for (let block = 0; block < size; block += span) {
        for (let j = 0; j < half; j++) {
          const a = block + j
          const b = a + half
          const c = cos[j * step]
          const s = sin[j * step]
          const x = real[b] * c - imag[b] * s
          const y = imag[b] * c + real[b] * s
          real[b] = real[a] - x
          imag[b] = imag[a] - y
          real[a] += x
          imag[a] += y
        }
      }
    }
    for (let i = 0; i < power.length; i++) power[i] = real[i] ** 2 + imag[i] ** 2
    return { power, total: (energy * size) / 2 }
  }
}

type Peak = { hz: number; strength: number; power: number }

function tonalPeaks(power: Float64Array, total: number, step: number) {
  const peaks: Peak[] = []
  const low = Math.max(2, Math.ceil(48 / step))
  const high = Math.min(power.length - 2, Math.floor(2500 / step))
  for (let i = low; i <= high; i++) {
    const left = power[i - 1]
    const mid = power[i]
    const right = power[i + 1]
    if (mid <= left || mid <= right || mid < total * 0.005) continue
    // Interpolating the log-magnitude peak reduces low-note bin rounding.
    const a = Math.log(left + 1e-30)
    const b = Math.log(mid)
    const c = Math.log(right + 1e-30)
    const hz = (i + (0.5 * (a - c)) / (a - 2 * b + c)) * step
    peaks.push({ hz, strength: Math.sqrt(left + mid + right), power: left + mid + right })
  }
  if (peaks.reduce((sum, peak) => sum + peak.power, 0) < total * 0.4) return []
  return peaks
}

export function estimateKey(channels: Float32Array[], rate: number): MusicalKey[] {
  const size = keyWindowSize(rate)
  const transform = spectrumWindow(size)
  const chroma = new Float64Array(12)
  let count = 0
  for (let start = 0; start + size <= channels[0].length; start += size) {
    const frame = new Float64Array(12)
    for (const channel of channels) {
      const spectrum = transform(channel, start)
      if (!spectrum) continue
      const peaks = tonalPeaks(spectrum.power, spectrum.total, rate / size)
      for (const peak of peaks) {
        const harmonic = peaks.some((lower) => {
          const multiple = Math.round(peak.hz / lower.hz)
          return (
            multiple >= 2 &&
            multiple <= 6 &&
            lower.strength >= 0.3 * peak.strength &&
            Math.abs(peak.hz - multiple * lower.hz) < Math.max(1.5, peak.hz * 0.006)
          )
        })
        const note = Math.round(69 + 12 * Math.log2(peak.hz / 440))
        frame[note % 12] +=
          (peak.strength * (harmonic ? 0.14 : 1)) / Math.sqrt(Math.max(1, peak.hz / 250))
      }
    }
    const mass = frame.reduce((sum, value) => sum + value, 0)
    if (!mass) continue
    count++
    for (let i = 0; i < chroma.length; i++) chroma[i] += frame[i] / mass
  }
  if (count < 3 || chroma.filter((value) => value / count >= 0.09).length < 3) return []
  const centered = chroma.map((value) => value - count / 12)
  const scale = Math.hypot(...centered)
  const ranking = musicalKeys
    .map((key, i) => {
      const profile = profiles[i % 2]
      const root = i >>> 1
      const score =
        centered.reduce((sum, value, note) => sum + value * profile[(note - root + 12) % 12], 0) /
        scale
      return { key, score }
    })
    .sort((a, b) => b.score - a.score)
  if (ranking[0].score < 0.63) return []
  return ranking.slice(0, ranking[0].score - ranking[1].score < 0.055 ? 2 : 1).map(({ key }) => key)
}
