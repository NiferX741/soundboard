const GRAIN = 4096

export function createPitchState() {
  return {
    buf: new Float32Array(GRAIN),
    write: 0,
    phase: 0,
    ringPhase: 0,
  }
}

function hann(t) {
  return 0.5 * (1 - Math.cos(2 * Math.PI * t))
}

function readAt(buf, write, delay) {
  let x = write - delay
  x %= GRAIN
  if (x < 0) x += GRAIN
  const i = Math.floor(x)
  const f = x - i
  const j = (i + 1) % GRAIN
  return buf[i] * (1 - f) + buf[j] * f
}

export function pitchBlock(state, input, output, ratio, ring, sampleRate) {
  const shift = 1 - ratio
  for (let i = 0; i < input.length; i++) {
    state.buf[state.write] = input[i]
    const phase = state.phase
    const half = (phase + GRAIN / 2) % GRAIN
    const winA = hann(phase / GRAIN)
    const winB = hann(half / GRAIN)
    let sample = readAt(state.buf, state.write, phase) * winA + readAt(state.buf, state.write, half) * winB
    state.write = (state.write + 1) % GRAIN
    let next = phase + shift
    if (next >= GRAIN) next -= GRAIN
    if (next < 0) next += GRAIN
    state.phase = next

    if (ring > 0.001) {
      state.ringPhase += (2 * Math.PI * 42) / sampleRate
      if (state.ringPhase > Math.PI * 2) state.ringPhase -= Math.PI * 2
      const modulated = sample * Math.sin(state.ringPhase)
      sample = sample * (1 - ring) + modulated * ring
    }
    output[i] = sample
  }
}

if (typeof registerProcessor === 'function') {
  class PitchProcessor extends AudioWorkletProcessor {
    constructor() {
      super()
      this.state = createPitchState()
    }

    static get parameterDescriptors() {
      return [
        { name: 'semitones', defaultValue: 0, minValue: -12, maxValue: 12 },
        { name: 'ring', defaultValue: 0, minValue: 0, maxValue: 1 },
      ]
    }

    process(inputs, outputs, parameters) {
      const input = inputs[0]?.[0]
      const output = outputs[0]?.[0]
      if (!input || !output) return true
      const semitones = parameters.semitones[0]
      const ring = parameters.ring[0]
      pitchBlock(this.state, input, output, 2 ** (semitones / 12), ring, sampleRate)
      return true
    }
  }

  registerProcessor('pitch-shift', PitchProcessor)
}
