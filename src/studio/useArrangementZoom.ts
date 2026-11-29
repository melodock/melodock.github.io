import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { clamp } from '../project/model'

const step = 1.5
const maxZoom = 8

type ZoomView = { zoom: number; left: number }
type WebKitGesture = Event & { scale?: number; clientX?: number }

function wheelPixels(event: WheelEvent, page: number) {
  const mode = event.deltaMode
  return event.deltaY * (mode === 1 ? 16 : mode === 2 ? page : 1)
}

export function useArrangementZoom({
  scroller,
  viewport,
  gutter,
  end,
  span,
  inactive,
  cancelDrag,
}: {
  scroller: RefObject<HTMLDivElement | null>
  viewport: number
  gutter: number
  end: number
  span: number
  inactive?: boolean
  cancelDrag: () => void
}) {
  const [zoom, setZoom] = useState(1)
  const pending = useRef<ZoomView>(null)
  const pinching = useRef(false)
  const baseUnit = Math.max(18, (viewport - gutter - 2) / 36)
  const fitZoom = Math.min(
    maxZoom,
    Math.max(1, viewport - gutter - 12) / (Math.max(4, end) * baseUnit),
  )
  const minZoom = Math.min(0.5, fitZoom)
  const unit = baseUnit * zoom

  useLayoutEffect(() => {
    if (pending.current?.zoom !== zoom || !scroller.current) return
    scroller.current.scrollLeft = pending.current.left
    pending.current = null
  }, [scroller, zoom])

  function view(area: HTMLDivElement): ZoomView {
    return pending.current ?? { zoom, left: area.scrollLeft }
  }

  function apply(area: HTMLDivElement, next: ZoomView) {
    if (next.zoom === zoom) {
      pending.current = null
      area.scrollLeft = next.left
    } else pending.current = next
    setZoom(next.zoom)
  }

  function zoomAt(area: HTMLDivElement, scale: number, offset: number, previousOffset = offset) {
    const current = view(area)
    const next = clamp(current.zoom * scale, minZoom, maxZoom)
    if (next === current.zoom && offset === previousOffset) return
    const beat = (current.left + previousOffset) / (baseUnit * current.zoom)
    const maxLeft = Math.max(0, span * baseUnit * next + gutter - area.clientWidth)
    apply(area, { zoom: next, left: clamp(beat * baseUnit * next - offset, 0, maxLeft) })
  }

  function zoomAtBeat(beat: number, scale: number) {
    const area = scroller.current
    if (!area) return
    const current = view(area)
    const visible = Math.max(1, area.clientWidth - gutter)
    const playhead = beat * baseUnit * current.zoom - current.left
    zoomAt(area, scale, playhead >= 0 && playhead <= visible ? playhead : visible / 2)
  }

  const gestureZoom = useEffectEvent(
    (area: HTMLDivElement, scale: number, x?: number, previousX = x) => {
      if (!Number.isFinite(scale) || scale <= 0) return
      const firstPixel = area.getBoundingClientRect().left + gutter
      const visible = Math.max(1, area.clientWidth - gutter)
      const offset = (pixel?: number) =>
        pixel === undefined ? visible / 2 : clamp(pixel - firstPixel, 0, visible)
      zoomAt(area, scale, offset(x), offset(previousX))
    },
  )
  const beginTouchPinch = useEffectEvent(cancelDrag)

  useEffect(() => {
    const target = scroller.current
    if (!target || inactive) return
    const area = target
    let safariScale: number | undefined
    let touch: { distance: number; x: number } | undefined
    let mouseX: number | undefined
    const input = new AbortController()
    const options = { passive: false, signal: input.signal }

    function wheel(event: WheelEvent) {
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault()
        if (!pinching.current && safariScale === undefined)
          gestureZoom(area, Math.exp(-wheelPixels(event, area.clientWidth) / 240), event.clientX)
      } else if (event.shiftKey && !event.deltaX && event.deltaY) {
        event.preventDefault()
        area.scrollLeft += wheelPixels(event, area.clientWidth)
      }
    }

    function safariStart(event: WebKitGesture) {
      event.preventDefault()
      if (!pinching.current) safariScale = event.scale || 1
    }

    function safariChange(event: WebKitGesture) {
      if (!pinching.current && safariScale === undefined) return
      event.preventDefault()
      if (pinching.current || !event.scale || safariScale === undefined) return
      const x = event.clientX || mouseX
      gestureZoom(area, event.scale / safariScale, x)
      safariScale = event.scale
    }

    function touchGesture(event: TouchEvent) {
      const active = Array.from(event.touches).filter(({ target }) => area.contains(target as Node))
      if (active.length < 2) {
        touch = undefined
        if (!active.length) pinching.current = false
        return
      }
      if (event.cancelable) event.preventDefault()
      if (!pinching.current) {
        beginTouchPinch()
        pinching.current = true
        safariScale = undefined
      }
      const [first, second] = active
      const distance = Math.max(
        1,
        Math.hypot(second.clientX - first.clientX, second.clientY - first.clientY),
      )
      const x = (first.clientX + second.clientX) / 2
      if (touch) gestureZoom(area, distance / touch.distance, x, touch.x)
      touch = { distance, x }
    }

    function resetGesture() {
      safariScale = undefined
      touch = undefined
      pinching.current = false
    }

    area.addEventListener(
      'pointermove',
      (event) => {
        if (event.pointerType === 'mouse') mouseX = event.clientX
      },
      { signal: input.signal },
    )
    area.addEventListener('wheel', wheel, options)
    area.addEventListener('gesturestart', safariStart, options)
    area.addEventListener('gesturechange', safariChange, options)
    area.addEventListener(
      'gestureend',
      () => {
        safariScale = undefined
      },
      options,
    )
    for (const name of ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const)
      area.addEventListener(name, touchGesture, options)
    window.addEventListener('blur', resetGesture, { signal: input.signal })
    return () => {
      input.abort()
      resetGesture()
    }
  }, [inactive, scroller])

  return {
    zoom,
    unit,
    pinching,
    canZoomOut: zoom > minZoom,
    canZoomIn: zoom < maxZoom,
    stepIn: (beat: number) => zoomAtBeat(beat, step),
    stepOut: (beat: number) => zoomAtBeat(beat, 1 / step),
    reset: (beat: number) => {
      const area = scroller.current
      if (area) zoomAtBeat(beat, 1 / view(area).zoom)
    },
    fit: () => {
      const area = scroller.current
      if (area) apply(area, { zoom: fitZoom, left: 0 })
    },
  }
}
