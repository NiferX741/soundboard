import { Keyboard, Trash2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { formatKey, hotkeyFromEvent } from '@/lib/keys'
import { HUES, type Pad } from '@/lib/types'
import { cn } from '@/lib/utils'

interface Props {
  pad: Pad | null
  pads: Pad[]
  onClose: () => void
  onChange: (id: string, patch: Partial<Pad>) => void
  onDelete: (id: string) => void
}

export function PadEditor({ pad, pads, onClose, onChange, onDelete }: Props) {
  return (
    <Dialog open={pad !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        {pad && <EditorBody key={pad.id} pad={pad} pads={pads} onClose={onClose} onChange={onChange} onDelete={onDelete} />}
      </DialogContent>
    </Dialog>
  )
}

function EditorBody({ pad, pads, onClose, onChange, onDelete }: Props & { pad: Pad }) {
  const [name, setName] = useState(pad.name)
  const [capturing, setCapturing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [stolenFrom, setStolenFrom] = useState<string | null>(null)

  useEffect(() => {
    if (!capturing) return
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault()
      e.stopPropagation()
      if (e.key === 'Escape') return setCapturing(false)
      if (e.key === 'Backspace' || e.key === 'Delete') {
        onChange(pad.id, { hotkey: null })
        setStolenFrom(null)
        return setCapturing(false)
      }
      const key = hotkeyFromEvent(e)
      if (!key) return
      const owner = pads.find((p) => p.id !== pad.id && p.hotkey === key)
      if (owner) onChange(owner.id, { hotkey: null })
      setStolenFrom(owner?.name ?? null)
      onChange(pad.id, { hotkey: key })
      setCapturing(false)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [capturing, pad.id, pads, onChange])

  const restoreEmptyName = () => {
    if (!name.trim()) setName(pad.name)
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Réglages du pad</DialogTitle>
        <DialogDescription>Nom, couleur, raccourci clavier et volume de ce son.</DialogDescription>
      </DialogHeader>

      <div className="grid gap-4">
        <div className="grid gap-1.5">
          <Label htmlFor="pad-name">Nom</Label>
          <Input
            id="pad-name"
            value={name}
            maxLength={40}
            onChange={(e) => {
              setName(e.target.value)
              if (e.target.value.trim()) onChange(pad.id, { name: e.target.value.trim() })
            }}
            onBlur={restoreEmptyName}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          />
        </div>

        <div className="grid gap-1.5">
          <Label>Couleur</Label>
          <div className="flex flex-wrap gap-2">
            {HUES.map((hue) => (
              <button
                key={hue}
                type="button"
                aria-label={`Couleur ${hue}`}
                aria-pressed={pad.hue === hue}
                onClick={() => onChange(pad.id, { hue })}
                className={cn(
                  'size-7 rounded-full ring-offset-2 ring-offset-popover transition-shadow outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  pad.hue === hue && 'ring-2 ring-foreground',
                )}
                style={{ background: `oklch(0.74 0.17 ${hue})` }}
              />
            ))}
          </div>
        </div>

        <div className="grid gap-1.5">
          <Label>Raccourci clavier</Label>
          <div className="flex items-center gap-2">
            <Button
              variant={capturing ? 'default' : 'outline'}
              onClick={() => setCapturing((c) => !c)}
              className="min-w-44 justify-start"
            >
              <Keyboard />
              {capturing ? 'Appuie sur une touche…' : pad.hotkey ? formatKey(pad.hotkey) : 'Aucun'}
            </Button>
            {pad.hotkey && !capturing && (
              <Button variant="ghost" size="icon" aria-label="Retirer le raccourci" onClick={() => onChange(pad.id, { hotkey: null })}>
                <X />
              </Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            {capturing
              ? 'Retour arrière pour effacer, Échap pour annuler. Ajoute Ctrl ou Alt pour laisser la touche libre quand tu écris.'
              : stolenFrom
                ? `Cette touche était utilisée par « ${stolenFrom} », elle lui a été retirée.`
                : 'Clique, puis appuie sur la touche. Ctrl ou Alt en plus évite de bloquer la frappe.'}
          </p>
        </div>

        <div className="grid gap-2">
          <div className="flex items-center justify-between">
            <Label>Volume</Label>
            <span className="text-xs text-muted-foreground tabular-nums">{Math.round(pad.volume * 100)} %</span>
          </div>
          <Slider
            aria-label="Volume du pad"
            min={0}
            max={1}
            step={0.01}
            value={[pad.volume]}
            onValueChange={(v) => onChange(pad.id, { volume: Array.isArray(v) ? v[0] : v })}
          />
        </div>

        <div className="flex items-center justify-between rounded-lg border p-3">
          <div>
            <Label htmlFor="pad-loop">Lecture en boucle</Label>
            <p className="mt-1 text-xs text-muted-foreground">Un second appui arrête le son.</p>
          </div>
          <Switch id="pad-loop" checked={pad.loop} onCheckedChange={(loop) => onChange(pad.id, { loop })} />
        </div>
      </div>

      <DialogFooter className="sm:justify-between">
        {confirmDelete ? (
          <Button variant="destructive" onClick={() => onDelete(pad.id)}>
            <Trash2 />
            Confirmer la suppression
          </Button>
        ) : (
          <Button variant="ghost" className="text-destructive" onClick={() => setConfirmDelete(true)}>
            <Trash2 />
            Supprimer
          </Button>
        )}
        <Button onClick={onClose}>Terminé</Button>
      </DialogFooter>
    </>
  )
}
