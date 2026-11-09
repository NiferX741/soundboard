import { Mic, MicOff } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import { DEFAULT_VOICE, PRESETS, TONES, voice, type VoiceParams } from '@/lib/voice'
import { cn } from '@/lib/utils'

function loadParams(): VoiceParams {
  try {
    const raw = localStorage.getItem('sb.voice')
    if (!raw) return { ...DEFAULT_VOICE }
    const parsed = JSON.parse(raw) as Partial<VoiceParams>
    const tone = parsed.tone === 'telephone' || parsed.tone === 'radio' || parsed.tone === 'sourd' ? parsed.tone : 'plein'
    const num = (value: unknown, fallback: number, min: number, max: number) => {
      const n = typeof value === 'number' ? value : fallback
      return Math.min(max, Math.max(min, n))
    }
    return {
      semitones: num(parsed.semitones, 0, -12, 12),
      echo: num(parsed.echo, 0, 0, 1),
      robot: num(parsed.robot, 0, 0, 1),
      grit: num(parsed.grit, 0, 0, 1),
      volume: num(parsed.volume, 1, 0, 1),
      tone,
    }
  } catch {
    return { ...DEFAULT_VOICE }
  }
}

function sliderValue(value: number | readonly number[]) {
  return typeof value === 'number' ? value : value[0]
}

function samePreset(params: VoiceParams, preset: (typeof PRESETS)[number]['params']) {
  return (
    params.semitones === preset.semitones &&
    params.echo === preset.echo &&
    params.robot === preset.robot &&
    params.tone === preset.tone &&
    params.grit === preset.grit
  )
}

export function VoiceTab() {
  const [params, setParams] = useState<VoiceParams>(loadParams)
  const [running, setRunning] = useState(voice.isRunning)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [level, setLevel] = useState(0)
  const [mics, setMics] = useState<{ id: string; label: string }[]>([])
  const [deviceId, setDeviceId] = useState('')

  useEffect(() => {
    voice.setParams(params)
    localStorage.setItem('sb.voice', JSON.stringify(params))
  }, [params])

  useEffect(() => {
    if (!running) return
    const analyser = voice.analyser
    if (!analyser) return
    const data = new Uint8Array(analyser.fftSize)
    let frame = 0
    const tick = () => {
      analyser.getByteTimeDomainData(data)
      let sum = 0
      for (const value of data) {
        const sample = (value - 128) / 128
        sum += sample * sample
      }
      setLevel(Math.min(1, Math.sqrt(sum / data.length) * 4))
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [running])

  const refreshMics = async () => {
    const list = await voice.microphones()
    setMics(list)
    setDeviceId((current) => current || list[0]?.id || '')
  }

  const start = async (id: string) => {
    setBusy(true)
    setError(null)
    try {
      await voice.start(id || undefined)
      setRunning(true)
      await refreshMics()
    } catch (err) {
      setRunning(false)
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        setError('Le micro est bloqué. Autorise-le pour ce site, puis réessaie.')
      } else if (err instanceof DOMException && err.name === 'NotFoundError') {
        setError('Aucun micro trouvé sur cette machine.')
      } else if (err instanceof Error && err.message) {
        setError(err.message)
      } else {
        setError("Impossible d'ouvrir le micro.")
      }
    } finally {
      setBusy(false)
    }
  }

  const patch = (next: Partial<VoiceParams>) => setParams((current) => ({ ...current, ...next }))

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div>
        <h1 className="text-lg font-semibold">Modifier la voix</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Le micro est transformé en direct : hauteur, écho, robot, téléphone. Mets un casque, sinon les haut-parleurs
          reviennent dans le micro. La voix sort sur le même périphérique que les sons.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant={running ? 'destructive' : 'default'}
          disabled={busy}
          onClick={() => {
            if (running) {
              voice.stop()
              setRunning(false)
              setLevel(0)
            } else {
              void start(deviceId)
            }
          }}
        >
          {running ? <MicOff /> : <Mic />}
          {running ? 'Couper le micro' : 'Activer le micro'}
        </Button>
        <div className="flex h-8 min-w-36 flex-1 items-center gap-2" aria-hidden={!running}>
          <span className="text-xs text-muted-foreground">Niveau</span>
          <span className="relative h-2 flex-1 overflow-hidden rounded-full bg-white/10">
            <span className="absolute inset-y-0 left-0 rounded-full bg-primary" style={{ width: `${running ? level * 100 : 0}%` }} />
          </span>
        </div>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      {mics.length > 1 && (
        <div className="grid gap-1.5">
          <Label htmlFor="mic">Micro</Label>
          <select
            id="mic"
            value={deviceId}
            onChange={(event) => {
              const id = event.target.value
              setDeviceId(id)
              if (running) void start(id)
            }}
            className="h-8 rounded-lg border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {mics.map((mic) => (
              <option key={mic.id} value={mic.id}>
                {mic.label}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="grid gap-2">
        <h2 className="text-sm font-medium">Effets</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {PRESETS.map((preset) => {
            const selected = samePreset(params, preset.params)
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={selected}
                onClick={() => patch(preset.params)}
                className={cn(
                  'rounded-xl border px-3 py-3 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                  selected ? 'border-primary bg-primary text-primary-foreground' : 'border-white/15 bg-white/5 hover:bg-white/10',
                )}
              >
                {preset.name}
              </button>
            )
          })}
        </div>
      </div>

      <div className="grid gap-5 rounded-2xl border border-white/10 bg-white/5 p-4">
        <Field label="Hauteur" value={params.semitones === 0 ? 'Normale' : `${params.semitones > 0 ? '+' : ''}${params.semitones} demi-tons`}>
          <Slider
            aria-label="Hauteur de la voix"
            min={-12}
            max={12}
            step={1}
            value={[params.semitones]}
            onValueChange={(value) => patch({ semitones: sliderValue(value) })}
          />
        </Field>
        <Field label="Écho" value={`${Math.round(params.echo * 100)} %`}>
          <Slider
            aria-label="Écho"
            min={0}
            max={1}
            step={0.01}
            value={[params.echo]}
            onValueChange={(value) => patch({ echo: sliderValue(value) })}
          />
        </Field>
        <Field label="Robot" value={`${Math.round(params.robot * 100)} %`}>
          <Slider
            aria-label="Effet robot"
            min={0}
            max={1}
            step={0.01}
            value={[params.robot]}
            onValueChange={(value) => patch({ robot: sliderValue(value) })}
          />
        </Field>
        <Field label="Volume de la voix" value={`${Math.round(params.volume * 100)} %`}>
          <Slider
            aria-label="Volume de la voix"
            min={0}
            max={1}
            step={0.01}
            value={[params.volume]}
            onValueChange={(value) => patch({ volume: sliderValue(value) })}
          />
        </Field>
        <div className="grid gap-2">
          <Label>Couleur</Label>
          <div className="flex flex-wrap gap-2">
            {TONES.map((tone) => (
              <button
                key={tone.id}
                type="button"
                aria-pressed={params.tone === tone.id}
                onClick={() => patch({ tone: tone.id })}
                className={cn(
                  'rounded-lg border px-3 py-1.5 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                  params.tone === tone.id ? 'border-primary bg-white/15' : 'border-white/15 hover:bg-white/10',
                )}
              >
                {tone.name}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

function Field({ label, value, children }: { label: string; value: string; children: ReactNode }) {
  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between">
        <Label>{label}</Label>
        <span className="text-xs text-muted-foreground tabular-nums">{value}</span>
      </div>
      {children}
    </div>
  )
}
