import { Speaker } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  polyphony: boolean
  onPolyphonyChange: (value: boolean) => void
  canChooseOutput: boolean
  outputLabel: string | null
  onPickOutput: () => void
  onResetOutput: () => void
}

export function SettingsDialog({
  open,
  onOpenChange,
  polyphony,
  onPolyphonyChange,
  canChooseOutput,
  outputLabel,
  onPickOutput,
  onResetOutput,
}: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Réglages</DialogTitle>
          <DialogDescription>Le comportement général de la soundboard.</DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
            <div>
              <Label htmlFor="polyphony">Superposer les sons</Label>
              <p className="mt-1 text-xs text-muted-foreground">
                Désactivé, un nouveau son coupe celui qui joue déjà.
              </p>
            </div>
            <Switch id="polyphony" checked={polyphony} onCheckedChange={onPolyphonyChange} />
          </div>

          <div className="grid gap-2 rounded-lg border p-3">
            <Label>Sortie audio</Label>
            {canChooseOutput ? (
              <>
                <p className="text-xs text-muted-foreground">
                  {outputLabel
                    ? `Les sons sortent sur « ${outputLabel} ».`
                    : 'Les sons sortent sur le périphérique par défaut du système.'}{' '}
                  Choisis un câble audio virtuel pour envoyer la soundboard dans Discord, OBS ou un jeu.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" onClick={onPickOutput}>
                    <Speaker />
                    Choisir un périphérique…
                  </Button>
                  {outputLabel && (
                    <Button variant="ghost" onClick={onResetOutput}>
                      Revenir au défaut
                    </Button>
                  )}
                </div>
              </>
            ) : (
              <p className="text-xs text-muted-foreground">
                Ton navigateur ne permet pas de changer la sortie audio. Utilise Chrome ou Edge pour cette option.
              </p>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
