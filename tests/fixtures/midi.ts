export function smf(format: number, tracks: number[][], division = 480) {
  const bytes = [
    0x4d,
    0x54,
    0x68,
    0x64,
    0,
    0,
    0,
    6,
    0,
    format,
    tracks.length >>> 8,
    tracks.length & 255,
    division >>> 8,
    division & 255,
  ]
  for (const track of tracks) {
    const length = track.length
    bytes.push(
      0x4d,
      0x54,
      0x72,
      0x6b,
      length >>> 24,
      (length >>> 16) & 255,
      (length >>> 8) & 255,
      length & 255,
      ...track,
    )
  }
  return Uint8Array.from(bytes)
}

const eot = [0, 0xff, 0x2f, 0]
const name = (text: string) => [0, 0xff, 3, text.length, ...new TextEncoder().encode(text)]

export const twoPartMidi = smf(1, [
  [0, 0xff, 0x51, 3, 0x09, 0x89, 0x68, 0x83, 0x60, 0xff, 0x51, 3, 0x07, 0xa1, 0x20, ...eot],
  [...name('Keys'), 0, 0xc0, 4, 0x81, 0x70, 0x90, 60, 100, 0x81, 0x70, 0x80, 60, 0, ...eot],
  [...name('Lead'), 0, 0xc2, 80, 0, 0x92, 67, 80, 0x83, 0x60, 67, 0, ...eot],
])

export const splitChannelMidi = smf(0, [
  [
    0,
    0xc2,
    12,
    0,
    0x92,
    60,
    100,
    0,
    64,
    70,
    0,
    0x99,
    36,
    112,
    0x81,
    0x70,
    0x89,
    36,
    0,
    0,
    0xb2,
    64,
    127,
    0,
    0x82,
    60,
    0,
    0,
    64,
    0,
    0x81,
    0x70,
    0xb2,
    64,
    0,
    ...eot,
  ],
])
