import { Repeat, SlidersHorizontal } from 'lucide-react'
import type { CSSProperties } from 'react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { PlayInfo } from '@/lib/engine'
import { formatKey } from '@/lib/keys'
import type { Pad } from '@/lib/types'
import { cn } from '@/lib/utils'

interface Props {
  pad: Pad
  playing: PlayInfo | undefined
  onTrigger: (pad: Pad) => void
  onEdit: (pad: Pad) => void
}

export function PadTile({ pad, playing, onTrigger, onEdit }: Props) {
  const style = {
    '--pad': `oklch(0.74 0.17 ${pad.hue})`,
    '--pad-bg': `oklch(0.27 0.045 ${pad.hue})`,
    '--pad-border': `oklch(0.42 0.08 ${pad.hue})`,
  } as CSSProperties

  return (
    <div className="group relative" style={style}>
      <button
        type="button"
        aria-label={`Jouer ${pad.name}`}
        aria-pressed={!!playing}
        onPointerDown={(e) => {
          if (e.button === 0) onTrigger(pad)
        }}
        onClick={(e) => {
          if (e.detail === 0) onTrigger(pad)
        }}
        onContextMenu={(e) => {
          e.preventDefault()
          onEdit(pad)
        }}
        className={cn(
          'relative flex h-36 w-full touch-manipulation flex-col justify-between overflow-hidden rounded-2xl border bg-(--pad-bg) border-(--pad-border) p-3 text-left outline-none transition-[transform,box-shadow,border-color] select-none',
          'focus-visible:ring-3 focus-visible:ring-ring/60 active:scale-[0.97]',
          playing && 'border-(--pad) shadow-[0_0_28px_-4px_var(--pad)]',
        )}
      >
        {playing && (
          <span
            key={playing.token}
            aria-hidden
            className="pointer-events-none absolute inset-0 origin-left bg-(--pad)/25"
            style={{
              animation: `pad-fill ${playing.duration}s linear ${playing.loop ? 'infinite' : 'forwards'}`,
            }}
          />
        )}
        <span className="relative flex items-center gap-1.5">
          {pad.hotkey && (
            <kbd className="rounded-md border border-white/15 bg-black/30 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white/80">
              {formatKey(pad.hotkey)}
            </kbd>
          )}
          {pad.loop && <Repeat className="size-3.5 text-(--pad)" aria-label="En boucle" />}
        </span>
        <span className="relative line-clamp-2 text-[15px] leading-tight font-semibold text-white">{pad.name}</span>
        <span aria-hidden className="relative flex h-5 items-end gap-px">
          {pad.peaks.map((p, i) => (
            <span
              key={i}
              className="flex-1 rounded-full bg-(--pad)/70"
              style={{ height: `${Math.max(8, p * 100)}%` }}
            />
          ))}
        </span>
      </button>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={`Réglages de ${pad.name}`}
              onClick={() => onEdit(pad)}
              className="absolute top-2 right-2 bg-black/30 text-white/80 opacity-100 hover:bg-black/50 hover:text-white md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
            />
          }
        >
          <SlidersHorizontal />
        </TooltipTrigger>
        <TooltipContent>Réglages</TooltipContent>
      </Tooltip>
    </div>
  )
}
