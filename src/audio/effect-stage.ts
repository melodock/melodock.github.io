export type SetParam = (parameter: AudioParam, value: number) => void
export type Values = Record<string, number>
export interface Stage {
  input: AudioNode
  output: AudioNode
  nodes: AudioNode[]
  sidechain?: AudioWorkletNode
  update: (values: Values, set: SetParam) => void
  dispose?: () => void
}

export const amplitude = (db: number) => 10 ** (db / 20)
export const cutoff = (ctx: BaseAudioContext, hz: number) => Math.min(ctx.sampleRate * 0.49, hz)

export function parallel(
  ctx: BaseAudioContext,
  effectInput: AudioNode,
  effectOutput = effectInput,
) {
  const input = ctx.createGain()
  const output = ctx.createGain()
  const dry = ctx.createGain()
  const wet = ctx.createGain()
  input.connect(dry).connect(output)
  input.connect(effectInput)
  effectOutput.connect(wet).connect(output)
  return {
    input,
    output,
    nodes: [input, dry, wet, output] as AudioNode[],
    setMix(mix: number, set: SetParam) {
      set(dry.gain, 1 - mix / 100)
      set(wet.gain, mix / 100)
    },
  }
}
