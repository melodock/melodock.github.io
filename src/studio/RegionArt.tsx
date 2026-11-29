import { useEffect, useRef } from 'react'
import { engine, waves } from '../project/session'
import { clipWave } from '../audio/region-render'
import type { Clip } from '../project/model'
import { clipAmplitude, fadeLevel, sourcePosition } from '../project/regions'
import { midiNoteTiming } from '../project/swing'

export function RegionArt({ clip, color }: { clip: Clip; color: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    function paint() {
      const width = Math.min(
        2400,
        Math.ceil(canvas.clientWidth * Math.min(window.devicePixelRatio, 2)),
      )
      const height = Math.ceil(canvas.clientHeight * Math.min(window.devicePixelRatio, 2))
      if (!width || !height) return
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = color
      if (clip.kind === 'audio') {
        const wave =
          clipWave(engine.buffers.get(clip.asset), clip.pitchSemitones) ?? waves.get(clip.asset)
        if (!wave) return
        const step = clip.seconds / width / wave.span
        const from = clip.offset / wave.span
        const gain = clipAmplitude(clip) / wave.max
        for (let x = 0; x < width; x++) {
          const column = clip.reversed ? width - x - 1 : x
          const a = Math.floor(from + column * step)
          const b = Math.min(wave.data.length / 2, Math.ceil(from + (column + 1) * step))
          let low = 0,
            high = 0
          for (let i = a; i < b; i++) {
            low = Math.min(low, wave.data[i * 2])
            high = Math.max(high, wave.data[i * 2 + 1])
          }
          const scale =
            gain * fadeLevel(clip, sourcePosition(clip, ((x + 0.5) / width) * clip.seconds))
          const top = Math.min(1, high * scale)
          const bottom = Math.max(-1, low * scale)
          ctx.fillRect(
            x,
            height * (0.5 - top * 0.49),
            1,
            Math.max(1, height * 0.49 * (top - bottom)),
          )
        }
      } else {
        if (!clip.notes.length) return
        let lowest = 127
        let highest = 0
        for (const { pitch } of clip.notes) {
          lowest = Math.min(lowest, pitch)
          highest = Math.max(highest, pitch)
        }
        const range = Math.max(12, highest - lowest + 1)
        const pitchOffset = (lowest + highest - range) / 2
        for (const n of clip.notes) {
          const { beat, end } = midiNoteTiming(clip, n)
          ctx.fillRect(
            (beat / clip.length) * width,
            height * (0.95 - (0.9 * (n.pitch - pitchOffset)) / range),
            Math.max(2, (width * (end - beat)) / clip.length),
            Math.max(2, height / 12),
          )
        }
      }
    }
    const observer = new ResizeObserver(paint)
    observer.observe(canvas)
    paint()
    return () => observer.disconnect()
  }, [clip, color])
  return <canvas ref={ref} className="region-art" aria-hidden="true" />
}
