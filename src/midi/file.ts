import { hasMidiNotes, type Project, type Track } from '../project/model'
import { usesPadEditor } from '../project/instruments'
import { midiNoteTiming } from '../project/swing'

const headerChunk = 0x4d546864
const trackChunk = 0x4d54726b
const maxDelta = 0x0fffffff
const exportPpq = 960

interface ImportedNote {
  tick: number
  end: number
  pitch: number
  velocity: number
}

interface Voice {
  tick: number
  pitch: number
  velocity: number
}

interface Channel {
  program?: number
  started: boolean
  sustain: boolean
  held: Map<number, { voices: Voice[]; first: number }>
  released: Voice[]
  notes: ImportedNote[]
}

interface ImportPart {
  name: string
  channel: number
  program?: number
  length: number
  notes: { beat: number; length: number; pitch: number; velocity: number }[]
}

class Reader {
  private offset = 0
  private view: DataView

  constructor(private bytes: Uint8Array) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  }

  get remaining() {
    return this.bytes.length - this.offset
  }

  take(length: number) {
    if (length > this.remaining) throw new Error('Truncated MIDI file.')
    const from = this.offset
    this.offset += length
    return this.bytes.subarray(from, this.offset)
  }

  byte() {
    if (!this.remaining) throw new Error('Truncated MIDI event.')
    return this.bytes[this.offset++]
  }

  uint(length: 2 | 4) {
    const from = this.offset
    this.take(length)
    return length === 2 ? this.view.getUint16(from) : this.view.getUint32(from)
  }

  vlq() {
    let value = 0
    for (let i = 0; i < 4; i++) {
      const byte = this.byte()
      value = value * 128 + (byte & 127)
      if (byte < 128) return value
    }
    throw new Error('Invalid MIDI delta or event length.')
  }
}

function nameOf(bytes: Uint8Array) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes).trim()
  } catch {
    return new TextDecoder('windows-1252').decode(bytes).trim()
  }
}

function addNote(channel: Channel, voice: Voice, tick: number) {
  if (tick > voice.tick) channel.notes.push({ ...voice, end: tick })
}

function releasePedal(channel: Channel, tick: number) {
  channel.sustain = false
  for (const note of channel.released) addNote(channel, note, tick)
  channel.released.length = 0
}

function endNotes(channel: Channel, tick: number) {
  for (const { voices, first } of channel.held.values()) {
    for (let i = first; i < voices.length; i++) addNote(channel, voices[i], tick)
  }
  channel.held.clear()
  releasePedal(channel, tick)
}

