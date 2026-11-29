// Correlate ten-millisecond frames, with enough room to compare octaves of the
// supported beats. Keep source windows independent so joins cannot make beats.
const frameSeconds = 0.01
const minLag = 25
const maxLag = 134

function onsets(channels: readonly Float32Array[], rate: number, start: number, end: number) {
  const hop = Math.round(rate * frameSeconds)
  const count = Math.floor((end - start) / hop)
  const bands = Array.from({ length: 3 }, () => new Float64Array(count))
  const lowAlpha = 1 - Math.exp((-2 * Math.PI * 180) / rate)
  const highAlpha = 1 - Math.exp((-2 * Math.PI * 1900) / rate)
  for (const samples of channels) {
    let low = 0
    let smooth = 0
    for (let frame = 0; frame < count; frame++) {
      const from = start + frame * hop
      let bass = 0
      let mid = 0
      let high = 0
      for (let i = from; i < from + hop; i++) {
        const sample = samples[i]
        low += lowAlpha * (sample - low)
        smooth += highAlpha * (sample - smooth)
        bass += low * low
        mid += (smooth - low) ** 2
        high += (sample - smooth) ** 2
      }
      bands[0][frame] += bass / hop
      bands[1][frame] += mid / hop
      bands[2][frame] += high / hop
    }
  }
  const flux = new Float64Array(count)
  for (const [index, band] of bands.entries()) {
    const weight = [1.2, 0.9, 0.65][index]
    const ordered = band.slice().sort()
    const reference = Math.max(ordered[Math.floor(count * 0.94)] ?? 0, 1e-8)
    const level = band.map((power) => Math.log1p(8 * Math.sqrt(power / reference)))
    for (let i = 2; i < count; i++) {
      const rise = level[i] - (level[i - 1] + level[i - 2]) / 2
      flux[i] += Math.max(0, rise - 0.045) * weight
    }
  }
  // The filter starts with no history and can create an artificial onset.
  flux.fill(0, 0, 5)
  const novelty = flux.map(
    (value, i) => 0.5 * value + 0.25 * ((flux[i - 1] ?? 0) + (flux[i + 1] ?? 0)),
  )
  const peak = novelty.reduce((max, value) => Math.max(max, value), 0)
  const threshold = Math.max(0.13, peak * 0.1)
  const average = novelty.reduce((sum, value) => sum + value, 0) / Math.max(1, count)
  const attacks = novelty.filter(
    (value, i) =>
      value > threshold && value >= (novelty[i - 1] ?? 0) && value > (novelty[i + 1] ?? 0),
  )
  return attacks.length >= 4 && peak > Math.max(0.24, average * 2.4) ? novelty : undefined
}

function similarity(onsets: Float64Array, lag: number) {
  const count = onsets.length - lag
  if (count < 2 * lag) return 0
  let sumA = 0
  let sumB = 0
  let powerA = 0
  let powerB = 0
  let product = 0
  for (let i = 0; i < count; i++) {
    const a = onsets[i]
    const b = onsets[i + lag]
    sumA += a
    sumB += b
    powerA += a * a
    powerB += b * b
    product += a * b
  }
  const variance = (powerA - sumA ** 2 / count) * (powerB - sumB ** 2 / count)
  return variance > 1e-9 ? (product - (sumA * sumB) / count) / Math.sqrt(variance) : 0
}

function beatFocus(onsets: Float64Array, lag: number) {
  const turn = (2 * Math.PI) / lag
  let x = 0
  let y = 0
  let energy = 0
  for (let i = 0; i < onsets.length; i++) {
    const value = onsets[i]
    x += value * Math.cos(i * turn)
    y += value * Math.sin(i * turn)
    energy += value
  }
  return Math.hypot(x, y) / energy
}

export function estimateTempo(
  channels: readonly Float32Array[],
  rate: number,
  windowFrames = channels[0]?.length ?? 0,
): number[] {
  if (rate <= 0 || windowFrames < 1.25 * rate) return []
  const windows: Float64Array[] = []
  for (let start = 0; start + windowFrames <= channels[0].length; start += windowFrames) {
    const novelty = onsets(channels, rate, start, start + windowFrames)
    if (novelty) windows.push(novelty)
  }
  if (!windows.length) return []
  const correlation = Float64Array.from(
    { length: 3 * maxLag + 2 },
    (_, lag) =>
      windows.reduce((sum, novelty) => sum + similarity(novelty, lag), 0) / windows.length,
  )
  const candidates = []
  const frame = Math.round(rate * frameSeconds) / rate
  function around(lag: number) {
    const i = Math.round(lag)
    return Math.max(0, correlation[i - 1] ?? 0, correlation[i] ?? 0, correlation[i + 1] ?? 0)
  }
  for (let lag = minLag; lag <= maxLag; lag++) {
    const left = correlation[lag - 1]
    const center = correlation[lag]
    const right = correlation[lag + 1]
    if (center < 0.24 || center <= left || center < right) continue
    const delta = (0.5 * (left - right)) / (left - 2 * center + right)
    const period = lag + delta
    const bpm = 60 / (period * frame)
    if (bpm < 44.5 || bpm > 241) continue
    const strength = Math.min(1, center - 0.25 * (left - right) * delta)
    // Repeating patterns can correlate at multiples of the beat. A phase
    // concentration also rewards the period where attacks line up on one grid.
    const focus =
      windows.reduce((sum, novelty) => sum + beatFocus(novelty, period), 0) / windows.length
    const score =
      strength +
      0.11 * around(2 * period) +
      0.07 * around(3 * period) +
      0.55 * focus -
      0.09 * around(period / 2) +
      0.15 * Math.exp(-((bpm - 115) ** 2) / 3000)
    candidates.push({
      bpm: Math.max(45, Math.min(240, Math.round(bpm * 10) / 10)),
      strength,
      score,
    })
  }
  const ranked = candidates
    .sort((a, b) => b.score - a.score)
    .filter(
      (value, index, all) =>
        value.strength >= Math.max(0.24, all[0].strength * 0.36) &&
        !all.slice(0, index).some((entry) => Math.abs(entry.bpm - value.bpm) < 1),
    )
    .map(({ bpm }) => bpm)
  const [best, ...alternatives] = ranked
  if (best === undefined) return []
  function octave(bpm: number) {
    return Math.abs(bpm - best * 2) < best * 0.025 || Math.abs(bpm * 2 - best) < best * 0.025
  }
  return [best, ...alternatives.filter(octave), ...alternatives.filter((bpm) => !octave(bpm))]
}
