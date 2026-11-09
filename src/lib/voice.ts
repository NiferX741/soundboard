import workletUrl from '../worklets/pitch-processor.js?url'
import { engine } from './engine'

export type Tone = 'plein' | 'telephone' | 'radio' | 'sourd'

export interface VoiceParams {
  semitones: number
  echo: number
  robot: number
  tone: Tone
  grit: number
  volume: number
}

export const DEFAULT_VOICE: VoiceParams = {
  semitones: 0,
  echo: 0,
  robot: 0,
  tone: 'plein',
  grit: 0,
  volume: 1,
}

export const PRESETS: { id: string; name: string; params: Omit<VoiceParams, 'volume'> }[] = [
  { id: 'normal', name: 'Normale', params: { semitones: 0, echo: 0, robot: 0, tone: 'plein', grit: 0 } },
  { id: 'high', name: 'Aiguë', params: { semitones: 7, echo: 0, robot: 0, tone: 'plein', grit: 0 } },
  { id: 'child', name: 'Enfant', params: { semitones: 12, echo: 0.08, robot: 0, tone: 'plein', grit: 0 } },
  { id: 'low', name: 'Grave', params: { semitones: -5, echo: 0, robot: 0, tone: 'plein', grit: 0 } },
  { id: 'monster', name: 'Monstre', params: { semitones: -12, echo: 0.18, robot: 0, tone: 'sourd', grit: 0.15 } },
  { id: 'robot', name: 'Robot', params: { semitones: 0, echo: 0, robot: 0.85, tone: 'plein', grit: 0 } },
  { id: 'echo', name: 'Écho', params: { semitones: 0, echo: 0.55, robot: 0, tone: 'plein', grit: 0 } },
  { id: 'cave', name: 'Caverne', params: { semitones: -3, echo: 0.72, robot: 0, tone: 'sourd', grit: 0 } },
  { id: 'phone', name: 'Téléphone', params: { semitones: 1, echo: 0, robot: 0, tone: 'telephone', grit: 0.2 } },
  { id: 'radio', name: 'Radio', params: { semitones: -1, echo: 0.12, robot: 0.2, tone: 'radio', grit: 0.65 } },
]

export const TONES: { id: Tone; name: string }[] = [
  { id: 'plein', name: 'Pleine' },
  { id: 'telephone', name: 'Téléphone' },
  { id: 'radio', name: 'Radio' },
  { id: 'sourd', name: 'Sourde' },
]

function toneFrequencies(tone: Tone) {
  if (tone === 'telephone') return { highpass: 450, lowpass: 2700 }
  if (tone === 'radio') return { highpass: 800, lowpass: 3400 }
  if (tone === 'sourd') return { highpass: 70, lowpass: 700 }
  return { highpass: 50, lowpass: 14000 }
}

function shaperCurve(amount: number) {
  const size = 256
  const curve = new Float32Array(size)
  const drive = 1 + amount * 30
  const norm = Math.tanh(drive)
  for (let i = 0; i < size; i++) {
    const x = (i / (size - 1)) * 2 - 1
    const shaped = Math.tanh(drive * x) / norm
    curve[i] = x * (1 - amount) + shaped * amount
  }
  return curve
}

class VoiceChanger {
  isRunning = false
  analyser: AnalyserNode | null = null

  private ready: Promise<void> | null = null
  private params = { ...DEFAULT_VOICE }
  private stream: MediaStream | null = null
  private source: MediaStreamAudioSourceNode | null = null
  private shift: AudioWorkletNode | null = null
  private highpass: BiquadFilterNode | null = null
  private lowpass: BiquadFilterNode | null = null
  private shaper: WaveShaperNode | null = null
  private delay: DelayNode | null = null
  private feedback: GainNode | null = null
  private echoGain: GainNode | null = null
  private output: GainNode | null = null
  private grit = -1

  setParams(params: VoiceParams) {
    this.params = params
    this.apply()
  }

  private async loadWorklet() {
    if (!this.ready) {
      this.ready = (async () => {
        const ctx = engine.context()
        const response = await fetch(new URL(workletUrl, window.location.href))
        if (!response.ok) throw new Error('Le module audio des effets est introuvable.')
        const blob = new Blob([await response.text()], { type: 'text/javascript' })
        await ctx.audioWorklet.addModule(URL.createObjectURL(blob))
      })().catch((err: unknown) => {
        this.ready = null
        throw err
      })
    }
    return this.ready
  }

