export function pcm16(sample: number) {
  const value = Math.max(-1, Math.min(1, sample))
  return Math.round(value * (value < 0 ? 32768 : 32767))
}

export function wav(channels: Float32Array[], rate: number, depth: 16 | 24 | 'float32' = 16) {
  const count = channels.length
  const frames = channels[0].length
  const float = depth === 'float32'
  const width = depth === 'float32' ? 4 : depth / 8
  const header = float ? 56 : 44
  const bytes = frames * count * width
  const padding = bytes % 2
  if (header - 8 + bytes + padding > 0xffffffff)
    throw new Error('This audio exceeds the RIFF WAV size limit.')
  const out = new ArrayBuffer(header + bytes + padding)
  const view = new DataView(out)
  function tag(offset: number, text: string) {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i))
  }
  tag(0, 'RIFF')
  view.setUint32(4, out.byteLength - 8, true)
  tag(8, 'WAVE')
  tag(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, float ? 3 : 1, true)
  view.setUint16(22, count, true)
  view.setUint32(24, rate, true)
  view.setUint32(28, rate * count * width, true)
  view.setUint16(32, count * width, true)
  view.setUint16(34, width * 8, true)
  if (float) {
    tag(36, 'fact')
    view.setUint32(40, 4, true)
    view.setUint32(44, frames, true)
  }
  tag(header - 8, 'data')
  view.setUint32(header - 4, bytes, true)
  let at = header
  for (let i = 0; i < frames; i++)
    for (const channel of channels) {
      if (float) view.setFloat32(at, channel[i], true)
      else if (depth === 24) {
        const v = Math.max(-1, Math.min(1, channel[i]))
        const pcm = Math.round(v * (v < 0 ? 0x800000 : 0x7fffff))
        view.setUint16(at, pcm & 0xffff, true)
        view.setUint8(at + 2, (pcm >>> 16) & 0xff)
      } else view.setInt16(at, pcm16(channel[i]), true)
      at += width
    }
  return out
}
export const peakStride = 256
export function peaks(channels: Float32Array[]) {
  const data = new Float32Array(Math.ceil(channels[0].length / peakStride) * 2)
  for (const channel of channels)
    for (let i = 0; i < data.length; i += 2) {
      let low = data[i],
        high = data[i + 1]
      const start = (i / 2) * peakStride
      const end = Math.min(channel.length, start + peakStride)
      for (let j = start; j < end; j++) {
        low = Math.min(low, channel[j])
        high = Math.max(high, channel[j])
      }
      data[i] = low
      data[i + 1] = high
    }
  return data
}
