import { loopKeyMatch, type LibraryLoop, type LoopPack } from '../project/loop-library'
import type { MusicalKey } from '../project/musical-key'
import { seconds } from '../project/model'
import { playLoopVoice, renderLoopAudio, type LoopSource } from './loop-take'
import { copyAudioChannels, processPCM } from './assets'

interface LoopMatch {
  bpm: number
  key?: MusicalKey
}
export interface LibraryCue {
  when: number
  elapsed: number
}

const recentLoops = new WeakMap<AudioContext, Map<string, LoopSource>>()

async function loadLibraryLoop(
  context: AudioContext,
  loop: LibraryLoop,
  pack: LoopPack,
  { bpm, key }: LoopMatch,
  signal: AbortSignal,
): Promise<LoopSource> {
  const duration = seconds((loop.bars ?? pack.bars) * 4, bpm)
  const { sourceKey, semitones } = loopKeyMatch(pack, loop, key)
  let recent = recentLoops.get(context)
  if (!recent) recentLoops.set(context, (recent = new Map()))
  const cacheKey = [loop.file, bpm, semitones].join('/')
  signal.throwIfAborted()
  const cached = recent.get(cacheKey)
  if (cached) {
    recent.delete(cacheKey)
    recent.set(cacheKey, cached)
    return cached
  }
  let buffer: AudioBuffer
  try {
    const response = await fetch('../' + loop.file, { signal })
    if (!response.ok) throw new Error(String(response.status))
    buffer = await context.decodeAudioData(await response.arrayBuffer())
    if (buffer.duration <= 0) throw new Error('Empty audio')
  } catch (cause) {
    signal.throwIfAborted()
    throw new Error(
      'Could not load ' + loop.name + '. Connect once to make the sound available offline.',
      { cause },
    )
  }
  signal.throwIfAborted()
  const frames = Math.round(duration * buffer.sampleRate)
  if (frames * buffer.numberOfChannels * 4 + 48 > 0xffffffff)
    throw new Error('This loop exceeds the RIFF WAV size limit.')
  if (frames !== buffer.length || semitones)
    buffer = copyAudioChannels(
      context,
      await processPCM(buffer, 'loop', { frames, semitones }, signal),
      buffer.sampleRate,
    )
  signal.throwIfAborted()
  const source: LoopSource = {
    buffer,
    offset: 0,
    rate: 1,
    clip: {
      kind: 'audio',
      id: loop.file,
      name: loop.name,
      asset: loop.file,
      offset: 0,
      seconds: buffer.duration,
      start: 0,
      sourceKey,
    },
  }
  recent.set(cacheKey, source)
  if (recent.size > 12) recent.delete(recent.keys().next().value!)
  return source
}

export async function previewLibraryLoops(
  context: AudioContext,
  destination: AudioNode,
  loops: readonly LibraryLoop[],
  pack: LoopPack,
  match: LoopMatch,
  signal: AbortSignal,
  getCue: (bars: number) => LibraryCue | undefined,
) {
  const bars = loops[0].bars ?? pack.bars
  const duration = seconds(bars * 4, match.bpm)
  const [, sources] = await Promise.all([
    context.resume(),
    Promise.all(loops.map((loop) => loadLibraryLoop(context, loop, pack, match, signal))),
  ])
  signal.throwIfAborted()
  const cue = getCue(bars)
  const start = cue?.when ?? context.currentTime + 0.02
  const elapsed = cue?.elapsed ?? 0
  const preview = context.createGain()
  preview.gain.value = cue ? 0.65 : 1
  preview.connect(destination)
  const voices = sources.flatMap((source) => {
    const wrap = start + duration - elapsed
    const first = playLoopVoice(context, preview, source, start, wrap, elapsed)
    return elapsed > 0
      ? [first, playLoopVoice(context, preview, source, wrap, start + duration, 0)]
      : [first]
  })
  await new Promise<void>((resolve) => {
    const stop = () => {
      const now = context.currentTime
      preview.gain.setTargetAtTime(0, now, 0.002)
      for (const { node } of voices) node.stop(now + 0.01)
    }
    const finish = () => {
      signal.removeEventListener('abort', stop)
      for (const { node, clipGain, fade } of voices) {
        node.disconnect()
        clipGain.disconnect()
        fade.disconnect()
      }
      preview.disconnect()
      resolve()
    }
    // Stops scheduled before a voice begins still fire the ended event.
    voices.at(-1)!.node.onended = finish
    signal.addEventListener('abort', stop, { once: true })
  })
}

export async function prepareLibraryLoop(
  context: AudioContext,
  loop: LibraryLoop,
  pack: LoopPack,
  match: LoopMatch,
  signal: AbortSignal,
) {
  const source = await loadLibraryLoop(context, loop, pack, match, signal)
  const frames = Math.round(seconds((loop.bars ?? pack.bars) * 4, match.bpm) * context.sampleRate)
  return {
    ...(await renderLoopAudio(source, frames, context.sampleRate)),
    sourceKey: source.clip.sourceKey,
  }
}
