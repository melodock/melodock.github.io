/* global AudioWorkletProcessor, registerProcessor, sampleRate, currentFrame */

class FeedbackEcho extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'time', defaultValue: 0.25, minValue: 0.04, maxValue: 1.5, automationRate: 'k-rate' },
      {
        name: 'feedback',
        defaultValue: 0.3,
        minValue: 0,
        maxValue: 0.75,
        automationRate: 'k-rate',
      },
    ]
  }

  constructor() {
    super()
    this.capacity = Math.ceil(sampleRate * 1.5) + 2
    this.channels = []
    this.position = 0
    this.closed = false
    this.port.onmessage = () => {
      this.closed = true
    }
  }

  process(inputs, outputs, parameters) {
    if (this.closed) return false
    const input = inputs[0]
    const output = outputs[0]
    const frames = output[0]?.length ?? 0
    const delay = Math.round(sampleRate * parameters.time[0])
    const feedback = parameters.feedback[0]
    for (let channel = 0; channel < output.length; channel++) {
      const memory = (this.channels[channel] ??= new Float32Array(this.capacity))
      const source = input[channel]
      const target = output[channel]
      let position = this.position
      for (let sample = 0; sample < frames; sample++) {
        const read = (position + this.capacity - delay) % this.capacity
        const echo = memory[read]
        memory[position] = (source?.[sample] ?? 0) + echo * feedback
        target[sample] = echo
        position = (position + 1) % this.capacity
      }
    }
    this.position = (this.position + frames) % this.capacity
    return true
  }
}

class TrackCompressor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      {
        name: 'threshold',
        defaultValue: -18,
        minValue: -60,
        maxValue: 0,
        automationRate: 'k-rate',
      },
      { name: 'ratio', defaultValue: 3, minValue: 1, maxValue: 20, automationRate: 'k-rate' },
      {
        name: 'attack',
        defaultValue: 0.012,
        minValue: 0.001,
        maxValue: 0.25,
        automationRate: 'k-rate',
      },
      {
        name: 'release',
        defaultValue: 0.16,
        minValue: 0.01,
        maxValue: 0.9,
        automationRate: 'k-rate',
      },
    ]
  }

  constructor() {
    super()
    this.lookahead = Math.floor(sampleRate * 0.006)
    this.channels = []
    this.position = 0
    this.peak = 0
    this.gain = 1
    this.closed = false
    this.port.onmessage = () => {
      this.closed = true
    }
  }

  process(inputs, outputs, parameters) {
    if (this.closed) return false
    const input = inputs[0]
    const detector = inputs[1] ?? input
    const output = outputs[0]
    const frames = output[0]?.length ?? 0
    const threshold = 10 ** (parameters.threshold[0] / 20)
    const slope = 1 / parameters.ratio[0] - 1
    const attack = 1 - Math.exp(-1 / (parameters.attack[0] * sampleRate))
    const release = 1 - Math.exp(-1 / (parameters.release[0] * sampleRate))
    const detectorRelease = Math.exp(-1 / (0.018 * sampleRate))
    for (let channel = 0; channel < output.length; channel++) {
      this.channels[channel] ??= new Float32Array(this.lookahead)
    }
    for (let sample = 0; sample < frames; sample++) {
      let peak = this.peak * detectorRelease
      for (const source of detector) peak = Math.max(peak, Math.abs(source[sample]))
      this.peak = peak
      const reduction = peak > threshold ? (peak / threshold) ** slope : 1
      this.gain += (reduction - this.gain) * (reduction < this.gain ? attack : release)
      for (let channel = 0; channel < output.length; channel++) {
        const memory = this.channels[channel]
        output[channel][sample] = memory[this.position] * this.gain
        memory[this.position] = input[channel]?.[sample] ?? 0
      }
      this.position = (this.position + 1) % this.lookahead
    }
    return true
  }
}

registerProcessor('melodock-echo-v1', FeedbackEcho)
registerProcessor('melodock-compressor-v1', TrackCompressor)

const control = (name, defaultValue, minValue, maxValue) => ({
  name,
  defaultValue,
  minValue,
  maxValue,
  automationRate: 'k-rate',
})

