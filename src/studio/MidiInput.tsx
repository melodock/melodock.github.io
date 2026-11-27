import { useEffect, useRef, useState } from 'react'
import { Cable } from 'lucide-react'
import { midiInput } from '../midi/input'
import { engine, fail, holdMidiInput } from '../project/session'

export function useMidiInput(trackId?: string) {
  const supported = typeof navigator.requestMIDIAccess === 'function'
  const [access, setAccess] = useState<MIDIAccess>()
  const [inputs, setInputs] = useState<MIDIInput[]>([])
  const [selection, setSelection] = useState<string>()
  const [opened, setOpened] = useState<MIDIInput>()
  const [waiting, setWaiting] = useState(false)
  const [error, setError] = useState('')
  const [pitches, setPitches] = useState<number[]>([])
  const requesting = useRef(false)
  const portId = selection ?? ''
  const port = inputs.find((input) => input.id === portId)
  const connected = !!port && port === opened

  function resumeAudio() {
    void engine.resume().catch(fail)
  }

  async function enable() {
    if (!supported || requesting.current) return
    requesting.current = true
    setWaiting(true)
    setError('')
    resumeAudio()
    try {
      setAccess(await navigator.requestMIDIAccess({ sysex: false }))
    } catch {
      setError('MIDI access was unavailable. Check the site permission and try again.')
    } finally {
      requesting.current = false
      setWaiting(false)
    }
  }

  useEffect(() => {
    if (!access) return
    const sync = () => {
      const connected = [...access.inputs.values()].filter((input) => input.state === 'connected')
      setInputs(connected)
      if (connected.length === 1) setSelection((current) => current ?? connected[0].id)
    }
    sync()
    access.addEventListener('statechange', sync)
    return () => access.removeEventListener('statechange', sync)
  }, [access])

  useEffect(() => {
    if (!port) return
    let active = true
    void port
      .open()
      .then(() => {
        if (active) {
          setOpened(port)
          setError('')
        }
      })
      .catch(() => {
        if (active)
          setError('Could not open this MIDI device. Reconnect it or choose a different input.')
      })
    return () => {
      active = false
      setOpened((current) => (current === port ? undefined : current))
      void port.close().catch(() => {})
    }
  }, [port])

  useEffect(() => {
    if (!connected || !port || !trackId) return
    const notes = new Map<string, { pitch: number; finish: (time?: number) => void }>()
    const showNotes = () => setPitches([...notes.values()].map(({ pitch }) => pitch))
    const receiver = midiInput({
      press(key, pitch, velocity, time) {
        notes.set(key, { pitch, finish: holdMidiInput(trackId, key, pitch, velocity, time) })
        showNotes()
      },
      release(key, time) {
        notes.get(key)?.finish(time)
        notes.delete(key)
        showNotes()
      },
    })
    const receive = (event: MIDIMessageEvent) => {
      if (event.data && port.state === 'connected') receiver.message(event.data, event.timeStamp)
    }
    port.addEventListener('midimessage', receive)
    return () => {
      port.removeEventListener('midimessage', receive)
      receiver.reset()
    }
  }, [connected, port, trackId])

  return {
    supported,
    enabled: !!access,
    waiting,
    enable,
    inputs,
    portId,
    port,
    connected,
    pitches,
    error,
    select(id: string) {
      setError('')
      setSelection(id)
      if (id) resumeAudio()
    },
  }
}

export function MidiInputSettings({
  input,
  trackName,
}: {
  input: ReturnType<typeof useMidiInput>
  trackName?: string
}) {
  if (!input.supported)
    return (
      <p>
        Hardware MIDI is unavailable in this browser. Use the computer keyboard or on-screen piano.
      </p>
    )

  let status = 'Connect a MIDI controller to see it here.'
  if (input.inputs.length) status = 'Choose an input device.'
  if (input.portId) status = 'MIDI device disconnected.'
  if (input.port) status = input.error ? 'Input unavailable.' : 'Opening MIDI device…'
  if (input.connected)
    status = trackName ? 'Playing ' + trackName : 'Select an instrument track to play.'

  return (
    <div className="midi-input-settings">
      {input.enabled ? (
        <>
          <label className="field">
            Input device
            <select value={input.portId} onChange={(event) => input.select(event.target.value)}>
              <option value="">Off</option>
              {input.portId && !input.port && (
                <option value={input.portId}>Disconnected device</option>
              )}
              {input.inputs.map((port) => (
                <option key={port.id} value={port.id}>
                  {port.name || port.manufacturer || 'MIDI device'}
                </option>
              ))}
            </select>
          </label>
          <p role="status">{status}</p>
        </>
      ) : (
        <>
          <p>Connect a MIDI controller to play and record the selected instrument track.</p>
          <button
            className="primary"
            type="button"
            disabled={input.waiting}
            onClick={() => void input.enable()}
          >
            <Cable aria-hidden="true" />{' '}
            {input.waiting ? 'Requesting access…' : 'Enable MIDI devices'}
          </button>
        </>
      )}
      {input.error && <p role="alert">{input.error}</p>}
    </div>
  )
}
