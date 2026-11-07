const RATE = 44100

function wav(samples: Float32Array) {
  const buf = new ArrayBuffer(44 + samples.length * 2)
  const v = new DataView(buf)
  const text = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)))
  text(0, 'RIFF')
  v.setUint32(4, 36 + samples.length * 2, true)
  text(8, 'WAVEfmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, 1, true)
  v.setUint32(24, RATE, true)
  v.setUint32(28, RATE * 2, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  text(36, 'data')
  v.setUint32(40, samples.length * 2, true)
  samples.forEach((s, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true))
  return new Blob([buf], { type: 'audio/wav' })
}

function synth(seconds: number, fn: (t: number, i: number) => number) {
  const out = new Float32Array(Math.floor(seconds * RATE))
  for (let i = 0; i < out.length; i++) out[i] = fn(i / RATE, i)
  return wav(out)
}

const TAU = Math.PI * 2
const square = (phase: number) => (Math.sin(phase) >= 0 ? 1 : -1)
const saw = (phase: number) => ((phase / TAU) % 1) * 2 - 1

export interface DemoSound {
  name: string
  blob: Blob
  loop?: boolean
  hue: number
}

export function buildDemoSounds(): DemoSound[] {
  return [
    {
      name: 'Kick',
      hue: 25,
      blob: (() => {
        let phase = 0
        return synth(0.5, (t) => {
          phase += (TAU * (45 + 130 * Math.exp(-t * 30))) / RATE
          return Math.sin(phase) * Math.exp(-t * 7) * 0.95
        })
      })(),
    },
    {
      name: 'Caisse claire',
      hue: 55,
      blob: (() => {
        let phase = 0
        return synth(0.35, (t) => {
          phase += (TAU * 190) / RATE
          return (Math.sin(phase) * 0.4 * Math.exp(-t * 25) + (Math.random() * 2 - 1) * Math.exp(-t * 17)) * 0.7
        })
      })(),
    },
    {
      name: 'Laser',
      hue: 285,
      blob: (() => {
        let phase = 0
        return synth(0.45, (t) => {
          phase += (TAU * (1800 * Math.exp(-t * 7) + 140)) / RATE
          return square(phase) * Math.exp(-t * 4.5) * 0.3
        })
      })(),
    },
    {
      name: 'Pièce',
      hue: 95,
      blob: synth(0.55, (t) => {
        const f = t < 0.09 ? 988 : 1319
        const env = t < 0.09 ? 1 : Math.exp(-(t - 0.09) * 7)
        return square(TAU * f * t) * env * 0.22
      }),
    },
    {
      name: 'Klaxon',
      hue: 335,
      blob: synth(1.1, (t) => {
        const env = Math.min(1, t * 60) * Math.min(1, (1.1 - t) * 14)
        return (saw(TAU * 440 * t) + saw(TAU * 554 * t) + saw(TAU * 659 * t)) * env * 0.17
      }),
    },
    {
      name: 'Sirène',
      hue: 235,
      loop: true,
      blob: (() => {
        let phase = 0
        return synth(2, (t) => {
          phase += (TAU * (760 + 260 * Math.sin(TAU * 0.5 * t - Math.PI / 2))) / RATE
          return Math.sin(phase) * 0.35
        })
      })(),
    },
  ]
}
