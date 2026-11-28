import { beats, uid, type AudioClip } from '../project/model'
import { prepareFloatWave } from './assets'
import { scheduleClipGain } from './region-render'

export interface LoopSource {
  clip: AudioClip
  buffer: AudioBuffer
  offset: number
  rate: number
}

export interface CapturedPass {
  source: LoopSource
  trackId: string
  start: number
  end: number
  elapsed: number
}

export interface LoopTake {
  origin: number
  sampleRate: number
  passes: CapturedPass[]
}

export const loopEdge = 0.003

export function playLoopVoice(
  context: BaseAudioContext,
  destination: AudioNode,
  source: LoopSource,
  start: number,
  end: number,
  elapsed: number,
) {
  const node = context.createBufferSource()
  node.buffer = source.buffer
  node.playbackRate.value = source.rate
  const fade = context.createGain()
  const ramp = Math.min(loopEdge, (end - start) / 3)
  fade.gain.setValueAtTime(0, start)
  fade.gain.linearRampToValueAtTime(1, start + ramp)
  fade.gain.setValueAtTime(1, end - ramp)
  fade.gain.linearRampToValueAtTime(0, end)
  const clipGain = context.createGain()
  scheduleClipGain(clipGain.gain, source.clip, start, elapsed, end - start, source.rate)
  node.connect(clipGain).connect(fade).connect(destination)
  node.start(start, source.offset + elapsed * source.rate, (end - start) * source.rate)
  node.stop(end)
  return { node, fade, clipGain, ramp }
}

export async function renderLoopAudio(
  source: LoopSource,
  frames: number,
  sampleRate: number,
  elapsed = 0,
) {
  const channels = source.buffer.numberOfChannels
  if (frames * channels * 4 + 48 > 0xffffffff)
    throw new Error('This loop exceeds the RIFF WAV size limit.')
  const offline = new OfflineAudioContext(channels, frames, sampleRate)
  playLoopVoice(offline, offline.destination, source, 0, frames / sampleRate, elapsed)
  return prepareFloatWave(await offline.startRendering())
}

export async function renderLoopTake(
  { origin, sampleRate, passes }: LoopTake,
  bpm: number,
  at: number,
) {
  const assets = new Map<string, Awaited<ReturnType<typeof prepareFloatWave>>>()
  const clips = new Map<string, AudioClip[]>()
  const rendered = new Map<AudioClip, Map<string, string>>()
  for (const { source, trackId, start, end, elapsed } of passes) {
    const from = Math.round((start - origin) * sampleRate)
    const frames = Math.round((end - origin) * sampleRate) - from
    if (frames <= 0) continue
    let variants = rendered.get(source.clip)
    if (!variants) {
      variants = new Map()
      rendered.set(source.clip, variants)
    }
    const key = Math.round(elapsed * sampleRate) + '/' + frames
    let asset = variants.get(key)
    const duration = frames / sampleRate
    if (!asset) {
      const dry = { ...source, clip: { ...source.clip, gainDb: 0 } }
      asset = uid()
      assets.set(asset, await renderLoopAudio(dry, frames, sampleRate, elapsed))
      variants.set(key, asset)
    }
    const trackClips = clips.get(trackId) ?? []
    trackClips.push({
      kind: 'audio',
      id: uid(),
      name: source.clip.name + ' · Take',
      asset,
      start: at + beats(from / sampleRate, bpm),
      offset: 0,
      seconds: duration,
      gainDb: source.clip.gainDb,
    })
    clips.set(trackId, trackClips)
  }
  return { assets, clips }
}
