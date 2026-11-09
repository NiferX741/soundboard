import { AudioWaveform, FileAudio, Plus, Settings, Sparkles, Square, Volume2, VolumeX } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { PadEditor } from '@/components/PadEditor'
import { PadTile } from '@/components/PadTile'
import { SettingsDialog } from '@/components/SettingsDialog'
import { VoiceTab } from '@/components/VoiceTab'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { deletePad, loadPads, savePad } from '@/lib/db'
import { buildDemoSounds, type DemoSound } from '@/lib/demo'
import { computePeaks, engine } from '@/lib/engine'
import { blocksTyping, formatKey, hotkeyFromEvent, nextFreeKey, toAccelerator } from '@/lib/keys'
import { HUES, type Pad } from '@/lib/types'

const AUDIO_EXT = /\.(mp3|wav|ogg|oga|opus|m4a|aac|flac|webm|weba)$/i

const storage = {
  num: (key: string, fallback: number) => {
    const raw = localStorage.getItem(key)
    const n = raw === null ? NaN : Number(raw)
    return Number.isFinite(n) ? n : fallback
  },
}

interface Source {
  name: string
  blob: Blob
  loop?: boolean
  hue?: number
}

function prettyName(file: string) {
  return file.replace(AUDIO_EXT, '').replace(/[_-]+/g, ' ').trim() || 'Son'
}

function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
}

