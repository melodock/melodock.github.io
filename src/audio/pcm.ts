export function wav(channels: Float32Array[], rate: number) {
  const count = channels.length
  const frames = channels[0].length
  const bytes = frames * count * 2
  if (bytes + 36 > 0xffffffff) throw new Error('This audio exceeds the RIFF WAV size limit.')
  const out = new ArrayBuffer(44 + bytes)
  const view = new DataView(out)
  function tag(offset: number, text: string) {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i))
  }
  tag(0, 'RIFF')
  view.setUint32(4, 36 + bytes, true)
  tag(8, 'WAVE')
  tag(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, count, true)
  view.setUint32(24, rate, true)
  view.setUint32(28, rate * count * 2, true)
  view.setUint16(32, count * 2, true)
  view.setUint16(34, 16, true)
  tag(36, 'data')
  view.setUint32(40, bytes, true)
  let at = 44
  for (let i = 0; i < frames; i++)
    for (const channel of channels) {
      const v = Math.max(-1, Math.min(1, channel[i]))
      view.setInt16(at, Math.round(v * (v < 0 ? 32768 : 32767)), true)
      at += 2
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
