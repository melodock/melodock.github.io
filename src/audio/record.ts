export interface Capture {
  stop(): Promise<Blob>
}
export async function record(): Promise<Capture> {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
    throw new Error('Recording needs a supported browser on HTTPS or localhost.')
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  })
  const release = () => stream.getTracks().forEach((t) => t.stop())
  try {
    const recorder = new MediaRecorder(stream)
    const chunks: Blob[] = []
    const done = new Promise<Blob>((resolve, reject) => {
      recorder.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data)
      }
      recorder.onerror = () => {
        release()
        reject(new Error('Recording device failed.'))
      }
      recorder.onstop = () => {
        release()
        resolve(new Blob(chunks, { type: recorder.mimeType }))
      }
    })
    void done.catch(() => {})
    recorder.start()
    return {
      stop: () => {
        if (recorder.state !== 'inactive') recorder.stop()
        return done
      },
    }
  } catch (e) {
    release()
    throw e
  }
}
