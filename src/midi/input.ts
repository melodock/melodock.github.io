interface NoteActions {
  press(key: string, pitch: number, velocity: number, time?: number): void
  release(key: string, time?: number): void
}

export function midiInput({ press, release }: NoteActions) {
  const notes = new Map<string, { channel: number; down: boolean }>()
  const sustained = new Set<number>()

  function end(key: string, time?: number) {
    notes.delete(key)
    release(key, time)
  }

  return {
    message(bytes: Uint8Array, time: number) {
      if (bytes.length !== 3) return
      const [status, value, amount] = bytes
      if (value > 127 || amount > 127) return
      const channel = status & 0x0f
      const command = status & 0xf0
      const key = 'midi:' + channel + ':' + value

      if (command === 0x90 && amount > 0) {
        if (notes.has(key)) end(key, time)
        notes.set(key, { channel, down: true })
        press(key, value, amount / 127, time)
      } else if (command === 0x80 || command === 0x90) {
        const note = notes.get(key)
        if (!note) return
        if (sustained.has(channel)) note.down = false
        else end(key, time)
      } else if (command === 0xb0) {
        if (value === 64 && amount >= 64) {
          sustained.add(channel)
        } else if (value === 64 || value === 121) {
          sustained.delete(channel)
          for (const [active, note] of notes) {
            if (note.channel === channel && !note.down) end(active, time)
          }
        } else if (value === 120 || value === 123) {
          sustained.delete(channel)
          for (const [active, note] of notes) {
            if (note.channel === channel) end(active, time)
          }
        }
      }
    },

    reset() {
      for (const key of notes.keys()) end(key)
      sustained.clear()
    },
  }
}