class LinkedDynamics extends AudioWorkletProcessor {
  constructor() {
    super()
    this.closed = false
    this.port.onmessage = () => {
      this.closed = true
    }
  }

  peak(input, frame) {
    let value = 0
    for (const source of input) value = Math.max(value, Math.abs(source[frame]))
    return value
  }

  write(input, output, frame, gain) {
    for (let channel = 0; channel < output.length; channel++)
      output[channel][frame] = (input[channel]?.[frame] ?? 0) * gain
  }
}

class NoiseGate extends LinkedDynamics {
  static get parameterDescriptors() {
    return [
      control('threshold', -42, -90, 0),
      control('attack', 3, 0.1, 100),
      control('hold', 40, 0, 500),
      control('release', 100, 5, 800),
      control('range', 60, 0, 90),
    ]
  }

  constructor() {
    super()
    this.gain = 0
    this.envelope = 0
    this.remaining = 0
  }

  process([input], [output], parameters) {
    if (this.closed) return false
    const frames = output[0]?.length ?? 0
    const threshold = 10 ** (parameters.threshold[0] / 20)
    const floor = 10 ** (-parameters.range[0] / 20)
    const attack = 1 - Math.exp(-3000 / (parameters.attack[0] * sampleRate))
    const release = 1 - Math.exp(-3000 / (parameters.release[0] * sampleRate))
    const detectorDecay = Math.exp(-1 / (0.004 * sampleRate))
    const hold = Math.round((parameters.hold[0] * sampleRate) / 1000)
    for (let frame = 0; frame < frames; frame++) {
      this.envelope = Math.max(this.envelope * detectorDecay, this.peak(input, frame))
      const above = this.envelope >= threshold
      const open = above || this.remaining > 0
      this.remaining = above ? hold : Math.max(0, this.remaining - 1)
      this.gain += ((open ? 1 : floor) - this.gain) * (open ? attack : release)
      this.write(input, output, frame, Math.max(floor, this.gain))
    }
    return true
  }
}

class PeakLimiter extends LinkedDynamics {
  static get parameterDescriptors() {
    return [
      control('input', 0, 0, 24),
      control('ceiling', -1, -18, 0),
      control('release', 75, 5, 500),
    ]
  }

  constructor() {
    super()
    this.gain = 1
  }

  process([input], [output], parameters) {
    if (this.closed) return false
    const frames = output[0]?.length ?? 0
    const boost = 10 ** (parameters.input[0] / 20)
    const ceiling = 10 ** (parameters.ceiling[0] / 20)
    const release = 1 - Math.exp(-1000 / (parameters.release[0] * sampleRate))
    for (let frame = 0; frame < frames; frame++) {
      const peak = this.peak(input, frame) * boost
      const bound = peak > ceiling ? ceiling / peak : 1
      this.gain = Math.min(bound, this.gain + (1 - this.gain) * release)
      this.write(input, output, frame, this.gain * boost)
    }
    return true
  }
}

registerProcessor('melodock-gate-v1', NoiseGate)
registerProcessor('melodock-limiter-v1', PeakLimiter)

