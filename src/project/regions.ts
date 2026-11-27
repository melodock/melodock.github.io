import { clamp, type AudioClip } from './model'

type PlaybackEdge = 'in' | 'out'
export const clipGainLimit = 60
export const normalizationTarget = -1

function sourceEdge(clip: AudioClip, edge: PlaybackEdge) {
  return (edge === 'in') !== Boolean(clip.reversed) ? 'low' : 'high'
}

export function fadeDuration(clip: AudioClip, edge: PlaybackEdge) {
  const side = sourceEdge(clip, edge)
  const ramp = clip.fades?.[side]
  if (!ramp) return 0
  const span = side === 'low' ? ramp.end - clip.offset : clip.offset + clip.seconds - ramp.start
  return clamp(span, 0, clip.seconds)
}

export function setFade(clip: AudioClip, edge: PlaybackEdge, duration: number): AudioClip {
  const side = sourceEdge(clip, edge)
  const fades = { ...clip.fades }
  if (duration <= 0) {
    delete fades[side]
  } else if (side === 'low') {
    const end = Math.min(
      clip.offset + Math.min(duration, clip.seconds),
      fades.high?.start ?? Infinity,
    )
    if (end > clip.offset) fades.low = { start: clip.offset, end }
  } else {
    const end = clip.offset + clip.seconds
    const start = Math.max(end - Math.min(duration, clip.seconds), fades.low?.end ?? 0)
    if (start < end) fades.high = { start, end }
  }
  return { ...clip, fades: fades.low || fades.high ? fades : undefined }
}

export function sourcePosition(clip: AudioClip, elapsed: number) {
  return clip.offset + (clip.reversed ? clip.seconds - elapsed : elapsed)
}

export function clipAmplitude(clip: AudioClip) {
  return 10 ** ((clip.gainDb ?? 0) / 20)
}

export function fadeLevel(clip: AudioClip, position: number) {
  const { low, high } = clip.fades ?? {}
  if (low && position <= low.end) return clamp((position - low.start) / (low.end - low.start), 0, 1)
  if (high && position >= high.start)
    return clamp((high.end - position) / (high.end - high.start), 0, 1)
  return 1
}

export function resizeAudioClip(clip: AudioClip, seconds: number): AudioClip {
  const offset = clip.reversed ? Math.max(0, clip.offset + clip.seconds - seconds) : clip.offset
  return { ...clip, offset, seconds }
}
