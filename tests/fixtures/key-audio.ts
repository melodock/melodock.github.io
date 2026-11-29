export function cadence(rate: number, tonic: number, minor = false) {
  const third = minor ? 3 : 4
  const chords = [
    [0, third, 7, 12],
    [5, minor ? 8 : 9, 12, 17],
    [7, 11, 14, 17],
    [0, third, 7, 12],
    [0, third, 7, 12],
  ]
  const chordFrames = Math.round(rate * 0.55)
  return Float32Array.from({ length: chordFrames * chords.length }, (_, i) => {
    const time = (i % chordFrames) / rate
    const envelope = Math.min(1, time * 40, (0.55 - time) * 24) * Math.exp(-1.2 * time)
    return (
      envelope *
      chords[Math.floor(i / chordFrames)].reduce((sum, note, voice) => {
        const angle = 2 * Math.PI * 440 * 2 ** ((tonic + note - 69) / 12) * time
        const scale = voice === 0 ? 0.25 : 0.11
        return (
          sum + scale * (Math.sin(angle) + 0.24 * Math.sin(2 * angle) + 0.12 * Math.sin(3 * angle))
        )
      }, 0)
    )
  })
}