class RhythmSlices extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'originSeconds', defaultValue: 0 },
      { name: 'originFraction', defaultValue: 0 },
      { name: 'active', defaultValue: 0 },
      { name: 'mix', defaultValue: 1, automationRate: 'k-rate' },
      { name: 'fade', defaultValue: 0, automationRate: 'k-rate' },
      { name: 'beats', defaultValue: 4, automationRate: 'k-rate' },
      { name: 'speed', defaultValue: 0.5, automationRate: 'k-rate' },
      { name: 'band', defaultValue: 0, automationRate: 'k-rate' },
      { name: 'crossover', defaultValue: 480, automationRate: 'k-rate' },
    ]
  }

  constructor({ processorOptions: { kind, bpm, steps, channels } }) {
    super()
    this.halfSpeed = kind === 'half-speed'
    this.framesPerBeat = (sampleRate * 60) / bpm
    this.steps = steps
    this.capacity = Math.ceil(this.framesPerBeat * (this.halfSpeed ? 8 : 4.25)) + 4
    this.history = Array.from({ length: channels }, () => new Float32Array(this.capacity))
    this.lowHistory = this.halfSpeed ? this.history.map(() => new Float32Array(this.capacity)) : []
    this.low = new Float32Array(channels)
    this.firstFrame = Infinity
    this.closed = false
    this.port.onmessage = ({ data }) => {
      if (data === 'dispose') this.closed = true
      else this.steps = data
    }
  }

  read(channel, frame, lastFrame) {
    const start = Math.floor(frame)
    const fraction = frame - start
    const value = channel[start % this.capacity]
    return fraction > 0 && start < lastFrame
      ? value + fraction * (channel[(start + 1) % this.capacity] - value)
      : value
  }

  process([input], [output], parameters) {
    if (this.closed) return false
    const frames = output[0]?.length ?? 0
    const span = this.framesPerBeat * (this.halfSpeed ? parameters.beats[0] : 0.25)
    const speed = parameters.speed[0]
    const band = Math.round(parameters.band[0])
    const lowCoefficient = 1 - Math.exp((-2 * Math.PI * parameters.crossover[0]) / sampleRate)
    const fade = (parameters.fade[0] * sampleRate) / 1000
    const mix = parameters.mix[0]
    const originSeconds = parameters.originSeconds
    const originFraction = parameters.originFraction
    const enabled = parameters.active

    for (let index = 0; index < frames; index++) {
      const frame = currentFrame + index
      if (!enabled[enabled.length === 1 ? 0 : index]) {
        for (let channel = 0; channel < output.length; channel++) {
          output[channel][index] = input[channel]?.[index] ?? 0
        }
        continue
      }
      this.firstFrame = Math.min(this.firstFrame, frame)
      const head = frame % this.capacity
      const seconds = originSeconds[originSeconds.length === 1 ? 0 : index]
      const fraction = originFraction[originFraction.length === 1 ? 0 : index]
      const anchor = Math.round((seconds + fraction) * sampleRate)
      const stepIndex = Math.floor((frame - anchor) / span)
      const start = anchor + Math.ceil(stepIndex * span)
      const end = anchor + Math.ceil((stepIndex + 1) * span)
      const phase = frame - start
      let readAt = frame
      let edge = Math.min(phase, end - 1 - frame)
      let fadeLength = Math.min(fade, (end - start) / 4)
      let gain = 1

      if (this.halfSpeed) {
        readAt = start + phase * speed
      } else {
        const step = this.steps[((stepIndex % 16) + 16) % 16]
        gain = step.gain * 0.01
        const sourceIndex = stepIndex - step.lookback
        const sourceStart = anchor + Math.ceil(sourceIndex * span)
        const sourceEnd = anchor + Math.ceil((sourceIndex + 1) * span)
        switch (step.mode) {
          case 'repeat':
            readAt = Math.min(sourceStart + phase, sourceEnd - 1)
            break
          case 'reverse':
            readAt = Math.max(sourceEnd - 1 - phase, sourceStart)
            break
          case 'slow':
            readAt = sourceStart + phase * 0.5
            break
          case 'stutter': {
            const grain = Math.max(1, Math.floor((sourceEnd - sourceStart) / 4))
            const position = phase % grain
            readAt = sourceStart + position
            edge = Math.min(edge, position, grain - 1 - position)
            fadeLength = Math.min(fadeLength, grain / 4)
            break
          }
        }
      }

      const wet = mix * (fadeLength > 0 ? Math.min(1, Math.max(0, edge / fadeLength)) : 1)
      const available = readAt >= Math.max(this.firstFrame, frame - this.capacity + 1)
      for (let channel = 0; channel < output.length; channel++) {
        const dry = input[channel]?.[index] ?? 0
        const history = this.history[channel]
        history[head] = dry
        let low = 0
        if (this.halfSpeed) {
          low = this.low[channel] += lowCoefficient * (dry - this.low[channel])
          this.lowHistory[channel][head] = low
        }
        let changed =
          available && readAt !== frame && wet > 0 ? this.read(history, readAt, frame) : dry
        if (band && available && readAt !== frame && wet > 0) {
          const lowChange = this.read(this.lowHistory[channel], readAt, frame) - low
          changed = band === 1 ? dry + lowChange : changed - lowChange
        }
        output[channel][index] = dry + wet * (changed * gain - dry)
      }
    }
    return true
  }
}

registerProcessor('melodock-rhythm-v1', RhythmSlices)