export default function App() {
  const [pads, setPads] = useState<Pad[]>([])
  const [ready, setReady] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const [busy, setBusy] = useState(false)
  const [outputChoices, setOutputChoices] = useState<{ id: string; label: string }[] | null>(null)
  const [masterVolume, setMasterVolume] = useState(() => storage.num('sb.master', 0.8))
  const [polyphony, setPolyphony] = useState(() => localStorage.getItem('sb.polyphony') !== '0')
  const [globalHotkeys, setGlobalHotkeys] = useState(() => {
    const raw = localStorage.getItem('sb.global')
    if (raw === null) return typeof window !== 'undefined' && !!window.soundboard
    return raw === '1'
  })
  const [outputLabel, setOutputLabel] = useState<string | null>(() => localStorage.getItem('sb.sinkLabel'))
  const [tab, setTab] = useState<'pads' | 'voice'>(() => (localStorage.getItem('sb.tab') === 'voice' ? 'voice' : 'pads'))

  const playing = useSyncExternalStore(engine.subscribe, engine.getSnapshot)
  const padsRef = useRef(pads)
  const triggerRef = useRef<(pad: Pad) => void>(() => undefined)
  const recentGlobal = useRef(new Map<string, number>())
  const failedHotkeys = useRef('')
  const saveTimers = useRef(new Map<string, number>())
  const fileInput = useRef<HTMLInputElement>(null)

  const showNotice = useCallback((message: string) => {
    setNotice(message)
  }, [])

  useEffect(() => {
    padsRef.current = pads
  }, [pads])

  useEffect(() => {
    if (!notice) return
    const t = window.setTimeout(() => setNotice(null), 7000)
    return () => window.clearTimeout(t)
  }, [notice])

  useEffect(() => {
    document.documentElement.classList.add('dark')
    const sink = localStorage.getItem('sb.sink')
    if (sink) engine.restoreOutput(sink)
    loadPads()
      .then(setPads)
      .catch(() => showNotice("Impossible de lire les sons enregistrés dans ce navigateur."))
      .finally(() => setReady(true))
  }, [showNotice])

  useEffect(() => {
    engine.setMasterVolume(masterVolume)
    localStorage.setItem('sb.master', String(masterVolume))
  }, [masterVolume])

  useEffect(() => {
    localStorage.setItem('sb.polyphony', polyphony ? '1' : '0')
  }, [polyphony])

  useEffect(() => {
    localStorage.setItem('sb.global', globalHotkeys ? '1' : '0')
  }, [globalHotkeys])

  useEffect(() => {
    localStorage.setItem('sb.tab', tab)
  }, [tab])

  useEffect(() => {
    const warm = () => void engine.preload(padsRef.current)
    window.addEventListener('pointerdown', warm, { once: true })
    window.addEventListener('keydown', warm, { once: true })
    return () => {
      window.removeEventListener('pointerdown', warm)
      window.removeEventListener('keydown', warm)
    }
  }, [])

  const schedulePersist = useCallback((id: string) => {
    window.clearTimeout(saveTimers.current.get(id))
    saveTimers.current.set(
      id,
      window.setTimeout(() => {
        saveTimers.current.delete(id)
        const pad = padsRef.current.find((p) => p.id === id)
        if (pad) savePad(pad).catch(() => showNotice('Sauvegarde impossible : le stockage du navigateur est peut-être plein.'))
      }, 250),
    )
  }, [showNotice])

  const updatePad = useCallback(
    (id: string, patch: Partial<Pad>) => {
      setPads((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)))
      padsRef.current = padsRef.current.map((p) => (p.id === id ? { ...p, ...patch } : p))
      if (patch.volume !== undefined) engine.setPadVolume(id, patch.volume)
      if (patch.loop === false) engine.stop(id)
      schedulePersist(id)
    },
    [schedulePersist],
  )

  const removePad = useCallback((id: string) => {
    engine.forget(id)
    window.clearTimeout(saveTimers.current.get(id))
    saveTimers.current.delete(id)
    setPads((prev) => prev.filter((p) => p.id !== id))
    setEditingId(null)
    deletePad(id).catch(() => undefined)
  }, [])

  const trigger = useCallback(
    (pad: Pad) => {
      if (pad.loop && engine.isPlaying(pad.id)) return engine.stop(pad.id)
      engine.play(pad, !polyphony).catch(() => showNotice(`« ${pad.name} » n'a pas pu être lu.`))
    },
    [polyphony, showNotice],
  )

  useEffect(() => {
    triggerRef.current = trigger
  }, [trigger])

  const addSources = useCallback(
    async (sources: Source[]) => {
      if (!sources.length) return
      setBusy(true)
      const failed: string[] = []
      const created: Pad[] = []
      const used = new Set(padsRef.current.flatMap((p) => (p.hotkey ? [p.hotkey] : [])))
      let order = padsRef.current.reduce((max, p) => Math.max(max, p.order), -1) + 1

      for (const src of sources) {
        try {
          const buffer = await engine.decode(src.blob)
          const hotkey = nextFreeKey(used)
          if (hotkey) used.add(hotkey)
          const pad: Pad = {
            id: crypto.randomUUID(),
            name: src.name.slice(0, 40),
            hue: src.hue ?? HUES[(order + created.length) % HUES.length],
            hotkey,
            volume: 1,
            loop: src.loop ?? false,
            order: order++,
            duration: buffer.duration,
            peaks: computePeaks(buffer),
            blob: src.blob,
          }
          engine.cache(pad.id, buffer)
          await savePad(pad)
          created.push(pad)
        } catch {
          failed.push(src.name)
        }
      }

      setPads((prev) => [...prev, ...created])
      setBusy(false)
      void navigator.storage?.persist?.()
      if (failed.length) showNotice(`Format non reconnu ou fichier illisible : ${failed.join(', ')}`)
    },
    [showNotice],
  )

  const addFiles = useCallback(
    (files: File[]) => {
      const audio = files.filter((f) => f.type.startsWith('audio/') || AUDIO_EXT.test(f.name))
      const skipped = files.length - audio.length
      if (skipped && !audio.length) return showNotice("Ces fichiers ne sont pas des sons. Formats acceptés : MP3, WAV, OGG, M4A, FLAC, WebM.")
      void addSources(audio.map((f) => ({ name: prettyName(f.name), blob: f })))
      if (skipped) showNotice(`${skipped} fichier(s) ignoré(s) car ce ne sont pas des sons.`)
    },
    [addSources, showNotice],
  )

  const addDemo = useCallback(() => {
    const sounds: DemoSound[] = buildDemoSounds()
    void addSources(sounds)
  }, [addSources])

  useEffect(() => {
    const api = window.soundboard
    if (!api) return
    return api.onHotkey((hotkey) => {
      recentGlobal.current.set(hotkey, performance.now())
      const pad = padsRef.current.find((p) => p.hotkey === hotkey)
      if (pad) triggerRef.current(pad)
    })
  }, [])

  const hotkeyList = pads.map((pad) => pad.hotkey ?? '').join('|')

  useEffect(() => {
    const api = window.soundboard
    if (!api) return
    let cancel = false
    const timer = window.setTimeout(() => {
      void (async () => {
        if (!globalHotkeys || editingId) {
          await api.setHotkeys([])
          return
        }
        const bindings = padsRef.current.flatMap((pad) => {
          if (!pad.hotkey) return []
          const accelerator = toAccelerator(pad.hotkey)
          return accelerator ? [{ hotkey: pad.hotkey, accelerator }] : []
        })
        if (cancel) return
        const failed = await api.setHotkeys(bindings)
        if (cancel) return
        const signature = [...failed].sort().join('|')
        if (signature === failedHotkeys.current) return
        failedHotkeys.current = signature
        if (signature) showNotice(`Raccourci déjà utilisé ailleurs : ${failed.map((key) => formatKey(key)).join(', ')}.`)
      })()
    }, 40)
    return () => {
      cancel = true
      window.clearTimeout(timer)
    }
  }, [hotkeyList, globalHotkeys, editingId, showNotice])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || editingId || settingsOpen || isTypingTarget(e.target)) return
      if (e.key === 'Escape') return engine.stopAll()
      const hotkey = hotkeyFromEvent(e)
      if (!hotkey) return
      if (performance.now() - (recentGlobal.current.get(hotkey) ?? 0) < 120) return
      const pad = padsRef.current.find((p) => p.hotkey === hotkey)
      if (pad) {
        e.preventDefault()
        trigger(pad)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editingId, settingsOpen, trigger])

  useEffect(() => {
    let depth = 0
    const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes('Files')
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      depth++
      setDragging(true)
    }
    const over = (e: DragEvent) => hasFiles(e) && e.preventDefault()
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return
      depth = Math.max(0, depth - 1)
      if (!depth) setDragging(false)
    }
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      depth = 0
      setDragging(false)
      addFiles([...(e.dataTransfer?.files ?? [])])
    }
    window.addEventListener('dragenter', enter)
    window.addEventListener('dragover', over)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragenter', enter)
      window.removeEventListener('dragover', over)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
    }
  }, [addFiles])

  const applyOutput = async (id: string, label: string) => {
    try {
      await engine.setOutput(id)
      localStorage.setItem('sb.sink', id)
      localStorage.setItem('sb.sinkLabel', label)
      setOutputLabel(label)
      setOutputChoices(null)
    } catch {
      showNotice("Impossible d'utiliser ce périphérique de sortie.")
    }
  }

  const pickOutput = async () => {
    const media = navigator.mediaDevices as MediaDevices & {
      selectAudioOutput?: () => Promise<MediaDeviceInfo>
    }
    const inElectron = navigator.userAgent.includes('Electron')
    try {
      if (media.selectAudioOutput && !inElectron) {
        const device = await media.selectAudioOutput()
        return applyOutput(device.deviceId, device.label || 'Périphérique choisi')
      }
      let devices = await media.enumerateDevices()
      if (devices.some((d) => d.kind === 'audiooutput' && !d.label)) {
        try {
          const stream = await media.getUserMedia({ audio: true })
          stream.getTracks().forEach((t) => t.stop())
          devices = await media.enumerateDevices()
        } catch {
          // les noms resteront génériques
        }
      }
      const outputs = devices
        .filter((d) => d.kind === 'audiooutput')
        .map((d, i) => ({ id: d.deviceId, label: d.label || `Sortie audio ${i + 1}` }))
      if (!outputs.length) return showNotice('Aucun périphérique de sortie audio trouvé.')
      setOutputChoices(outputs)
    } catch (err) {
      if (err instanceof DOMException && err.name === 'NotAllowedError') return
      showNotice("Impossible de lister les périphériques de sortie.")
    }
  }

  const resetOutput = async () => {
    await engine.setOutput('').catch(() => undefined)
    localStorage.removeItem('sb.sink')
    localStorage.removeItem('sb.sinkLabel')
    setOutputLabel(null)
    setOutputChoices(null)
  }

  const editing = pads.find((p) => p.id === editingId) ?? null
  const anyPlaying = playing.size > 0

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,oklch(0.24_0.04_280),transparent_60%)]">
      <header className="sticky top-0 z-20 border-b border-white/10 bg-background/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <div className="flex items-center gap-2 font-semibold tracking-tight">
            <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
              <AudioWaveform className="size-4" />
            </span>
            Soundboard
          </div>

          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <div className="hidden w-40 items-center gap-2 sm:flex">
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={masterVolume === 0 ? 'Réactiver le son' : 'Couper le son'}
                      onClick={() => setMasterVolume(masterVolume === 0 ? 0.8 : 0)}
                    />
                  }
                >
                  {masterVolume === 0 ? <VolumeX /> : <Volume2 />}
                </TooltipTrigger>
                <TooltipContent>Volume général</TooltipContent>
              </Tooltip>
              <Slider
                aria-label="Volume général"
                min={0}
                max={1}
                step={0.01}
                value={[masterVolume]}
                onValueChange={(v) => setMasterVolume(Array.isArray(v) ? v[0] : v)}
              />
            </div>

            <Button variant="destructive" onClick={() => engine.stopAll()} disabled={!anyPlaying}>
              <Square />
              Tout arrêter
            </Button>
            <Button onClick={() => fileInput.current?.click()} disabled={busy}>
              <Plus />
              Ajouter des sons
            </Button>
            <Tooltip>
              <TooltipTrigger
                render={<Button variant="outline" size="icon" aria-label="Réglages" onClick={() => setSettingsOpen(true)} />}
              >
                <Settings />
              </TooltipTrigger>
              <TooltipContent>Réglages</TooltipContent>
            </Tooltip>
          </div>
        </div>
        <div className="mx-auto flex max-w-6xl gap-1 px-4 pb-3" role="tablist" aria-label="Sections">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'pads'}
            onClick={() => setTab('pads')}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${tab === 'pads' ? 'bg-white/10 text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
          >
            Sons
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'voice'}
            onClick={() => setTab('voice')}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${tab === 'voice' ? 'bg-white/10 text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
          >
            Voix
          </button>
        </div>
        <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 pb-3 sm:hidden">
          <Volume2 className="size-4 text-muted-foreground" />
          <Slider
            aria-label="Volume général"
            min={0}
            max={1}
            step={0.01}
            value={[masterVolume]}
            onValueChange={(v) => setMasterVolume(Array.isArray(v) ? v[0] : v)}
          />
        </div>
      </header>

      <input
        ref={fileInput}
        type="file"
        accept="audio/*"
        multiple
        hidden
        data-testid="file-input"
        onChange={(e) => {
          addFiles([...(e.target.files ?? [])])
          e.target.value = ''
        }}
      />

      <main className="mx-auto max-w-6xl px-4 py-6">
        {notice && (
          <div
            role="alert"
            className="mb-4 flex items-start justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            <span>{notice}</span>
            <button type="button" className="underline underline-offset-2" onClick={() => setNotice(null)}>
              Fermer
            </button>
          </div>
        )}

        {tab === 'voice' ? (
          <VoiceTab />
        ) : !ready ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-3" aria-busy>
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="h-36 animate-pulse rounded-2xl bg-white/5" />
            ))}
          </div>
        ) : pads.length === 0 ? (
          <div className="mx-auto mt-16 flex max-w-md flex-col items-center gap-4 rounded-2xl border border-dashed border-white/15 p-8 text-center">
            <span className="grid size-12 place-items-center rounded-xl bg-white/5">
              <FileAudio className="size-6 text-muted-foreground" />
            </span>
            <div>
              <h1 className="text-lg font-semibold">Ta soundboard est vide</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Glisse des fichiers audio n'importe où sur la page, ou choisis-les sur ton ordinateur. Tout reste
                stocké localement dans ce navigateur.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <Button onClick={() => fileInput.current?.click()} disabled={busy}>
                <Plus />
                Ajouter des sons
              </Button>
              <Button variant="outline" onClick={addDemo} disabled={busy}>
                <Sparkles />
                Essayer avec des sons de démo
              </Button>
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-3">
              {pads.map((pad) => (
                <PadTile
                  key={pad.id}
                  pad={pad}
                  playing={playing.get(pad.id)}
                  onTrigger={trigger}
                  onEdit={(p) => {
                    setEditingId(p.id)
                    void window.soundboard?.setHotkeys([])
                  }}
                />
              ))}
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                disabled={busy}
                className="flex h-36 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-white/20 text-sm text-muted-foreground outline-none transition-colors hover:border-white/40 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
              >
                <Plus className="size-5" />
                Ajouter des sons
              </button>
            </div>
            <p className="mt-6 text-center text-xs text-muted-foreground">
              {window.soundboard && globalHotkeys
                ? 'Les raccourcis marchent aussi quand la fenêtre est en arrière-plan. '
                : 'Clique ou utilise le raccourci d’un pad pour le jouer. '}
              <kbd className="font-mono">Échap</kbd> arrête tout · clic droit pour régler un pad
            </p>
          </>
        )}
      </main>

      {dragging && (
        <div className="pointer-events-none fixed inset-0 z-50 grid place-items-center bg-background/80 backdrop-blur-sm">
          <div className="rounded-2xl border-2 border-dashed border-primary px-10 py-8 text-center">
            <p className="text-lg font-semibold">Dépose tes fichiers audio</p>
            <p className="text-sm text-muted-foreground">Ils seront ajoutés à la soundboard.</p>
          </div>
        </div>
      )}

      <PadEditor
        pad={editing}
        pads={pads}
        onClose={() => setEditingId(null)}
        onChange={updatePad}
        onDelete={removePad}
      />
      <SettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        polyphony={polyphony}
        onPolyphonyChange={setPolyphony}
        canChooseOutput={engine.canChooseOutput}
        outputLabel={outputLabel}
        onPickOutput={pickOutput}
        outputChoices={outputChoices}
        onSelectOutput={applyOutput}
        onResetOutput={resetOutput}
        desktop={!!window.soundboard}
        globalHotkeys={globalHotkeys}
        onGlobalHotkeysChange={setGlobalHotkeys}
        blockedKeys={pads.flatMap((pad) => (pad.hotkey && blocksTyping(pad.hotkey) ? [formatKey(pad.hotkey)] : []))}
      />
    </div>
  )
}
