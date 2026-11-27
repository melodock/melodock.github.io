import type { MidiClip } from './model'

export const quantizeGrids = [
  { label: '1/4', beat: 1 },
  { label: '1/8', beat: 0.5 },
  { label: '1/16', beat: 0.25 },
  { label: '1/32', beat: 0.125 },
  { label: '1/8 triplet', beat: 1 / 3 },
  { label: '1/16 triplet', beat: 1 / 6 },
]

export function quantizeNotes(clip: MidiClip, step: number, selectedId?: string) {
  return clip.notes.map((note) => {
    if (selectedId && note.id !== selectedId) return note
    const lastStart = Math.max(0, clip.length - note.length)
    const lastStep = Math.floor(lastStart / step + 1e-9)
    const closest = Math.min(Math.round(note.beat / step), lastStep) * step
    const beat = Math.min(closest, lastStart)
    return Math.abs(beat - note.beat) < 1e-9 ? note : { ...note, beat }
  })
}
