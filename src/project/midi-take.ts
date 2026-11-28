import { midiClip, uid, type Clip, type MidiClip, type Note, type Track } from './model'
import { straightBeat } from './swing'

export function withMidiTake(clips: Clip[], take: MidiClip) {
  const index = clips.findIndex((clip) => clip.id === take.id)
  if (index === -1) return [...clips, take]
  return clips.map((clip, i) => (i === index ? take : clip))
}

export function createMidiTake(track: Track, cue: number, selectedClipId?: string) {
  const containsCue = (clip: Track['clips'][number]): clip is MidiClip =>
    clip.kind === 'midi' && clip.start <= cue && cue < clip.start + clip.length
  const selected = track.clips.find((clip) => clip.id === selectedClipId)
  const original = selected && containsCue(selected) ? selected : track.clips.find(containsCue)
  const clip = original ? structuredClone(original) : midiClip(cue, track.instrument)
  if (!original) {
    clip.name = track.name + ' take'
    clip.length = 1
  }
  const held = new Map<string, Omit<Note, 'length'>>()
  const captured: Note[] = []

  function press(key: string, pitch: number, velocity: number, beat: number) {
    if (held.has(key)) return
    held.set(key, { id: uid(), beat: Math.max(cue, beat) - clip.start, pitch, velocity })
  }

  function release(key: string, at: number) {
    const note = held.get(key)
    if (!note) return false
    held.delete(key)
    const length = Math.max(1 / 64, at - clip.start - note.beat)
    const end = note.beat + length
    if (end > clip.length) clip.length = Math.ceil(end * 4) / 4
    captured.push({ ...note, length })
    return true
  }

  function snapshot(): MidiClip {
    const notes = captured.map((note) => {
      const beat = straightBeat(clip, note.beat)
      const end = straightBeat(clip, note.beat + note.length)
      return { ...note, beat, length: end - beat }
    })
    return { ...clip, notes: [...clip.notes, ...notes] }
  }

  return {
    cue,
    press,
    release,
    snapshot,
    finish(at: number) {
      for (const key of held.keys()) release(key, at)
      return captured.length ? snapshot() : undefined
    },
  }
}