function parseTrack(bytes: Uint8Array) {
  const input = new Reader(bytes)
  const channels = new Map<number, Channel>()
  let name = ''
  let tick = 0
  let status = 0
  let initialTempo: number | undefined
  let tempoChanges = false
  let ended = false
  while (input.remaining && !ended) {
    tick += input.vlq()
    if (!Number.isSafeInteger(tick)) throw new Error('MIDI timing is out of range.')
    const event = input.byte()
    if (event >= 0xf0) {
      status = 0
      if (event === 0xf0 || event === 0xf7) {
        input.take(input.vlq())
        continue
      }
      if (event !== 0xff) throw new Error('Unsupported MIDI file event.')
      const type = input.byte()
      const value = input.take(input.vlq())
      if (type === 3 && !name) name = nameOf(value)
      if (type === 0x2f) {
        if (value.length) throw new Error('Invalid MIDI track end marker.')
        ended = true
      }
      if (type === 0x51 && value.length >= 3) {
        const micros = value[0] * 65536 + value[1] * 256 + value[2]
        if (!micros) throw new Error('Invalid MIDI tempo.')
        if (tick === 0) initialTempo = 60_000_000 / micros
        else tempoChanges = true
      }
      continue
    }
    if (event >= 128) status = event
    if (!status) throw new Error('MIDI running status is missing its channel event.')
    const first = event >= 128 ? input.byte() : event
    const kind = status >> 4
    const second = kind === 0xc || kind === 0xd ? 0 : input.byte()
    if (first > 127 || second > 127) throw new Error('Invalid MIDI channel data.')
    if (kind !== 8 && kind !== 9 && kind !== 0xb && kind !== 0xc) continue

    const key = status & 15
    let channel = channels.get(key)
    if (!channel) {
      channel = { started: false, sustain: false, held: new Map(), released: [], notes: [] }
      channels.set(key, channel)
    }

    if (kind === 0xc && !channel.started) channel.program = first
    else if (kind === 9 && second) {
      channel.started = true
      const notes = channel.held.get(first) ?? { voices: [], first: 0 }
      notes.voices.push({ tick, pitch: first, velocity: second })
      channel.held.set(first, notes)
    } else if (kind === 8 || kind === 9) {
      const notes = channel.held.get(first)
      const note = notes && notes.voices[notes.first++]
      if (notes?.first === notes?.voices.length) channel.held.delete(first)
      if (note && channel.sustain) channel.released.push(note)
      else if (note) addNote(channel, note, tick)
    } else if (kind === 0xb) {
      if (first === 64 && second >= 64) channel.sustain = true
      else if (first === 64 || first === 121) releasePedal(channel, tick)
      else if (first === 120 || first === 123) endNotes(channel, tick)
    }
  }
  if (!ended) throw new Error('MIDI track is missing its end marker.')
  for (const channel of channels.values()) endNotes(channel, tick)
  return { name, tick, channels, initialTempo, tempoChanges }
}

export function readMidiFile(bytes: Uint8Array, name: string) {
  const file = new Reader(bytes)
  if (file.remaining < 14 || file.uint(4) !== headerChunk)
    throw new Error('Choose a Standard MIDI File (.mid or .midi).')
  const header = new Reader(file.take(file.uint(4)))
  const format = header.uint(2)
  const count = header.uint(2)
  const ppq = header.uint(2)
  if (format !== 0 && format !== 1) throw new Error('Melodock imports MIDI formats 0 and 1.')
  if (!count || (format === 0 && count !== 1)) throw new Error('Invalid MIDI track count.')
  if (ppq & 0x8000) throw new Error('Choose a beat-based MIDI file. This file uses SMPTE timing.')
  if (!ppq) throw new Error('Invalid MIDI timing resolution.')

  const parts: ImportPart[] = []
  let initialTempo: number | undefined
  let tempoChanges = false
  let tracks = 0
  while (file.remaining) {
    const chunk = file.uint(4)
    const data = file.take(file.uint(4))
    if (chunk !== trackChunk) continue
    if (++tracks > count) throw new Error('MIDI track count does not match the header.')
    const track = parseTrack(data)
    initialTempo ??= track.initialTempo
    tempoChanges ||= track.tempoChanges
    const musical = [...track.channels].filter(([, channel]) => channel.notes.length)
    for (const [channel, data] of musical) {
      const base = track.name || (count === 1 ? name : name + ' · ' + tracks)
      parts.push({
        name: musical.length > 1 ? base + ' · Ch ' + (channel + 1) : base,
        channel,
        program: data.program,
        length: track.tick / ppq,
        notes: data.notes
          .sort((a, b) => a.tick - b.tick || a.pitch - b.pitch)
          .map((note) => ({
            beat: note.tick / ppq,
            length: (note.end - note.tick) / ppq,
            pitch: note.pitch,
            velocity: note.velocity / 127,
          })),
      })
    }
  }
  if (tracks !== count) throw new Error('MIDI track count does not match the header.')
  if (!parts.length) throw new Error('The MIDI file has no playable notes.')
  return { parts, bpm: initialTempo ?? 120, tempoChanges }
}

function vlq(value: number) {
  if (value < 0 || value > maxDelta)
    throw new Error('This MIDI event gap exceeds the file format limit.')
  const bytes = [value & 127]
  for (let rest = value >>> 7; rest; rest >>>= 7) bytes.unshift((rest & 127) | 128)
  return bytes
}

