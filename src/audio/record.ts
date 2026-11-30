export interface Capture {
  finished: Promise<Blob>
  stop(): Promise<Blob>
  peak?(): number
  configure?(input: RecordingInput): void
}

export interface RecordingInput {
  deviceId: string
  gainDb: number
  monitor: boolean
}

export const defaultRecordingInput: RecordingInput = { deviceId: '', gainDb: 0, monitor: false }
export const inputGainLimit = 24

export function canRecord() {
  return (
    typeof navigator.mediaDevices?.getUserMedia === 'function' &&
    typeof window.MediaRecorder === 'function'
  )
}

function prepareInput(context: AudioContext, stream: MediaStream, settings: RecordingInput) {
  const channels = stream.getAudioTracks()[0].getSettings().channelCount === 1 ? 1 : 2
  const source = context.createMediaStreamSource(stream)
  const level = context.createGain()
  const monitor = context.createGain()
  const destination = context.createMediaStreamDestination()
  destination.channelCount = channels
  const split = context.createChannelSplitter(channels)
  const meters = Array.from({ length: channels }, (_, channel) => {
    const meter = context.createAnalyser()
    meter.fftSize = 512
    split.connect(meter, channel)
    return meter
  })
  const samples = new Float32Array(512)
  const gain = (db: number) => 10 ** (db / 20)
  level.gain.value = gain(settings.gainDb)
  monitor.gain.value = Number(settings.monitor)
  source.connect(level).connect(destination)
  level.connect(split)
  level.connect(monitor).connect(context.destination)
  return {
    stream: destination.stream,
    peak() {
      let peak = 0
      for (const meter of meters) {
        meter.getFloatTimeDomainData(samples)
        for (const sample of samples) peak = Math.max(peak, Math.abs(sample))
      }
      return peak
    },
    configure({ gainDb, monitor: enabled }: RecordingInput) {
      level.gain.setTargetAtTime(gain(gainDb), context.currentTime, 0.005)
      monitor.gain.setTargetAtTime(Number(enabled), context.currentTime, 0.005)
    },
    dispose() {
      for (const node of [source, level, monitor, split, ...meters]) node.disconnect()
      destination.stream.getTracks().forEach((track) => track.stop())
    },
  }
}

export async function record(
  signal?: AbortSignal,
  options?: { context: AudioContext; input: RecordingInput },
): Promise<Capture> {
  if (!canRecord()) throw new Error('Recording needs a supported browser on HTTPS or localhost.')
  signal?.throwIfAborted()
  const deviceId = options?.input.deviceId
  const stream = await navigator.mediaDevices
    .getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        deviceId: deviceId ? { exact: deviceId } : undefined,
      },
    })
    .catch((error: unknown) => {
      if (
        deviceId &&
        error instanceof DOMException &&
        ['OverconstrainedError', 'NotFoundError'].includes(error.name)
      )
        throw new Error(
          'The selected recording input is unavailable. Choose another input or use the system default.',
        )
      throw error
    })
  const tracks = stream.getTracks()
  let input: ReturnType<typeof prepareInput> | undefined
  const release = () => {
    input?.dispose()
    tracks.forEach((track) => track.stop())
  }
  try {
    signal?.throwIfAborted()
    if (options) input = prepareInput(options.context, stream, options.input)
    const recorder = new MediaRecorder(input?.stream ?? stream)
    const chunks: Blob[] = []
    let cancel!: () => void
    let finishWithError!: (error: unknown) => void
    const cleanup = () => {
      signal?.removeEventListener('abort', cancel)
      for (const track of tracks) track.removeEventListener('ended', stop)
      recorder.ondataavailable = recorder.onerror = recorder.onstop = null
      release()
    }
    const stop = () => {
      try {
        if (recorder.state !== 'inactive') recorder.stop()
      } catch (error) {
        finishWithError(error)
      }
      return finished
    }
    const finished = new Promise<Blob>((resolve, reject) => {
      finishWithError = (error) => {
        cleanup()
        reject(error)
      }
      cancel = () => finishWithError(signal?.reason)
      recorder.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data)
      }
      recorder.onerror = () => finishWithError(new Error('Recording device failed.'))
      recorder.onstop = () => {
        cleanup()
        resolve(new Blob(chunks, { type: recorder.mimeType }))
      }
    })
    void finished.catch(() => {})
    recorder.start()
    signal?.addEventListener('abort', cancel, { once: true })
    for (const track of tracks) track.addEventListener('ended', stop, { once: true })
    return {
      finished,
      stop,
      peak: input?.peak,
      configure: input?.configure,
    }
  } catch (e) {
    release()
    throw e
  }
}
