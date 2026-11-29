import type { LibraryLoop, LoopPack } from '../project/loop-library'
import { seconds } from '../project/model'
import { playLoopVoice, renderLoopAudio, type LoopSource } from './loop-take'
import { copyAudioChannels, processPCM } from './assets'

async function loadLibraryLoop(
  context: AudioContext,
  loop: LibraryLoop,
  duration: number,
  signal: AbortSignal,
): Promise<LoopSource> {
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
  if (frames !== buffer.length)
    buffer = copyAudioChannels(
      context,
      await processPCM(buffer, 'stretch', frames, signal),
      buffer.sampleRate,
    )
  signal.throwIfAborted()
  return {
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
    },
  }
}

export async function previewLibraryLoop(
  context: AudioContext,
  destination: AudioNode,
  loop: LibraryLoop,
  pack: LoopPack,
  bpm: number,
  signal: AbortSignal,
) {
  const duration = seconds(pack.bars * 4, bpm)
  const [, source] = await Promise.all([
    context.resume(),
    loadLibraryLoop(context, loop, duration, signal),
  ])
  signal.throwIfAborted()
  const start = context.currentTime + 0.02
  const { node, fade, clipGain } = playLoopVoice(
    context,
    destination,
    source,
    start,
    start + duration,
    0,
  )
  await new Promise<void>((resolve) => {
    const stop = () => {
      const now = context.currentTime
      fade.gain.cancelScheduledValues(now)
      fade.gain.setTargetAtTime(0, now, 0.002)
      node.stop(now + 0.01)
    }
    node.onended = () => {
      signal.removeEventListener('abort', stop)
      node.disconnect()
      clipGain.disconnect()
      fade.disconnect()
      resolve()
    }
    signal.addEventListener('abort', stop, { once: true })
  })
}

export async function prepareLibraryLoop(
  context: AudioContext,
  loop: LibraryLoop,
  pack: LoopPack,
  bpm: number,
  signal: AbortSignal,
) {
  const duration = seconds(pack.bars * 4, bpm)
  const source = await loadLibraryLoop(context, loop, duration, signal)
  return renderLoopAudio(source, Math.round(duration * context.sampleRate), context.sampleRate)
}
