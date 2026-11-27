/* global AudioWorkletProcessor, registerProcessor, sampleRate */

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
      for (const source of input) peak = Math.max(peak, Math.abs(source[sample]))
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
