export interface Capture {
  finished: Promise<Blob>
  stop(): Promise<Blob>
}

export function canRecord() {
  return (
    typeof navigator.mediaDevices?.getUserMedia === 'function' &&
    typeof window.MediaRecorder === 'function'
  )
}

export async function record(signal?: AbortSignal): Promise<Capture> {
  if (!canRecord()) throw new Error('Recording needs a supported browser on HTTPS or localhost.')
  signal?.throwIfAborted()
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  })
  const release = () => stream.getTracks().forEach((t) => t.stop())
  try {
    signal?.throwIfAborted()
    const recorder = new MediaRecorder(stream)
    const chunks: Blob[] = []
    let cancel!: () => void
    let finishWithError!: (error: unknown) => void
    const cleanup = () => {
      signal?.removeEventListener('abort', cancel)
      recorder.ondataavailable = recorder.onerror = recorder.onstop = null
      release()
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
    return {
      finished,
      stop: () => {
        try {
          if (recorder.state !== 'inactive') recorder.stop()
        } catch (error) {
          finishWithError(error)
        }
        return finished
      },
    }
  } catch (e) {
    release()
    throw e
  }
}
