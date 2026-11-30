import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from 'react'
import {
  AudioWaveform,
  Drum,
  Piano,
  Plus,
  Magnet,
  ZoomIn,
  ZoomOut,
  Scissors,
  Copy,
  Trash2,
  SlidersHorizontal,
  Repeat2,
  Flag,
  Maximize,
  ScanLine,
} from 'lucide-react'
import {
  clamp,
  endOf,
  lengthOf,
  snapped,
  orderedMarkers,
  type Clip,
  type LoopRegion,
  type Project,
  type Track,
} from '../project/model'
import { samplerInstrument, usesPadEditor } from '../project/instruments'
import { engine } from '../project/session'
import { RegionArt } from './RegionArt'
import { LoopLane } from './LoopLane'
import { IconButton } from './controls'
import { useArrangementZoom } from './useArrangementZoom'

function revealBeat(area: HTMLDivElement, beat: number, unit: number, gutter: number) {
  const x = beat * unit
  if (x < area.scrollLeft || x > area.scrollLeft + area.clientWidth - gutter - 12)
    area.scrollLeft = Math.max(0, x - unit * 2)
}

type Props = {
  p: Project
  inert?: boolean
  recordingClip?: string
  selected: string
  trackId: string
  trackCue: string
  computerPiano: boolean
  snap: boolean
  toggleSnap: () => void
  toggleLoop: () => void
  onMarkers: () => void
  timelineCue?: { beat: number }
  jumpToMarker: (beat: number) => void
  changeLoop: (range: LoopRegion) => void
  clearLoop: () => void
  clearLoopAt: (beat: number) => void
  select: (track: Track, clip?: Clip) => void
  seek: (beat: number) => void
  move: (track: Track, clip: Clip, start: number) => void
  onEdit: (action: 'split' | 'duplicate' | 'delete') => void
  onAdd: () => void
  onInspect: () => void
  onDetectTempo?: () => void
  onDropFiles: (files: File[], at: number, trackId?: string) => void
  mix: (track: Track, key: 'mute' | 'solo') => void
}
export function Timeline({
  p,
  inert,
  recordingClip,
  selected,
  trackId,
  trackCue,
  computerPiano,
  snap,
  toggleSnap,
  toggleLoop,
  onMarkers,
  timelineCue,
  jumpToMarker,
  changeLoop,
  clearLoop,
  clearLoopAt,
  select,
  seek,
  move,
  onEdit,
  onAdd,
  onInspect,
  onDetectTempo,
  onDropFiles,
  mix,
}: Props) {
  const scroller = useRef<HTMLDivElement>(null)
  const head = useRef<HTMLDivElement>(null)
  const ruler = useRef<HTMLDivElement>(null)
  const [viewport, setViewport] = useState(900)
  const [scrollLeft, setScrollLeft] = useState(0)
  const gutter = viewport < 660 ? 145 : 208
  const loop = p.loop
  const looping = loop?.enabled ?? false
  const markers = orderedMarkers(p)
  const flags = markers.filter((marker, index) => marker.beat !== markers[index - 1]?.beat)
  const end = Math.max(endOf(p), loop?.end ?? 0, markers.at(-1)?.beat ?? 0)
  const bars = Math.max(9, Math.ceil(end / 4) + 2)
  const drag = useRef<{ start: number; x: number; moved: boolean } | null>(null)
  const [moving, setMoving] = useState<{ id: string; beat: number } | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)
  const zoom = useArrangementZoom({
    scroller,
    viewport,
    gutter,
    end,
    span: bars * 4,
    inactive: inert,
    cancelDrag,
  })
  const { unit, pinching } = zoom
  const barUnit = 4 * unit
  const width = bars * barUnit
  const labelStep = Math.max(1, 2 ** Math.ceil(Math.log2(28 / barUnit)))
  const firstBar = Math.floor(scrollLeft / (barUnit * labelStep)) * labelStep
  const lastBar = Math.min(bars - 1, Math.ceil((scrollLeft + viewport - gutter) / barUnit))
  const visibleBars = Array.from(
    { length: Math.max(0, Math.floor((lastBar - firstBar) / labelStep) + 1) },
    (_, i) => firstBar + i * labelStep,
  )
  const barGrid = barUnit < 16 ? barUnit * labelStep : barUnit
  useLayoutEffect(() => {
    const el = scroller.current!
    const ro = new ResizeObserver(() => setViewport(el.clientWidth))
    ro.observe(el)
    setViewport(el.clientWidth)
    return () => ro.disconnect()
  }, [])
  const revealCue = useEffectEvent((beat: number) => {
    const area = scroller.current
    if (area) revealBeat(area, beat, unit, gutter)
  })
  useLayoutEffect(() => {
    if (timelineCue) revealCue(timelineCue.beat)
  }, [timelineCue])
  useLayoutEffect(() => {
    if (!trackCue) return
    const area = scroller.current
    const row = area?.querySelector(`.lane[data-track="${CSS.escape(trackCue)}"]`)
    if (area && row) {
      const overflow = row.getBoundingClientRect().bottom - area.getBoundingClientRect().bottom
      if (overflow > 0) area.scrollTop += overflow + 2
    }
  }, [trackCue])
  useEffect(() => {
    let frame = 0
    let previousBeat = -1
    function render() {
      const position = engine.position()
      if (head.current) head.current.style.transform = 'translateX(' + position * unit + 'px)'
      const beat = Math.min(bars * 4, Math.floor(position * 4) / 4)
      if (beat !== previousBeat) {
        if (looping && engine.playing && beat < previousBeat && scroller.current)
          revealBeat(scroller.current, position, unit, gutter)
        ruler.current?.setAttribute('aria-valuenow', String(beat))
        ruler.current?.setAttribute(
          'aria-valuetext',
          `Bar ${Math.floor(beat / 4) + 1}, beat ${(beat % 4) + 1}`,
        )
        previousBeat = beat
      }
      frame = requestAnimationFrame(render)
    }
    render()
    return () => cancelAnimationFrame(frame)
  }, [bars, gutter, looping, unit])
  useEffect(() => {
    if (!menu) return
    const close = () => setMenu(null)
    window.addEventListener('pointerdown', close)
    window.addEventListener('blur', close)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('blur', close)
    }
  }, [menu])
  function timeFromX(x: number) {
    const el = scroller.current!
    return snapped((x - el.getBoundingClientRect().left + el.scrollLeft - gutter) / unit, snap)
  }
  function finishDrag(e: PointerEvent, t: Track, c: Clip) {
    if (!pinching.current && drag.current?.moved)
      move(t, c, snapped(drag.current.start + (e.clientX - drag.current.x) / unit, snap))
    cancelDrag()
  }
  function cancelDrag() {
    drag.current = null
    setMoving(null)
  }
  return (
    <section
      className="arrangement"
      aria-label="Arrangement"
      inert={inert}
      onKeyDown={(event) => {
        if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return
        // Selecting an instrument leaves focus on its track button.
        if (
          computerPiano &&
          event.target instanceof HTMLElement &&
          event.target.closest('.track-select')
        )
          return
        const actions = { '+': zoom.stepIn, '=': zoom.stepIn, '-': zoom.stepOut, '0': zoom.reset }
        if (!Object.hasOwn(actions, event.key)) return
        event.preventDefault()
        actions[event.key as keyof typeof actions](engine.position())
      }}
    >
      <div className="panel-tools">
        <div className="panel-heading">
          <AudioWaveform />
          <h2>Arrangement</h2>
        </div>
        <div className="tool-group">
          <IconButton
            label="Split at playhead"
            disabled={!selected}
            onClick={() => onEdit('split')}
          >
            <Scissors />
          </IconButton>
          <IconButton
            label="Duplicate clip"
            disabled={!selected}
            onClick={() => onEdit('duplicate')}
          >
            <Copy />
          </IconButton>
          <IconButton label="Delete clip" disabled={!selected} onClick={() => onEdit('delete')}>
            <Trash2 />
          </IconButton>
        </div>
        {loop && <small className="loop-hint">Double-click outside the loop to clear it</small>}
        <div className="tool-group push">
          <IconButton label="Markers" onClick={onMarkers}>
            <Flag />
          </IconButton>
          <IconButton label="Loop playback" active={loop?.enabled ?? false} onClick={toggleLoop}>
            <Repeat2 />
          </IconButton>
          <IconButton label="Snap to sixteenth notes" active={snap} onClick={toggleSnap}>
            <Magnet />
          </IconButton>
          <span className="grid-label">1/16</span>
        </div>
        <div className="tool-group arrangement-zoom" role="group" aria-label="Arrangement zoom">
          <IconButton
            label="Zoom out"
            disabled={!zoom.canZoomOut}
            onClick={() => zoom.stepOut(engine.position())}
          >
            <ZoomOut />
          </IconButton>
          <button
            type="button"
            className="zoom-percent"
            title="Reset zoom"
            aria-label={`Reset zoom from ${Math.round(zoom.zoom * 100)}%`}
            onClick={() => zoom.reset(engine.position())}
          >
            {Math.round(zoom.zoom * 100)}%
          </button>
          <IconButton
            label="Zoom in"
            disabled={!zoom.canZoomIn}
            onClick={() => zoom.stepIn(engine.position())}
          >
            <ZoomIn />
          </IconButton>
          <IconButton label="Fit arrangement" disabled={!end} onClick={zoom.fit}>
            <Maximize />
          </IconButton>
        </div>
      </div>
      <div
        ref={scroller}
        className="timeline-scroll"
        onScroll={(e) => setScrollLeft(e.currentTarget.scrollLeft)}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          onDropFiles(
            Array.from(e.dataTransfer.files),
            timeFromX(e.clientX),
            (e.target as HTMLElement).closest<HTMLElement>('[data-track]')?.dataset.track,
          )
        }}
      >
        <div
          className="timeline"
          style={
            {
              width: width + gutter,
              '--gutter': gutter + 'px',
              '--bar-grid': barGrid + 'px',
              '--beat-grid': (unit < 6 ? barGrid : unit) + 'px',
              '--beat': unit + 'px',
              '--loop-lane-height': loop ? '23px' : '0px',
              '--marker-lane-height': markers.length ? '24px' : '0px',
            } as CSSProperties
          }
        >
          {loop && (
            <LoopLane
              loop={loop}
              unit={unit}
              lastBeat={bars * 4}
              timeFromX={timeFromX}
              change={changeLoop}
              clear={clearLoop}
              clearAt={clearLoopAt}
              pinching={pinching}
            />
          )}
          <div className="tl-row ruler">
            <div className="track-head track-caption">
              TRACKS{' '}
              <button aria-label="Add track" title="Add track" onClick={onAdd}>
                <Plus size={16} />
              </button>
            </div>
            <div
              className="bar-ruler"
              ref={ruler}
              onClick={(e) => {
                if (!pinching.current) seek(timeFromX(e.clientX))
              }}
              onDoubleClick={(event) => clearLoopAt(timeFromX(event.clientX))}
              role="slider"
              tabIndex={0}
              aria-label="Bar ruler"
              aria-valuemin={0}
              aria-valuemax={bars * 4}
              aria-valuenow={0}
              onKeyDown={(event) => {
                const direction = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }
                if (!(event.key in direction)) return
                event.preventDefault()
                const step = event.shiftKey ? 4 : 0.25
                const next = clamp(
                  snapped(
                    engine.position() + step * direction[event.key as keyof typeof direction],
                    snap,
                  ),
                  0,
                  bars * 4,
                )
                seek(next)
                const viewport = scroller.current!
                const x = next * unit
                if (
                  x < viewport.scrollLeft ||
                  x > viewport.scrollLeft + viewport.clientWidth - gutter
                )
                  viewport.scrollLeft = Math.max(0, x - unit * 2)
              }}
            >
              {visibleBars.map((i) => (
                <span key={i} style={{ left: i * 4 * unit }}>
                  {String(i + 1).padStart(2, '0')}
                </span>
              ))}
            </div>
          </div>
          {flags.length > 0 && (
            <div className="tl-row marker-ruler">
              <div className="track-head track-caption">MARKERS</div>
              <div className="marker-lane" role="group" aria-label="Timeline marker flags">
                {flags.map((marker, index) => {
                  const left = marker.beat * unit
                  if (left < scrollLeft - 140 || left > scrollLeft + viewport) return null
                  const next = flags[index + 1]?.beat ?? Infinity
                  const width = Math.max(12, Math.min(138, (next - marker.beat) * unit - 2))
                  return (
                    <button
                      className="marker-flag"
                      type="button"
                      key={marker.id}
                      style={{ left, maxWidth: width }}
                      title={marker.name + ' · Beat ' + Number((marker.beat + 1).toFixed(2))}
                      aria-label={'Go to ' + marker.name}
                      onClick={() => jumpToMarker(marker.beat)}
                    >
                      <span>{marker.name}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}
          {p.tracks.map((t, i) => (
            <div
              className={'tl-row track-row ' + (trackId === t.id ? 'chosen' : '')}
              key={t.id}
              style={{ '--track': t.color } as CSSProperties}
            >
              <div className="track-head">
                <button
                  className="track-select"
                  onClick={() => select(t)}
                  onDoubleClick={onInspect}
                >
                  <span className="track-index">{String(i + 1).padStart(2, '0')}</span>
                  <span className="track-info">
                    <strong>{t.name}</strong>
                    <small>
                      {t.kind !== 'midi' ? (
                        <AudioWaveform />
                      ) : usesPadEditor(t.instrument) ? (
                        <Drum />
                      ) : (
                        <Piano />
                      )}
                      {t.kind !== 'midi'
                        ? 'Audio'
                        : t.instrument === samplerInstrument
                          ? 'Sampler'
                          : usesPadEditor(t.instrument)
                            ? 'Drums'
                            : 'Instrument'}
                    </small>
                  </span>
                </button>
                <div className="ms">
                  <button
                    aria-label={'Mute ' + t.name}
                    aria-pressed={t.mute}
                    onClick={() => mix(t, 'mute')}
                  >
                    M
                  </button>
                  <button
                    aria-label={'Solo ' + t.name}
                    aria-pressed={t.solo}
                    onClick={() => mix(t, 'solo')}
                  >
                    S
                  </button>
                </div>
              </div>
              <div
                className="lane"
                data-track={t.id}
                onClick={(e) => {
                  if (!pinching.current && e.target === e.currentTarget) {
                    select(t)
                    seek(timeFromX(e.clientX))
                  }
                }}
                onDoubleClick={(event) => {
                  if (event.target === event.currentTarget) clearLoopAt(timeFromX(event.clientX))
                }}
              >
                {t.clips.map((c) => (
                  <button
                    key={c.id}
                    aria-label={c.name + ' clip'}
                    className={'region ' + (selected === c.id ? 'selected' : '')}
                    data-recording={recordingClip === c.id}
                    style={{
                      left: (moving?.id === c.id ? moving.beat : c.start) * unit,
                      width: Math.max(3, lengthOf(c, p.bpm) * unit - 2),
                    }}
                    onFocus={() => select(t, c)}
                    onContextMenu={(e) => {
                      e.preventDefault()
                      select(t, c)
                      setMenu({
                        x: clamp(e.clientX, 0, window.innerWidth - 170),
                        y: clamp(
                          e.clientY,
                          0,
                          window.innerHeight - (c.kind === 'audio' ? 185 : 160),
                        ),
                      })
                    }}
                    onPointerDown={(e) => {
                      if (
                        e.button !== 0 ||
                        (e.pointerType === 'touch' && (!e.isPrimary || pinching.current))
                      )
                        return
                      if (e.pointerType !== 'touch') select(t, c)
                      e.currentTarget.setPointerCapture(e.pointerId)
                      drag.current = { start: c.start, x: e.clientX, moved: false }
                    }}
                    onPointerMove={(e) => {
                      const d = drag.current
                      if (!d || !e.currentTarget.hasPointerCapture(e.pointerId)) return
                      if (Math.abs(e.clientX - d.x) > 3) d.moved = true
                      if (d.moved)
                        setMoving({
                          id: c.id,
                          beat: snapped(d.start + (e.clientX - d.x) / unit, snap),
                        })
                    }}
                    onPointerUp={(e) => finishDrag(e, t, c)}
                    onClick={() => {
                      if (!pinching.current) select(t, c)
                    }}
                    onPointerCancel={cancelDrag}
                    onDoubleClick={(event) => {
                      clearLoopAt(timeFromX(event.clientX))
                      onInspect()
                    }}
                  >
                    <span className="region-name">
                      {c.kind !== 'midi' ? (
                        <AudioWaveform />
                      ) : usesPadEditor(t.instrument) ? (
                        <Drum />
                      ) : (
                        <Piano />
                      )}
                      {c.name}
                    </span>
                    <RegionArt clip={c} color={t.color} />
                  </button>
                ))}
              </div>
            </div>
          ))}
          <div
            className="timeline-floor"
            onDoubleClick={(event) => {
              if (event.clientX >= (ruler.current?.getBoundingClientRect().left ?? Infinity))
                clearLoopAt(timeFromX(event.clientX))
            }}
          >
            <div className="floor-gutter">
              <button onClick={onAdd}>
                <Plus size={14} />
                Add track
              </button>
            </div>
            <span>{!p.tracks.length && 'Drop audio here to start your arrangement'}</span>
          </div>
          {loop?.enabled && (
            <div
              className="loop-shade"
              aria-hidden="true"
              style={{ left: gutter + loop.start * unit, width: (loop.end - loop.start) * unit }}
            />
          )}
          <div className="playhead" ref={head} />
        </div>
      </div>
      {menu && (
        <div
          className="context-menu"
          style={{ left: menu.x, top: menu.y }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {(['split', 'duplicate', 'delete'] as const).map((a) => (
            <button
              key={a}
              onClick={() => {
                onEdit(a)
                setMenu(null)
              }}
            >
              {a} clip
            </button>
          ))}
          {onDetectTempo && (
            <button
              type="button"
              onClick={() => {
                setMenu(null)
                onDetectTempo()
              }}
            >
              <ScanLine size={14} /> Detect tempo
            </button>
          )}
          <button
            onClick={() => {
              onInspect()
              setMenu(null)
            }}
          >
            <SlidersHorizontal size={14} /> Inspect
          </button>
        </div>
      )}
    </section>
  )
}
