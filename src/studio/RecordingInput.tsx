import { useEffect, useRef, useState } from 'react'
import { canRecord, inputGainLimit, type RecordingInput } from '../audio/record'
import { clamp, type Track } from '../project/model'
import { configureRecordingInput, recordingPeak } from '../project/session'
import { Dialog, Field } from './controls'

export function RecordingMeter() {
  const meter = useRef<HTMLMeterElement>(null)
  useEffect(() => {
    let frame = 0
    const node = meter.current!
    const measure = () => {
      const peak = recordingPeak()
      node.value = clamp(20 * Math.log10(peak), -60, 0)
      frame = requestAnimationFrame(measure)
    }
    measure()
    return () => cancelAnimationFrame(frame)
  }, [])
  return (
    <span className="recording-meter">
      <span>Input</span>
      <meter
        ref={meter}
        min={-60}
        max={0}
        low={-42}
        high={-3}
        optimum={-12}
        value={-60}
        aria-label="Recording input peak in dBFS"
      />
    </span>
  )
}

export function RecordingInputSettings({
  input,
  active,
  tracks,
  target,
  setTarget,
  close,
}: {
  input: RecordingInput
  active: boolean
  tracks: Track[]
  target: string
  setTarget: (trackId: string) => void
  close: () => void
}) {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const [deviceError, setDeviceError] = useState('')
  const supported = canRecord()
  useEffect(() => {
    const media = navigator.mediaDevices
    if (!supported || !media?.enumerateDevices) return
    let open = true
    let request = 0
    const refresh = async () => {
      const id = ++request
      try {
        const items = await media.enumerateDevices()
        if (!open || id !== request) return
        setDevices(
          items.filter(
            ({ kind, deviceId }) => kind === 'audioinput' && deviceId && deviceId !== 'default',
          ),
        )
        setDeviceError('')
      } catch {
        if (open && id === request)
          setDeviceError('Input list unavailable. You can still use the system default.')
      }
    }
    void refresh()
    media.addEventListener('devicechange', refresh)
    return () => {
      open = false
      media.removeEventListener('devicechange', refresh)
    }
  }, [supported])

  const visibleDevice = devices.some(({ deviceId }) => deviceId === input.deviceId)
  return (
    <Dialog title="Recording input" className="recording-settings" close={close}>
      <p className="automation-help">
        {supported
          ? 'The microphone opens when you record. Your browser may show device names only after you allow access.'
          : 'Recording needs a supported browser on HTTPS or localhost.'}
      </p>
      <div className="recording-fields">
        <label className="field">
          Input device
          <select
            disabled={!supported || active}
            value={input.deviceId}
            onChange={(event) => configureRecordingInput({ deviceId: event.currentTarget.value })}
          >
            <option value="">System default</option>
            {input.deviceId && !visibleDevice && (
              <option value={input.deviceId}>Previously selected input</option>
            )}
            {devices.map(({ deviceId, label }, index) => (
              <option key={deviceId} value={deviceId}>
                {label || 'Input ' + (index + 1)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Record into
          <select
            disabled={!supported || active}
            value={target}
            onChange={(event) => setTarget(event.currentTarget.value)}
          >
            <option value="">New audio track</option>
            {tracks.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <Field
          label="Input gain (dB)"
          disabled={!supported}
          min={-inputGainLimit}
          max={inputGainLimit}
          value={input.gainDb}
          onCommit={(gainDb) => configureRecordingInput({ gainDb })}
        />
        <label className="recording-monitor">
          <input
            type="checkbox"
            disabled={!supported}
            checked={input.monitor}
            onChange={(event) => configureRecordingInput({ monitor: event.currentTarget.checked })}
          />
          Monitor while recording
        </label>
      </div>
      {deviceError && <p role="status">{deviceError}</p>}
      {active && <RecordingMeter />}
      <p className="automation-help">Use headphones for monitoring to avoid feedback.</p>
    </Dialog>
  )
}
