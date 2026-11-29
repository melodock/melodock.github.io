import type { AudioClip, Project } from '../project/model'
import { copyAudioChannels, makeWave, processPCM, type Wave } from './assets'
import { peakStride } from './pcm'
import { clipAmplitude, fadeLevel, sourcePosition } from '../project/regions'

const reversed = new WeakMap<AudioBuffer, AudioBuffer>()
const rendering = new WeakMap<AudioBuffer, Promise<void>>()
type PitchRender = { buffer: AudioBuffer; wave: Wave }
const pitched = new WeakMap<AudioBuffer, Map<number, PitchRender>>()
const pendingPitches = new WeakMap<AudioBuffer, Map<number, Promise<PitchRender>>>()

async function preparePitch(context: BaseAudioContext, source: AudioBuffer, semitones: number) {
  let renders = pitched.get(source)
  let pending = pendingPitches.get(source)
  if (!renders || !pending) {
    renders = new Map()
    pending = new Map()
    pitched.set(source, renders)
    pendingPitches.set(source, pending)
  }
  const cached = renders.get(semitones)
  if (cached) return cached
  let task = pending.get(semitones)
  if (!task) {
    task = processPCM(source, 'pitch', semitones)
      .then(({ channels, peaks }) => {
        const buffer = copyAudioChannels(context, channels, source.sampleRate)
        const result = { buffer, wave: makeWave(buffer, peaks) }
        renders.set(semitones, result)
        return result
      })
      .finally(() => pending.delete(semitones))
    pending.set(semitones, task)
  }
  return task
}

export async function prepareClipSource(
  context: BaseAudioContext,
  raw: AudioBuffer,
  clip: AudioClip,
) {
  const source = clip.pitchSemitones
    ? (await preparePitch(context, raw, clip.pitchSemitones)).buffer
    : raw
  if (clip.reversed) await prepareReverse(context, source)
}

export function clipWave(source: AudioBuffer | undefined, semitones: number | undefined) {
  if (source && semitones) return pitched.get(source)?.get(semitones)?.wave
}

export function clipBuffer(source: AudioBuffer, clip: AudioClip) {
  const buffer = clip.pitchSemitones
    ? pitched.get(source)?.get(clip.pitchSemitones)?.buffer
    : source
  if (!buffer)
    throw new Error('Transposed audio is unavailable. Reopen this session and try again.')
  return clip.reversed ? reverseBuffer(buffer) : buffer
}

export function prepareReverse(context: BaseAudioContext, source: AudioBuffer) {
  if (reversed.has(source)) return Promise.resolve()
  let pending = rendering.get(source)
  if (!pending) {
    pending = processPCM(source, 'reverse')
      .then((channels) => {
        const buffer = copyAudioChannels(context, channels, source.sampleRate)
        reversed.set(source, buffer)
      })
      .finally(() => rendering.delete(source))
    rendering.set(source, pending)
  }
  return pending
}

export async function prepareRegionSources(
  context: BaseAudioContext,
  project: Project,
  buffers: ReadonlyMap<string, AudioBuffer>,
) {
  for (const track of project.tracks) {
    for (const clip of track.clips) {
      if (clip.kind !== 'audio' || (!clip.reversed && !clip.pitchSemitones)) continue
      const source = buffers.get(clip.asset)
      if (!source) throw new Error('Missing audio for ' + clip.name)
      await prepareClipSource(context, source, clip)
    }
  }
}

export function reverseBuffer(buffer: AudioBuffer) {
  const result = reversed.get(buffer)
  if (!result) throw new Error('Reversed audio is unavailable. Reopen this session and try again.')
  return result
}

export function peakOfRegion(source: AudioBuffer, wave: Wave, clip: AudioClip) {
  const start = Math.max(0, Math.floor(clip.offset * source.sampleRate + 1e-7))
  const stop = Math.min(
    source.length,
    Math.ceil((clip.offset + clip.seconds) * source.sampleRate - 1e-7),
  )
  const firstWhole = Math.min(stop, Math.ceil(start / peakStride) * peakStride)
  const endWhole = Math.max(firstWhole, Math.floor(stop / peakStride) * peakStride)
  let peak = 0
  for (let channel = 0; channel < source.numberOfChannels; channel++) {
    const data = source.getChannelData(channel)
    for (let index = start; index < firstWhole; index++)
      peak = Math.max(peak, Math.abs(data[index]))
    for (let index = endWhole; index < stop; index++) peak = Math.max(peak, Math.abs(data[index]))
  }
  for (let frame = firstWhole; frame < endWhole; frame += peakStride) {
    const index = (frame / peakStride) * 2
    peak = Math.max(peak, Math.abs(wave.data[index]), Math.abs(wave.data[index + 1]))
  }
  return peak
}

export function scheduleClipGain(
  parameter: AudioParam,
  clip: AudioClip,
  when: number,
  elapsed: number,
  duration: number,
  rate = 1,
) {
  const amplitude = clipAmplitude(clip)
  const gainAt = (time: number) => amplitude * fadeLevel(clip, sourcePosition(clip, time))
  const start = elapsed * rate
  parameter.setValueAtTime(gainAt(start), when)
  if (!clip.fades) return
  const end = start + duration * rate
  const ramps = [clip.fades.low, clip.fades.high]
    .flatMap((ramp) => (ramp ? [ramp.start, ramp.end] : []))
    .map((position) =>
      clip.reversed ? clip.offset + clip.seconds - position : position - clip.offset,
    )
    .filter((point) => point > start && point < end)
    .sort((a, b) => a - b)
  for (const point of [...ramps, end]) {
    parameter.linearRampToValueAtTime(gainAt(point), when + (point - start) / rate)
  }
}
