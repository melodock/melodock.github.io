import { useEffect, useRef, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import {
  automationRanges,
  automationValue,
  nextAutomationPoint,
  type AutomationPoint,
  type MixParameter,
} from '../project/automation'
import { clamp, endOf, snapped, type Project, type Track } from '../project/model'
import { edit, engine } from '../project/session'
import { Field, IconButton } from './controls'

const noPoints: AutomationPoint[] = []
const parameterNames = { gain: 'Volume', pan: 'Pan' }

export function AutomationEditor({
  project,
  track,
  select,
  snap,
}: {
  project: Project
  track: Track
  select: (track: Track) => void
  snap: boolean
}) {
  const [parameter, setParameter] = useState<MixParameter>('gain')
  const [selectedBeat, setSelectedBeat] = useState<number>()
  const points = track.automation?.[parameter] ?? noPoints
  const selected = points.find((point) => point.beat === selectedBeat) ?? points[0]
  const { min, max } = automationRanges[parameter]
  const base = track[parameter]
  const lastBeat = Math.max(4, endOf(project), points.at(-1)?.beat ?? 0)
  const extent = Math.ceil(lastBeat / 4) * 4
  const canvas = useRef<HTMLCanvasElement>(null)
  const playhead = useRef<HTMLSpanElement>(null)
  const color = track.color

  useEffect(() => {
    const plot = canvas.current!
    const ctx = plot.getContext('2d')
    if (!ctx) return
    const draw = () => {
      const ratio = window.devicePixelRatio || 1
      plot.width = Math.max(1, Math.round(plot.clientWidth * ratio))
      plot.height = Math.max(1, Math.round(plot.clientHeight * ratio))
      const x = (beat: number) => 5 * ratio + (beat / extent) * (plot.width - 10 * ratio)
      const y = (value: number) =>
        5 * ratio + ((max - value) / (max - min)) * (plot.height - 10 * ratio)
      const style = getComputedStyle(plot)
      ctx.strokeStyle = style.borderColor
      ctx.lineWidth = ratio
      ctx.beginPath()
      const grid = extent / Math.min(extent / 4, 16)
      for (let beat = grid; beat < extent; beat += grid) {
        ctx.moveTo(x(beat), 0)
        ctx.lineTo(x(beat), plot.height)
      }
      ctx.moveTo(0, y((max + min) / 2))
      ctx.lineTo(plot.width, y((max + min) / 2))
      ctx.stroke()
      ctx.strokeStyle = color
      ctx.lineWidth = 1.5 * ratio
      ctx.beginPath()
      ctx.moveTo(x(0), y(points[0]?.value ?? base))
      for (const point of points) ctx.lineTo(x(point.beat), y(point.value))
      ctx.lineTo(x(extent), y(points.at(-1)?.value ?? base))
      ctx.stroke()
      for (const point of points) {
        ctx.beginPath()
        ctx.fillStyle = point === selected ? style.color : color
        ctx.arc(x(point.beat), y(point.value), (point === selected ? 4 : 3) * ratio, 0, 2 * Math.PI)
        ctx.fill()
      }
    }
    draw()
    const observer = new ResizeObserver(draw)
    observer.observe(plot)
    return () => observer.disconnect()
  }, [points, selected, extent, min, max, base, color])

  useEffect(() => {
    const line = playhead.current!
    let frame = 0
    let previous = -1
    const render = () => {
      const position = clamp(engine.position() / extent, 0, 1)
      if (position !== previous) {
        line.style.left = `calc(${100 * position}% + ${6 - 12 * position}px)`
        previous = position
      }
      frame = requestAnimationFrame(render)
    }
    render()
    return () => cancelAnimationFrame(frame)
  }, [extent])

  function updatePoint(point?: AutomationPoint, remove?: number) {
    if (point) setSelectedBeat(point.beat)
    const remaining = points.filter((item) => item.beat !== remove && item.beat !== point?.beat)
    if (point) remaining.push(point)
    remaining.sort((a, b) => a.beat - b.beat)
    edit((next) => {
      const target = next.tracks.find(({ id }) => id === track.id)!
      if (remaining.length) (target.automation ??= {})[parameter] = remaining
      else if (target.automation) {
        delete target.automation[parameter]
        if (!target.automation.gain && !target.automation.pan) delete target.automation
      }
    })
  }

  function addAtPlayhead() {
    const beat = snapped(engine.position(), snap)
    const value = points.length
      ? automationValue(points, beat, nextAutomationPoint(points, beat))
      : base
    if (points.some((point) => point.beat === beat)) setSelectedBeat(beat)
    else updatePoint({ beat, value })
  }

  return (
    <div className="automation-editor" role="region" aria-label="Mix automation">
      <div className="automation-tools">
        <label>
          Track
          <select
            aria-label="Automation track"
            value={track.id}
            onChange={(event) => {
              setSelectedBeat(undefined)
              select(project.tracks.find(({ id }) => id === event.currentTarget.value)!)
            }}
          >
            {project.tracks.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Parameter
          <select
            aria-label="Automation parameter"
            value={parameter}
            onChange={(event) => {
              setSelectedBeat(undefined)
              setParameter(event.currentTarget.value === 'pan' ? 'pan' : 'gain')
            }}
          >
            <option value="gain">Volume</option>
            <option value="pan">Pan</option>
          </select>
        </label>
        <button type="button" onClick={addAtPlayhead}>
          <Plus size={14} /> Add at playhead
        </button>
      </div>
      <div className="automation-plot" aria-hidden="true">
        <canvas
          ref={canvas}
          className="automation-curve"
          onClick={(event) => {
            const bounds = event.currentTarget.getBoundingClientRect()
            const width = Math.max(1, bounds.width - 12)
            const height = Math.max(1, bounds.height - 12)
            const beat = clamp((event.clientX - bounds.left - 6) / width, 0, 1) * extent
            const value = max - clamp((event.clientY - bounds.top - 6) / height, 0, 1) * (max - min)
            const neighbor = points.find(
              (point) =>
                Math.hypot(
                  ((point.beat - beat) * width) / extent,
                  ((point.value - value) * height) / (max - min),
                ) < 8,
            )
            if (neighbor) setSelectedBeat(neighbor.beat)
            else updatePoint({ beat: snapped(beat, snap), value: Math.round(value * 100) / 100 })
          }}
        />
        <span className="automation-playhead" ref={playhead} />
      </div>
      <div className="automation-beats">
        <span>Bar 1</span>
        <span>Bar {extent / 4 + 1}</span>
      </div>
      {selected ? (
        <div className="automation-tools automation-point">
          <label>
            Point
            <select
              aria-label="Automation point"
              value={selected.beat}
              onChange={(event) => setSelectedBeat(Number(event.currentTarget.value))}
            >
              {points.map((point, index) => (
                <option key={point.beat} value={point.beat}>
                  {index + 1} · Beat {Number((point.beat + 1).toFixed(3))}
                </option>
              ))}
            </select>
          </label>
          <Field
            label="Beat"
            value={selected.beat + 1}
            min={1}
            max={Number.MAX_SAFE_INTEGER}
            onCommit={(beat) => {
              const position = beat - 1
              updatePoint({ ...selected, beat: position }, selected.beat)
            }}
          />
          <Field
            label={parameterNames[parameter]}
            value={selected.value}
            min={min}
            max={max}
            onCommit={(value) => updatePoint({ ...selected, value })}
          />
          <IconButton
            label="Delete automation point"
            onClick={() => updatePoint(undefined, selected.beat)}
          >
            <Trash2 />
          </IconButton>
        </div>
      ) : (
        <p className="automation-help">
          Add a point at the playhead or click the curve. Add another point to create a ramp.
        </p>
      )}
    </div>
  )
}
