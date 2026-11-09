import type { Pad } from './types'

export interface PlayInfo {
  token: number
  duration: number
  loop: boolean
}

type Snapshot = ReadonlyMap<string, PlayInfo>

interface Voice {
  src: AudioBufferSourceNode
  gain: GainNode
}

type SinkContext = AudioContext & { setSinkId?: (id: string) => Promise<void> }

class AudioEngine {
  private ctx: SinkContext | null = null
  private master: GainNode | null = null
  private buffers = new Map<string, AudioBuffer>()
  private voices = new Map<string, Set<Voice>>()
  private snapshot: Snapshot = new Map()
  private listeners = new Set<() => void>()
  private masterVolume = 1
  private sinkId = ''
  private token = 0

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  getSnapshot = () => this.snapshot

  private emit(next: Snapshot) {
    this.snapshot = next
    this.listeners.forEach((l) => l())
  }

  private ensure() {
    if (!this.ctx) {
      const ctx: SinkContext = new AudioContext({ latencyHint: 'interactive' })
      const master = ctx.createGain()
      master.gain.value = this.masterVolume
      master.connect(ctx.destination)
      this.ctx = ctx
      this.master = master
      if (this.sinkId) void this.applySink()
    }
    return this.ctx
  }

  private async applySink() {
    const ctx = this.ctx
    if (ctx?.setSinkId) await ctx.setSinkId(this.sinkId)
  }

  get canChooseOutput() {
    return typeof AudioContext !== 'undefined' && 'setSinkId' in AudioContext.prototype
  }

  async setOutput(deviceId: string) {
    const previous = this.sinkId
    this.sinkId = deviceId
    try {
      this.ensure()
      await this.applySink()
    } catch (err) {
      this.sinkId = previous
      throw err
    }
  }

  restoreOutput(deviceId: string) {
    this.sinkId = deviceId
  }

  context() {
    return this.ensure()
  }

  masterNode() {
    this.ensure()
    return this.master!
  }

  setMasterVolume(volume: number) {
    this.masterVolume = volume
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.01)
  }

  async decode(blob: Blob) {
    const ctx = this.ensure()
    return ctx.decodeAudioData(await blob.arrayBuffer())
  }

  cache(id: string, buffer: AudioBuffer) {
    this.buffers.set(id, buffer)
  }

  forget(id: string) {
    this.stop(id)
    this.buffers.delete(id)
  }

  private async bufferFor(pad: Pad) {
    const cached = this.buffers.get(pad.id)
    if (cached) return cached
    const buffer = await this.decode(pad.blob)
    this.buffers.set(pad.id, buffer)
    return buffer
  }

  async preload(pads: Pad[]) {
    await Promise.allSettled(pads.map((p) => this.bufferFor(p)))
  }

  async play(pad: Pad, exclusive: boolean) {
    const ctx = this.ensure()
    if (ctx.state === 'suspended') void ctx.resume()
    const buffer = await this.bufferFor(pad)

    if (exclusive) this.stopAll()
    else this.stop(pad.id)

    const src = ctx.createBufferSource()
    src.buffer = buffer
    src.loop = pad.loop
    const gain = ctx.createGain()
    gain.gain.value = pad.volume
    src.connect(gain).connect(this.master!)

    const voice: Voice = { src, gain }
    const set = this.voices.get(pad.id) ?? new Set()
    set.add(voice)
    this.voices.set(pad.id, set)

    src.onended = () => {
      src.disconnect()
      gain.disconnect()
      const current = this.voices.get(pad.id)
      if (current?.delete(voice) && current.size === 0) {
        this.voices.delete(pad.id)
        this.clear(pad.id)
      }
    }
    src.start()

    const next = new Map(this.snapshot)
    next.set(pad.id, { token: ++this.token, duration: buffer.duration, loop: pad.loop })
    this.emit(next)
  }

  isPlaying(id: string) {
    return this.snapshot.has(id)
  }

  private clear(id: string) {
    if (!this.snapshot.has(id)) return
    const next = new Map(this.snapshot)
    next.delete(id)
    this.emit(next)
  }

  stop(id: string) {
    const set = this.voices.get(id)
    if (!set || !this.ctx) return
    const now = this.ctx.currentTime
    set.forEach(({ src, gain }) => {
      gain.gain.cancelScheduledValues(now)
      gain.gain.setTargetAtTime(0, now, 0.012)
      src.stop(now + 0.06)
    })
    this.voices.delete(id)
    this.clear(id)
  }

  stopAll() {
    for (const id of [...this.voices.keys()]) this.stop(id)
  }

  setPadVolume(id: string, volume: number) {
    const set = this.voices.get(id)
    if (!set || !this.ctx) return
    set.forEach(({ gain }) => gain.gain.setTargetAtTime(volume, this.ctx!.currentTime, 0.01))
  }
}

export const engine = new AudioEngine()

export function computePeaks(buffer: AudioBuffer, bars = 36) {
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i))
  const size = Math.max(1, Math.floor(buffer.length / bars))
  const peaks: number[] = []
  for (let b = 0; b < bars; b++) {
    let max = 0
    const start = b * size
    const end = Math.min(buffer.length, start + size)
    for (const data of channels) {
      for (let i = start; i < end; i += 8) max = Math.max(max, Math.abs(data[i]))
    }
    peaks.push(max)
  }
  const top = Math.max(...peaks, 0.001)
  return peaks.map((p) => p / top)
}
