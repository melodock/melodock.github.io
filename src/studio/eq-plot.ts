import { clamp } from '../project/model'
import { eqGainLimit, eqMinHz } from '../project/parametric-eq'

export const inset = { top: 10, right: 39, bottom: 24, left: 39 }
export const plotX = (frequency: number, maxHz: number) =>
  Math.log(frequency / eqMinHz) / Math.log(maxHz / eqMinHz)
export const plotY = (db: number) => (eqGainLimit - db) / (2 * eqGainLimit)
export const plotHz = (x: number, maxHz: number) =>
  Math.round(eqMinHz * (maxHz / eqMinHz) ** clamp(x, 0, 1))
export const plotDb = (y: number) => Math.round((1 - 2 * clamp(y, 0, 1)) * eqGainLimit * 10) / 10

type Curve = { values: ArrayLike<number>; x: (index: number) => number; color: string }
type PlotData = {
  maxHz: number
  frequencies: Float32Array
  response: Float32Array
  selected?: Float32Array
  before?: Float32Array
  after?: Float32Array
  bypassed: boolean
}

export function drawEqPlot(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  { maxHz, frequencies, response, selected, before, after, bypassed }: PlotData,
) {
  const left = inset.left
  const top = inset.top
  const span = width - left - inset.right
  const depth = height - top - inset.bottom
  if (span <= 0 || depth <= 0) return
  const bottom = top + depth
  const right = left + span
  const xForFrequency = (frequency: number) => left + plotX(frequency, maxHz) * span
  const yForGain = (db: number) => top + plotY(db) * depth
  const yForSpectrum = (db: number) => top + clamp(-db / 96, 0, 1) * depth
  context.clearRect(0, 0, width, height)
  context.fillStyle = '#121520'
  context.fillRect(0, 0, width, height)
  context.font = '10px "IBM Plex Mono", monospace'
  context.textBaseline = 'middle'
  context.lineWidth = 1

  function line(x0: number, y0: number, x1: number, y1: number, color: string) {
    context.beginPath()
    context.moveTo(x0, y0)
    context.lineTo(x1, y1)
    context.strokeStyle = color
    context.stroke()
  }

  for (const gain of [24, 12, 0, -12, -24]) {
    const y = yForGain(gain)
    line(left, y, right, y, gain === 0 ? '#495368' : '#293144')
    context.textAlign = 'right'
    context.fillStyle = '#a4b6cc'
    context.fillText((gain > 0 ? '+' : '') + gain, left - 7, y)
    context.textAlign = 'left'
    context.fillStyle = '#8393ac'
    context.fillText(String((gain - 24) * 2), right + 7, y)
  }
  const ticks =
    span < 460
      ? [20, 100, 500, 2000, 10000, maxHz]
      : [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, maxHz]
  context.textAlign = 'center'
  for (const frequency of ticks) {
    if (frequency > maxHz) continue
    const x = xForFrequency(frequency)
    line(x, top, x, bottom, '#293144')
    context.fillStyle = '#9aacc3'
    context.fillText(
      frequency < 1000 ? String(frequency) : `${Number((frequency / 1000).toFixed(1))}k`,
      x,
      bottom + 13,
    )
  }

  function trace({ values, x, color }: Curve, y: (value: number) => number, fill?: string) {
    context.beginPath()
    for (let i = 0; i < values.length; i++) {
      const at = y(values[i])
      if (i === 0) context.moveTo(x(i), at)
      else context.lineTo(x(i), at)
    }
    context.strokeStyle = color
    context.stroke()
    if (fill) {
      context.lineTo(right, bottom)
      context.lineTo(left, bottom)
      context.closePath()
      context.fillStyle = fill
      context.fill()
    }
  }

  context.save()
  context.beginPath()
  context.rect(left, top, span, depth)
  context.clip()
  if (before)
    trace(
      { values: before, x: (i) => left + (i / (before.length - 1)) * span, color: '#b48ee8' },
      yForSpectrum,
      '#a181d526',
    )
  if (after)
    trace(
      { values: after, x: (i) => left + (i / (after.length - 1)) * span, color: '#75a4ef' },
      yForSpectrum,
      '#5d90e62b',
    )
  const responseX = (i: number) => xForFrequency(frequencies[i])
  if (selected) trace({ values: selected, x: responseX, color: '#ceb3f39a' }, yForGain)
  context.lineWidth = 2
  trace({ values: response, x: responseX, color: bypassed ? '#8491a4' : '#9be7d1' }, yForGain)
  context.restore()
}

export function readSpectrum(
  nodes: AnalyserNode[],
  maxHz: number,
  scratch: Float32Array<ArrayBuffer>,
) {
  const result = new Float32Array(256).fill(-96)
  for (const node of nodes) {
    node.getFloatFrequencyData(scratch)
    const binsPerHz = node.fftSize / node.context.sampleRate
    for (let i = 0; i < result.length; i++) {
      const low = Math.round(plotHz((i - 0.5) / (result.length - 1), maxHz) * binsPerHz)
      const high = Math.round(plotHz((i + 0.5) / (result.length - 1), maxHz) * binsPerHz)
      for (let bin = low; bin <= high && bin < node.frequencyBinCount; bin++)
        result[i] = Math.max(result[i], scratch[bin])
    }
  }
  return result
}
