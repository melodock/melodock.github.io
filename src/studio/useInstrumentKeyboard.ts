import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { drumPads } from '../project/drums'
import { pitchName, type Track } from '../project/model'
import { captureMidiNote, engine, fail, releaseMidiNote } from '../project/session'

export const pianoLetters = 'AWSEDFTGYHUJK'
const upperKeys = [
  ['Digit1', '1'],
  ['Digit2', '2'],
  ['Digit3', '3'],
  ['Digit4', '4'],
  ['Digit5', '5'],
  ['Digit6', '6'],
  ['Digit7', '7'],
  ['Digit8', '8'],
  ['Digit9', '9'],
  ['Digit0', '0'],
  ['Minus', '-'],
  ['Equal', '='],
] as const
export const pianoUpperLabels = upperKeys.map(([, label]) => label).join(' ')
export const pianoKeyLabels = [...pianoLetters, ...upperKeys.map(([, label]) => label)]
export const highestKeyboardOctave = 120
export const keyboardTop = (bottom: number) => Math.min(127, bottom + pianoKeyLabels.length - 1)
export const keyboardRange = (bottom: number) =>
  pitchName(bottom) + '–' + pitchName(keyboardTop(bottom))
const noteOffsets = new Map([...pianoLetters].map((letter, index) => [letter, index]))
upperKeys.forEach(([code, label], index) => {
  noteOffsets.set(code, pianoLetters.length + index)
  noteOffsets.set(label, pianoLetters.length + index)
})
const minimumAuditionMs = 65

function physicalKey(event: KeyboardEvent) {
  const { code } = event
  if (code.startsWith('Key')) return code.slice(3)
  return code && code !== 'Unidentified' ? code : event.key.toUpperCase()
}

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
  shiftOctave: (direction: -1 | 1) => void,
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
    const physical = physicalKey(event)
    const key = 'key:' + physical
    if (drums) {
      const pad = drumPads.find((p) => p.key === physical)
      if (!pad) return
      event.preventDefault()
      captureMidiNote(trackId, key, pad.pitch, velocity)
      releaseMidiNote(trackId, key)
      void engine.holdNote(trackId, pad.pitch, velocity).catch(fail)
      return
    }
    if (physical === 'Z' || physical === 'X') {
      event.preventDefault()
      shiftOctave(physical === 'Z' ? -1 : 1)
      return
    }
    const index = noteOffsets.get(physical)
    if (index === undefined || octave + index > 127) return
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
    const key = 'key:' + physicalKey(event)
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
