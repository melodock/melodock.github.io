import {
  getInstrument,
  instruments,
  isDrumKit,
  isSampledInstrument,
  type InstrumentId,
  type SampledInstrumentId,
} from '../project/instruments'
import zones from '../project/sample-zones.json'
import demoBanks from '../project/demo-banks.json'
import type { Project } from '../project/model'
import { drumPadFor } from '../project/drums'
import { prepareDrumKit } from './drums'

const loaded = new Map<SampledInstrumentId, AudioBuffer>()
const loading = new Map<SampledInstrumentId, Promise<void>>()
const compactBanks = new Set(demoBanks)

async function decodeBank(
  context: BaseAudioContext,
  id: SampledInstrumentId,
  format: 'flac' | 'wav',
) {
  const response = await fetch('../instruments/' + id + '.' + format)
  if (!response.ok) throw new Error('Could not download the instrument.')
  return context.decodeAudioData(await response.arrayBuffer())
}

async function loadBank(context: BaseAudioContext, id: SampledInstrumentId) {
  if (compactBanks.has(id)) {
    try {
      return await decodeBank(context, id, 'flac')
    } catch {
      // Self-hosted deployments and browsers with an older decoder can use the original WAV.
    }
  }
  return decodeBank(context, id, 'wav')
}

export function instrumentReady(id: InstrumentId | undefined) {
  return !isSampledInstrument(id) || loaded.has(id)
}

export async function prepareInstrument(context: BaseAudioContext, id: InstrumentId | undefined) {
  if (!isSampledInstrument(id)) {
    if (isDrumKit(id)) prepareDrumKit(context, id)
    return
  }
  if (loaded.has(id)) return
  let task = loading.get(id)
  if (!task) {
    task = loadBank(context, id)
      .then((buffer) => {
        loaded.set(id, buffer)
      })
      .catch(() => {
        throw new Error(
          'Could not load ' +
            getInstrument(id).name +
            '. Open it online to make it available offline.',
        )
      })
      .finally(() => loading.delete(id))
    loading.set(id, task)
  }
  await task
}

export function prepareProjectInstruments(
  context: BaseAudioContext,
  project?: Project,
  recordTrack?: string,
) {
  return Promise.all(
    (project?.tracks ?? [])
      .filter(
        (track) =>
          track.id === recordTrack ||
          track.clips.some((clip) => clip.kind === 'midi' && clip.notes.length),
      )
      .map((track) => prepareInstrument(context, track.instrument)),
  )
}

export function sampleVoice(
  context: BaseAudioContext,
  target: AudioNode,
  id: SampledInstrumentId,
  pitch: number,
  velocity: number,
  start: number,
  duration?: number,
  elapsed = 0,
) {
  const buffer = loaded.get(id)
  if (!buffer) throw new Error('Instrument samples are not ready.')
  const drums = isDrumKit(id)
  const root = drums ? drumPadFor(pitch)?.pitch : pitch
  if (root === undefined) return
  const layer = Number(velocity >= 0.68)
  const sample = zones[id].reduce((nearest, candidate) => {
    const distance = Math.abs(candidate.pitch - root)
    const nearestDistance = Math.abs(nearest.pitch - root)
    if (distance < nearestDistance) return candidate
    if (candidate.pitch === nearest.pitch && candidate.layer === layer) return candidate
    return nearest
  })
  const rate = 2 ** ((root - sample.pitch) / 12)
  const available = sample.duration / rate - elapsed
  if (available <= 0) return
  const length = Math.min(duration ?? Infinity, available)
  const source = context.createBufferSource()
  const gain = context.createGain()
  const level = velocity * 0.64
  const attack = Math.min(0.004, length / 3)
  const release = instruments[id].release
  source.buffer = buffer
  source.playbackRate.value = rate
  gain.gain.setValueAtTime(0, start)
  gain.gain.linearRampToValueAtTime(level, start + attack)
  if (length < available) {
    const decay = Math.min(release, length / 3)
    gain.gain.setValueAtTime(level, start + length - decay)
    gain.gain.linearRampToValueAtTime(0, start + length)
  }
  source.connect(gain).connect(target)
  source.onended = () => {
    source.disconnect()
    gain.disconnect()
  }
  source.start(start, sample.start + elapsed * rate, length * rate)
  return {
    source,
    release() {
      if (drums) return
      const now = context.currentTime
      const end = Math.min(start + length, now + release)
      if (end <= now) return
      gain.gain.cancelScheduledValues(now)
      gain.gain.setValueAtTime(level * Math.min(1, Math.max(0, now - start) / attack), now)
      gain.gain.linearRampToValueAtTime(0, end)
      source.stop(end)
    },
  }
}
