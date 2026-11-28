import type { MidiClip, Note } from './model'

export const straightSwing = 50
export const maximumSwing = 75

// In a half-beat pair, the second step starts at the selected percentage.
const pair = 0.5
const subdivision = 0.25

function mapBeat(clip: MidiClip, beat: number, inverse: boolean) {
  const swing = clip.swing ?? straightSwing
  if (swing === straightSwing || beat <= 0 || beat >= clip.length) return beat
  const start = Math.floor(beat / pair) * pair
  const extent = Math.min(pair, clip.length - start)
  if (extent <= subdivision) return beat
  const divider = (pair * swing) / 100
  const slope = (pair - divider) / subdivision
  // Normalize an incomplete final pair so the clip still ends at the same beat.
  const scale = extent / (divider + (extent - subdivision) * slope)
  const offset = beat - start
  if (inverse) {
    const raw = offset / scale
    return (
      start +
      (raw <= divider ? (raw * subdivision) / divider : subdivision + (raw - divider) / slope)
    )
  }
  const raw =
    offset <= subdivision
      ? (offset * divider) / subdivision
      : divider + (offset - subdivision) * slope
  return start + raw * scale
}

export const swingBeat = (clip: MidiClip, beat: number) => mapBeat(clip, beat, false)
export const straightBeat = (clip: MidiClip, beat: number) => mapBeat(clip, beat, true)

export function midiNoteTiming(clip: MidiClip, note: Note) {
  const beat = swingBeat(clip, note.beat)
  const end = swingBeat(clip, Math.min(clip.length, note.beat + note.length))
  return { beat, end }
}

export function sliceMidiNotes(clip: MidiClip, from: number, to: number) {
  const swung = clip.swing !== undefined && clip.swing !== straightSwing
  const preserveSwing = swung && from % pair === 0 && (to % pair === 0 || to === clip.length)
  const notes = clip.notes.flatMap((note) => {
    const timing =
      swung && !preserveSwing
        ? midiNoteTiming(clip, note)
        : { beat: note.beat, end: note.beat + note.length }
    const a = Math.max(timing.beat, from)
    const b = Math.min(timing.end, to)
    return b > a ? [{ ...note, beat: a - from, length: b - a }] : []
  })
  return { notes, swing: preserveSwing ? clip.swing : undefined }
}