function meta(type: number, bytes: Uint8Array | number[]) {
  return [0xff, type, ...vlq(bytes.length), ...bytes]
}

function chunk(type: number, payload: number[]) {
  const bytes = new Uint8Array(8 + payload.length)
  const view = new DataView(bytes.buffer)
  view.setUint32(0, type)
  view.setUint32(4, payload.length)
  bytes.set(payload, 8)
  return bytes
}

function encodedTrack(track: Track, channel: number) {
  const events: { tick: number; on: boolean; pitch: number; velocity: number }[] = []
  let end = 0
  for (const clip of track.clips) {
    if (clip.kind !== 'midi') continue
    for (const note of clip.notes) {
      if (note.velocity <= 0) continue
      const { beat, end } = midiNoteTiming(clip, note)
      const tick = Math.round((clip.start + beat) * exportPpq)
      const off = Math.max(tick + 1, Math.round((clip.start + end) * exportPpq))
      events.push({
        tick,
        on: true,
        pitch: note.pitch,
        velocity: Math.max(1, Math.round(note.velocity * 127)),
      })
      events.push({ tick: off, on: false, pitch: note.pitch, velocity: 0 })
    }
    end = Math.max(end, Math.round((clip.start + clip.length) * exportPpq))
  }
  const bytes = [0, ...meta(3, new TextEncoder().encode(track.name))]
  if (
    track.midiProgram !== undefined &&
    (!usesPadEditor(track.instrument) || track.midiChannel === channel)
  )
    bytes.push(0, 0xc0 + channel, track.midiProgram)
  let previous = 0
  for (const event of events.sort((a, b) => a.tick - b.tick || Number(a.on) - Number(b.on))) {
    bytes.push(
      ...vlq(event.tick - previous),
      (event.on ? 0x90 : 0x80) + channel,
      event.pitch,
      event.velocity,
    )
    previous = event.tick
  }
  bytes.push(...vlq(Math.max(0, end - previous)), ...meta(0x2f, []))
  return chunk(trackChunk, bytes)
}

export function writeMidiFile(project: Project, trackId?: string) {
  const tracks = project.tracks.filter(
    (track) => (!trackId || track.id === trackId) && hasMidiNotes(track),
  )
  if (!tracks.length) throw new Error('Add or select a track with MIDI notes to export.')
  const count = tracks.length + 1
  if (count > 65535) throw new Error('This project exceeds the MIDI track count limit.')
  const preferred = tracks.map((track) => (usesPadEditor(track.instrument) ? 9 : track.midiChannel))
  const taken = new Set(preferred)
  const pitched = Array.from({ length: 16 }, (_, channel) => channel).filter(
    (channel) => channel !== 9,
  )
  const spare = pitched.filter((channel) => !taken.has(channel))
  let next = 0
  const trackData = tracks.map((track, i) => {
    const channel = preferred[i] ?? spare[next] ?? pitched[next % pitched.length]
    if (preferred[i] === undefined) next++
    return encodedTrack(track, channel)
  })
  const tempo = Math.round(60_000_000 / project.bpm)
  const conductor = chunk(trackChunk, [
    0,
    ...meta(0x51, [tempo >>> 16, (tempo >>> 8) & 255, tempo & 255]),
    0,
    ...meta(0x58, [4, 2, 24, 8]),
    0,
    ...meta(0x2f, []),
  ])
  const header = chunk(headerChunk, [
    0,
    1,
    count >>> 8,
    count & 255,
    exportPpq >>> 8,
    exportPpq & 255,
  ])
  const chunks = [header, conductor, ...trackData]
  const data = new Uint8Array(chunks.reduce((size, bytes) => size + bytes.length, 0))
  let offset = 0
  for (const bytes of chunks) {
    data.set(bytes, offset)
    offset += bytes.length
  }
  return data
}
