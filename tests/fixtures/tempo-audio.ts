export function pulseTrain(bpm: number, rate: number, beats = 16, subdivisions = false) {
  const period = 60 / bpm
  return Float32Array.from({ length: Math.round(period * beats * rate) }, (_, frame) => {
    const time = frame / rate
    const beat = Math.floor(time / period)
    const age = time - beat * period
    const impact =
      (beat % 4 === 0 ? 0.68 : 0.49) * Math.exp(-age * 60) * Math.sin(2 * Math.PI * 128 * age)
    const tap = age >= period / 2 ? age - period / 2 : period
    const hat = subdivisions ? 0.093 * Math.exp(-tap * 120) * Math.sin(2 * Math.PI * 2963 * tap) : 0
    return impact + hat + 0.14 * Math.sin(2 * Math.PI * 440 * time)
  })
}
