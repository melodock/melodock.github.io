import { useEffect, useLayoutEffect, useMemo, useRef, type PointerEvent } from 'react'
import { eqResponse, type EqSpectrum } from '../audio/parametric-eq'
import type { EffectStage } from '../audio/effects'
import type { ParametricEq } from '../project/effects'
import { clamp } from '../project/model'
import { eqHasGain, eqMaxHz, eqMinHz, type EqBand } from '../project/parametric-eq'
import { engine } from '../project/session'
import { drawEqPlot, inset, plotDb, plotHz, plotX, plotY, readSpectrum } from './eq-plot'

export type SpectrumMode = 'off' | 'before' | 'after' | 'both'

type Props = {
  effect: ParametricEq
  trackId: string
  selectedId?: string
  mode: SpectrumMode
  bypassed: boolean
  select: (id: string) => void
  add: (frequency: number, gain: number) => void
  adjust: (band: EqBand, commit: boolean) => void
  cancel: () => void
}

type Drag = {
  pointer: number
  original: EqBand
  x: number
  y: number
  next?: EqBand
}

export function EqPlot({
  effect,
  trackId,
  selectedId,
  mode,
  bypassed,
  select,
  add,
  adjust,
  cancel,
}: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const markers = useRef<HTMLDivElement>(null)
  const repaint = useRef(true)
  const drag = useRef<Drag | null>(null)
  const handlers = useRef({ cancel })
  const sampleRate = engine.context?.sampleRate ?? 44100
  const maxHz = Math.min(eqMaxHz, sampleRate * 0.49)
  const measure = useMemo(() => eqResponse(new OfflineAudioContext(1, 1, sampleRate)), [sampleRate])
  const view = useMemo(() => {
    const grid = Array.from({ length: 384 }, (_, i) => plotHz(i / 383, maxHz))
    for (const band of effect.bands) grid.push(Math.min(band.frequency, maxHz))
    const frequencies = Float32Array.from(grid.sort((a, b) => a - b))
    const selected = effect.bands.find((band) => band.id === selectedId && band.enabled)
    return {
      maxHz,
      frequencies,
      response: measure(frequencies, effect.bands, effect.params.output),
      selected: selected ? measure(frequencies, [selected]) : undefined,
      bypassed,
    }
  }, [maxHz, measure, effect, selectedId, bypassed])
  const drawing = useRef(view)
  useLayoutEffect(() => {
    drawing.current = view
    repaint.current = true
    handlers.current = { cancel }
  }, [view, cancel])

  useEffect(
    () => () => {
      if (drag.current?.next) handlers.current.cancel()
    },
    [],
  )

  useEffect(() => {
    const element = canvas.current!
    const context = element.getContext('2d')
    if (!context) return
    const scratch = new Float32Array(4096)
    let frame = 0
    let last = -Infinity
    let stage: EffectStage | undefined
    let spectrum: EqSpectrum | undefined
    let width = 0
    let height = 0
    const size = new ResizeObserver(() => {
      width = element.clientWidth
      height = element.clientHeight
      const ratio = window.devicePixelRatio || 1
      element.width = Math.max(1, Math.round(width * ratio))
      element.height = Math.max(1, Math.round(height * ratio))
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
      repaint.current = true
    })
    size.observe(element)

    function paint(now: number) {
      frame = requestAnimationFrame(paint)
      if (!width || !height || (!repaint.current && now - last < 1000 / 30)) return
      const current =
        mode !== 'off' && !drawing.current.bypassed && engine.playing
          ? engine.strips.get(trackId)?.effects.find((item) => item.id === effect.id)
          : undefined
      if (stage !== current) {
        spectrum?.close()
        stage = current
        spectrum = current?.spectrum?.()
        repaint.current = true
      }
      if (!spectrum && !repaint.current) return
      last = now
      repaint.current = false
      const before =
        spectrum && (mode === 'before' || mode === 'both')
          ? readSpectrum(spectrum.before, drawing.current.maxHz, scratch)
          : undefined
      const after =
        spectrum && (mode === 'after' || mode === 'both')
          ? readSpectrum(spectrum.after, drawing.current.maxHz, scratch)
          : undefined
      const live = before?.some((db) => db > -95) || after?.some((db) => db > -95)
      element.dataset.spectrum = live ? 'live' : 'idle'
      drawEqPlot(context!, width, height, { ...drawing.current, before, after })
    }

    repaint.current = true
    frame = requestAnimationFrame(paint)
    return () => {
      cancelAnimationFrame(frame)
      spectrum?.close()
      size.disconnect()
    }
  }, [effect.id, trackId, mode])

  function start(event: PointerEvent<HTMLButtonElement>, band: EqBand) {
    if (event.button !== 0 || drag.current) return
    select(band.id)
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { pointer: event.pointerId, original: band, x: event.clientX, y: event.clientY }
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    const active = drag.current
    const size = markers.current?.getBoundingClientRect()
    if (!size?.width || !size.height || !active || active.pointer !== event.pointerId) return
    if (!active.next && Math.hypot(event.clientX - active.x, event.clientY - active.y) < 2) return
    const original = active.original
    const next = {
      ...original,
      frequency: plotHz(
        plotX(original.frequency, maxHz) + (event.clientX - active.x) / size.width,
        maxHz,
      ),
      gain: eqHasGain(original.shape)
        ? plotDb(plotY(original.gain) + (event.clientY - active.y) / size.height)
        : original.gain,
    }
    active.next = next
    adjust(next, false)
  }

  function finish(event: PointerEvent<HTMLButtonElement>, commit: boolean) {
    const active = drag.current
    if (active?.pointer !== event.pointerId) return
    drag.current = null
    if (!active.next) return
    if (commit) adjust(active.next, true)
    else cancel()
  }

  return (
    <div
      className="eq-plot"
      role="group"
      aria-label="EQ frequency response"
      title="Drag a band to adjust it. Double-click the graph to add a band."
      onDoubleClick={(event) => {
        if ((event.target as HTMLElement).closest('button')) return
        const bounds = markers.current!.getBoundingClientRect()
        add(
          plotHz((event.clientX - bounds.left) / bounds.width, maxHz),
          plotDb((event.clientY - bounds.top) / bounds.height),
        )
      }}
    >
      <canvas ref={canvas} className="eq-canvas" aria-hidden="true" />
      <div
        ref={markers}
        className="eq-points"
        style={{ inset: `${inset.top}px ${inset.right}px ${inset.bottom}px ${inset.left}px` }}
      >
        {effect.bands.map((band, index) => (
          <button
            key={band.id}
            type="button"
            className="eq-point"
            title={`Band ${index + 1} · ${band.frequency} Hz`}
            aria-label={`EQ band ${index + 1}`}
            aria-pressed={band.id === selectedId}
            data-bypassed={!band.enabled || undefined}
            style={{
              left: `${100 * clamp(plotX(band.frequency, maxHz), 0, 1)}%`,
              top: `${100 * plotY(eqHasGain(band.shape) ? band.gain : 0)}%`,
            }}
            onClick={() => select(band.id)}
            onPointerDown={(event) => start(event, band)}
            onPointerMove={move}
            onPointerUp={(event) => finish(event, true)}
            onPointerCancel={(event) => finish(event, false)}
            onLostPointerCapture={(event) => finish(event, false)}
            onKeyDown={(event) => {
              const delta = event.shiftKey ? 3 : 1
              if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                event.preventDefault()
                const step = event.key === 'ArrowLeft' ? -delta : delta
                adjust(
                  {
                    ...band,
                    frequency: clamp(Math.round(band.frequency * 2 ** (step / 12)), eqMinHz, maxHz),
                  },
                  true,
                )
              } else if (
                (event.key === 'ArrowUp' || event.key === 'ArrowDown') &&
                eqHasGain(band.shape)
              ) {
                event.preventDefault()
                adjust(
                  {
                    ...band,
                    gain: plotDb(
                      plotY(band.gain) + (event.key === 'ArrowUp' ? -delta : delta) / 48,
                    ),
                  },
                  true,
                )
              }
            }}
          >
            {index + 1}
          </button>
        ))}
      </div>
    </div>
  )
}
