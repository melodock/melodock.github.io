import { useRef, useState, type PointerEvent, type RefObject } from 'react'
import { X } from 'lucide-react'
import { clamp, minimumLoopLength, type LoopRegion } from '../project/model'
import { IconButton } from './controls'

type Endpoint = 'start' | 'end'
type Props = {
  loop: LoopRegion
  unit: number
  lastBeat: number
  timeFromX: (x: number) => number
  change: (range: LoopRegion) => void
  clear: () => void
  clearAt: (beat: number) => void
  pinching: RefObject<boolean>
}
type Drag = { startX: number; anchor: number; endpoint?: Endpoint }

function describeBeat(beat: number) {
  return `Bar ${Math.floor(beat / 4) + 1}, beat ${Number(((beat % 4) + 1).toFixed(2))}`
}

export function LoopLane({
  loop,
  unit,
  lastBeat,
  timeFromX,
  change,
  clear,
  clearAt,
  pinching,
}: Props) {
  const drag = useRef<Drag | null>(null)
  const [preview, setPreview] = useState<LoopRegion>()
  const range = preview ?? loop

  function adjust(endpoint: Endpoint, beat: number) {
    return endpoint === 'start'
      ? { ...loop, start: clamp(beat, 0, loop.end - minimumLoopLength) }
      : { ...loop, end: clamp(beat, loop.start + minimumLoopLength, lastBeat) }
  }

  function fromDrag(event: PointerEvent) {
    const active = drag.current
    if (!active || Math.abs(event.clientX - active.startX) < 3) return undefined
    const beat = clamp(timeFromX(event.clientX), 0, lastBeat)
    if (active.endpoint) return adjust(active.endpoint, beat)
    if (Math.abs(beat - active.anchor) < minimumLoopLength) return undefined
    return { ...loop, start: Math.min(active.anchor, beat), end: Math.max(active.anchor, beat) }
  }

  function cancelDrag() {
    drag.current = null
    setPreview(undefined)
  }

  return (
    <div className="tl-row loop-ruler">
      <div
        className="track-head track-caption"
        title="Drag to set a loop. Double-click outside it to clear."
      >
        LOOP{' '}
        <IconButton label="Clear loop range" onClick={() => clear()}>
          <X size={12} />
        </IconButton>
      </div>
      <div
        className="loop-lane"
        aria-label="Loop range ruler"
        title="Drag to set a loop. Double-click outside it to clear."
        onDoubleClick={(event) => clearAt(timeFromX(event.clientX))}
        onPointerDown={(event) => {
          if (
            event.button !== 0 ||
            (event.pointerType === 'touch' && (!event.isPrimary || pinching.current))
          )
            return
          const endpoint = (event.target as HTMLElement).closest('button')?.dataset.endpoint as
            Endpoint | undefined
          event.currentTarget.setPointerCapture(event.pointerId)
          drag.current = {
            startX: event.clientX,
            anchor: clamp(timeFromX(event.clientX), 0, lastBeat),
            endpoint,
          }
        }}
        onPointerMove={(event) => {
          if (pinching.current) cancelDrag()
          else if (drag.current) setPreview(fromDrag(event))
        }}
        onPointerUp={(event) => {
          if (event.pointerType === 'touch' && !event.isPrimary) return
          const next = pinching.current ? undefined : fromDrag(event)
          cancelDrag()
          if (next) change(next)
        }}
        onPointerCancel={cancelDrag}
        onLostPointerCapture={cancelDrag}
      >
        <div
          className={'loop-range ' + (loop.enabled ? 'enabled' : '')}
          style={{ left: range.start * unit, width: (range.end - range.start) * unit }}
        >
          {(['start', 'end'] as const).map((endpoint) => (
            <button
              key={endpoint}
              type="button"
              data-endpoint={endpoint}
              className={'loop-handle ' + endpoint}
              role="slider"
              title={endpoint === 'start' ? 'Drag loop start' : 'Drag loop end'}
              aria-label={endpoint === 'start' ? 'Loop start' : 'Loop end'}
              aria-valuemin={endpoint === 'start' ? 0 : range.start + minimumLoopLength}
              aria-valuemax={endpoint === 'start' ? range.end - minimumLoopLength : lastBeat}
              aria-valuenow={range[endpoint]}
              aria-valuetext={describeBeat(range[endpoint])}
              onKeyDown={(event) => {
                const direction = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }
                if (!Object.hasOwn(direction, event.key)) return
                event.preventDefault()
                const step = event.shiftKey ? 4 : minimumLoopLength
                change(
                  adjust(
                    endpoint,
                    loop[endpoint] + step * direction[event.key as keyof typeof direction],
                  ),
                )
              }}
            />
          ))}
        </div>
      </div>
    </div>
  )
}