  private build() {
    if (this.shift) return
    const ctx = engine.context()
    const shift = new AudioWorkletNode(ctx, 'pitch-shift', { channelCount: 1 })
    const highpass = ctx.createBiquadFilter()
    highpass.type = 'highpass'
    const lowpass = ctx.createBiquadFilter()
    lowpass.type = 'lowpass'
    const shaper = ctx.createWaveShaper()
    shaper.oversample = '2x'
    const delay = ctx.createDelay(1)
    const feedback = ctx.createGain()
    feedback.gain.value = 0
    const echoGain = ctx.createGain()
    echoGain.gain.value = 0
    const dry = ctx.createGain()
    dry.gain.value = 1
    const output = ctx.createGain()
    const compressor = ctx.createDynamicsCompressor()
    compressor.threshold.value = -14
    compressor.knee.value = 10
    compressor.ratio.value = 3
    compressor.attack.value = 0.003
    compressor.release.value = 0.2
    const analyser = ctx.createAnalyser()
    analyser.fftSize = 1024

    shift.connect(highpass)
    highpass.connect(lowpass)
    lowpass.connect(shaper)
    shaper.connect(dry)
    shaper.connect(delay)
    delay.connect(feedback)
    feedback.connect(delay)
    delay.connect(echoGain)
    dry.connect(output)
    echoGain.connect(output)
    output.connect(compressor)
    compressor.connect(analyser)
    analyser.connect(engine.masterNode())

    this.shift = shift
    this.highpass = highpass
    this.lowpass = lowpass
    this.shaper = shaper
    this.delay = delay
    this.feedback = feedback
    this.echoGain = echoGain
    this.output = output
    this.analyser = analyser
    this.apply()
  }

  private apply() {
    const ctx = this.shift?.context
    if (!ctx || !this.shift || !this.highpass || !this.lowpass || !this.delay || !this.feedback || !this.echoGain || !this.output || !this.shaper) return
    const now = ctx.currentTime
    const { semitones, echo, robot, tone, grit, volume } = this.params
    this.shift.parameters.get('semitones')?.setTargetAtTime(semitones, now, 0.02)
    this.shift.parameters.get('ring')?.setTargetAtTime(robot, now, 0.02)
    const filters = toneFrequencies(tone)
    this.highpass.frequency.setTargetAtTime(filters.highpass, now, 0.02)
    this.lowpass.frequency.setTargetAtTime(filters.lowpass, now, 0.02)
    this.delay.delayTime.setTargetAtTime(0.14 + echo * 0.28, now, 0.03)
    this.feedback.gain.setTargetAtTime(echo * 0.45, now, 0.03)
    this.echoGain.gain.setTargetAtTime(echo, now, 0.03)
    this.output.gain.setTargetAtTime(volume, now, 0.02)
    if (grit !== this.grit) {
      this.shaper.curve = shaperCurve(grit)
      this.grit = grit
    }
  }

  async start(deviceId?: string) {
    const ctx = engine.context()
    if (ctx.state === 'suspended') await ctx.resume()
    await this.loadWorklet()
    this.build()
    this.stream?.getTracks().forEach((track) => track.stop())
    this.source?.disconnect()
    this.source = null
    this.isRunning = false
    const audio: MediaTrackConstraints = {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    }
    if (deviceId) audio.deviceId = { exact: deviceId }
    const stream = await navigator.mediaDevices.getUserMedia({ audio })
    this.stream = stream
    this.source = ctx.createMediaStreamSource(stream)
    this.source.connect(this.shift!)
    this.isRunning = true
    this.apply()
  }

  stop() {
    this.stream?.getTracks().forEach((track) => track.stop())
    this.stream = null
    this.source?.disconnect()
    this.source = null
    this.isRunning = false
  }

  async microphones() {
    const devices = await navigator.mediaDevices.enumerateDevices()
    return devices
      .filter((device) => device.kind === 'audioinput')
      .map((device, index) => ({ id: device.deviceId, label: device.label || `Micro ${index + 1}` }))
  }
}

export const voice = new VoiceChanger()
