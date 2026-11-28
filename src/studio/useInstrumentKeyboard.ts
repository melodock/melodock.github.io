import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { drumPads } from '../project/drums'
import type { Track } from '../project/model'
import { captureMidiNote, engine, fail, releaseMidiNote } from '../project/session'

export const pianoLetters = 'AWSEDFTGYHUJK'
const minimumAuditionMs = 65

type Voice = {
  pitch: number
  trackId: string
  audio: AbortController
  ready: Promise<number>
  down: boolean
  timer?: number
}

export function useInstrumentKeyboard(
  track: Track | undefined,
  drums: boolean,
  octave: number,
  velocity: number,
) {
  const voices = useRef(new Map<string, Voice>())
  const [pressed, setPressed] = useState<{ trackId?: string; pitches: number[] }>({ pitches: [] })
  const trackId = track?.id

  function stop(key: string, voice: Voice) {
    window.clearTimeout(voice.timer)
    voice.audio.abort()
    if (voices.current.get(key) === voice) voices.current.delete(key)
  }

  function updatePressed() {
    setPressed({
      trackId,
      pitches: [...voices.current.values()].flatMap((v) => (v.down ? [v.pitch] : [])),
    })
  }

  const keydown = useEffectEvent((event: KeyboardEvent) => {
    if (
      !trackId ||
      event.defaultPrevented ||
      event.repeat ||
      event.isComposing ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.shiftKey ||
      document.querySelector('dialog[open]') ||
      (event.target instanceof HTMLElement &&
        event.target.closest(
          'input,select,textarea,[contenteditable]:not([contenteditable=false])',
        ))
    )
      return
    const letter = event.code.startsWith('Key') ? event.code.slice(3) : event.key.toUpperCase()
    const key = 'key:' + (event.code || letter)
    if (drums) {
      const pad = drumPads.find((p) => p.key === letter)
      if (!pad) return
      event.preventDefault()
      captureMidiNote(trackId, key, pad.pitch, velocity)
      releaseMidiNote(trackId, key)
      void engine.holdNote(trackId, pad.pitch, velocity).catch(fail)
      return
    }
    const index = pianoLetters.indexOf(letter)
    if (letter.length !== 1 || index < 0 || octave + index > 127) return
    event.preventDefault()
    const existing = voices.current.get(key)
    if (existing?.down) return
    if (existing) stop(key, existing)
    const pitch = octave + index
    captureMidiNote(trackId, key, pitch, velocity)
    const audio = new AbortController()
    const ready = engine
      .holdNote(trackId, pitch, velocity, audio.signal)
      .catch(fail)
      .then(() => performance.now())
    voices.current.set(key, { pitch, trackId, audio, ready, down: true })
    updatePressed()
  })

  const keyup = useEffectEvent((event: KeyboardEvent) => {
    const key = 'key:' + (event.code || event.key.toUpperCase())
    const voice = voices.current.get(key)
    if (!voice?.down) return
    voice.down = false
    releaseMidiNote(voice.trackId, key)
    updatePressed()
    void voice.ready.then((startedAt) => {
      if (voice.audio.signal.aborted) return
      voice.timer = window.setTimeout(
        () => stop(key, voice),
        Math.max(0, minimumAuditionMs - (performance.now() - startedAt)),
      )
    })
  })

  const clear = useEffectEvent(() => {
    if (!voices.current.size) return
    for (const [key, voice] of voices.current) {
      if (voice.down) releaseMidiNote(voice.trackId, key)
      stop(key, voice)
    }
    setPressed({ pitches: [] })
  })

  useEffect(() => {
    if (!trackId) return
    const down = (event: KeyboardEvent) => keydown(event)
    const up = (event: KeyboardEvent) => keyup(event)
    const blur = () => clear()
    const visibility = () => {
      if (document.hidden) clear()
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
      document.removeEventListener('visibilitychange', visibility)
      clear()
    }
  }, [trackId, track?.instrument, drums])

  return pressed.trackId === trackId ? pressed.pitches : []
}
