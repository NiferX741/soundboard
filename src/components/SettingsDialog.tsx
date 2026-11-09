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
  outputChoices: { id: string; label: string }[] | null
  onSelectOutput: (id: string, label: string) => void
  onResetOutput: () => void
  desktop: boolean
  globalHotkeys: boolean
  onGlobalHotkeysChange: (value: boolean) => void
  blockedKeys: string[]
}

export function SettingsDialog({
  open,
  onOpenChange,
  polyphony,
  onPolyphonyChange,
  canChooseOutput,
  outputLabel,
  onPickOutput,
  outputChoices,
  onSelectOutput,
  onResetOutput,
  desktop,
  globalHotkeys,
  onGlobalHotkeysChange,
  blockedKeys,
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
            <div className="flex items-center justify-between gap-4">
              <Label htmlFor="global-hotkeys">Raccourcis même en arrière-plan</Label>
              {desktop && (
                <Switch id="global-hotkeys" checked={globalHotkeys} onCheckedChange={onGlobalHotkeysChange} />
              )}
            </div>
            {desktop ? (
              <p className="text-xs text-muted-foreground">
                {globalHotkeys
                  ? 'Les touches des pads déclenchent les sons même quand une autre fenêtre est devant, par exemple un jeu ou Discord.'
                  : 'Désactivé : les raccourcis ne marchent que lorsque Soundboard est au premier plan.'}{' '}
                {globalHotkeys && blockedKeys.length > 0 && (
                  <>
                    Les touches {blockedKeys.join(', ')} sont captées partout, y compris quand tu écris. Pour les
                    récupérer, utilise Ctrl ou Alt avec la touche, ou désactive cette option.
                  </>
                )}
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                Dans le navigateur, les raccourcis ne marchent que tant que cette page est au premier plan. L'application
                de bureau les fait fonctionner même en arrière-plan.
              </p>
            )}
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
                {outputChoices && (
                  <ul className="grid gap-1" aria-label="Périphériques de sortie">
                    {outputChoices.map((d) => (
                      <li key={d.id}>
                        <Button
                          variant="secondary"
                          className="w-full justify-start"
                          onClick={() => onSelectOutput(d.id, d.label)}
                        >
                          {d.label}
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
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
