// Match the overlap in the analysis signal, then crossfade the same offset on every channel.
export function stretchChannels(channels: Float32Array[], frameCount: number, rate: number) {
  const sourceFrames = channels[0].length
  if (frameCount === sourceFrames) return channels
  const output = channels.map(() => new Float32Array(frameCount))
  if (sourceFrames < 4 || frameCount < 4) {
    for (const [channel, pcm] of output.entries())
      for (let i = 0; i < frameCount; i++)
        pcm[i] = channels[channel][Math.floor((i * sourceFrames) / frameCount)] ?? 0
    return output
  }
  const hop = Math.min(Math.round(rate * 0.024), Math.floor(Math.min(sourceFrames, frameCount) / 2))
  const window = 2 * hop
  const radius = Math.round(rate * 0.012)
  const weights = Float32Array.from(
    { length: hop },
    (_, i) => (1 - Math.cos((Math.PI * i) / hop)) / 2,
  )
  const last = sourceFrames - window
  const stride = Math.max(2, Math.round(rate / 8000))
  let previous = 0
  for (let channel = 0; channel < channels.length; channel++)
    output[channel].set(channels[channel].subarray(0, window))
  for (let frame = hop; frame < frameCount; frame += hop) {
    const ideal = Math.min(last, Math.round((frame * (sourceFrames - hop)) / (frameCount - hop)))
    const low = Math.max(0, ideal - radius)
    const high = Math.min(last, ideal + radius)
    function score(candidate: number) {
      let product = 0
      let oldPower = 0
      let newPower = 0
      for (const channel of channels) {
        for (let i = 0; i < hop; i += stride) {
          const a = channel[previous + hop + i]
          const b = channel[candidate + i]
          product += a * b
          oldPower += a * a
          newPower += b * b
        }
      }
      const similarity = product / Math.sqrt(oldPower * newPower + 1e-12)
      return similarity - 0.055 * (Math.abs(candidate - ideal) / Math.max(1, radius))
    }
    let best = ideal
    let bestScore = score(ideal)
    for (let candidate = low; candidate <= high; candidate += stride) {
      const rank = score(candidate)
      if (rank > bestScore) {
        best = candidate
        bestScore = rank
      }
    }
    for (
      let candidate = Math.max(low, best - stride + 1), end = Math.min(high, best + stride - 1);
      candidate <= end;
      candidate++
    ) {
      const rank = score(candidate)
      if (rank > bestScore) {
        best = candidate
        bestScore = rank
      }
    }
    for (let channel = 0; channel < channels.length; channel++) {
      const source = channels[channel]
      const target = output[channel]
      const count = Math.min(window, frameCount - frame)
      for (let i = 0; i < count; i++) {
        const next = source[best + i]
        target[frame + i] =
          i < hop ? target[frame + i] * (1 - weights[i]) + next * weights[i] : next
      }
    }
    previous = best
  }
  return output
}

export function pitchShiftChannels(
  channels: Float32Array[],
  rate: number,
  semitones: number,
  frames = channels[0].length,
) {
  if (semitones === 0) return stretchChannels(channels, frames, rate)
  const speed = 2 ** (semitones / 12)
  const stretched = stretchChannels(channels, Math.max(1, Math.round(frames * speed)), rate)
  const radius = 12
  const phases = 256
  const bandwidth = Math.min(1, 1 / speed)
  const kernels = Array.from({ length: phases }, (_, phase) =>
    Float32Array.from({ length: 2 * radius }, (_, tap) => {
      const offset = tap - radius + 1 - phase / phases
      const argument = Math.PI * offset * bandwidth
      const sinc = argument === 0 ? 1 : Math.sin(argument) / argument
      return sinc * (0.5 + 0.5 * Math.cos((Math.PI * offset) / radius))
    }),
  )
  return stretched.map((source) => {
    const result = new Float32Array(frames)
    for (let frame = 0; frame < frames; frame++) {
      const at = frame * speed
      const center = Math.floor(at)
      const kernel = kernels[Math.floor((at - center) * phases)]
      let value = 0
      let weight = 0
      for (let tap = 0; tap < kernel.length; tap++) {
        const i = center + tap - radius + 1
        if (i < 0 || i >= source.length) continue
        value += source[i] * kernel[tap]
        weight += kernel[tap]
      }
      result[frame] = weight ? value / weight : 0
    }
    return result
  })
}
