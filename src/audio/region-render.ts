import type { AudioClip, Project } from '../project/model'
import { processPCM, type Wave } from './assets'
import { peakStride } from './pcm'
import { clipAmplitude, fadeLevel, sourcePosition } from '../project/regions'

const reversed = new WeakMap<AudioBuffer, AudioBuffer>()
const rendering = new WeakMap<AudioBuffer, Promise<void>>()

export function prepareReverse(context: BaseAudioContext, source: AudioBuffer) {
  if (reversed.has(source)) return Promise.resolve()
  let pending = rendering.get(source)
  if (!pending) {
    pending = processPCM(source, 'reverse')
      .then((channels) => {
        const buffer = context.createBuffer(
          source.numberOfChannels,
          source.length,
          source.sampleRate,
        )
        channels.forEach((channel, i) => buffer.copyToChannel(channel, i))
        reversed.set(source, buffer)
      })
      .finally(() => rendering.delete(source))
    rendering.set(source, pending)
  }
  return pending
}

export async function prepareReversedSources(
  context: BaseAudioContext,
  project: Project,
  buffers: ReadonlyMap<string, AudioBuffer>,
) {
  for (const track of project.tracks) {
    for (const clip of track.clips) {
      if (clip.kind !== 'audio' || !clip.reversed) continue
      const source = buffers.get(clip.asset)
      if (!source) throw new Error('Missing audio for ' + clip.name)
      await prepareReverse(context, source)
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
