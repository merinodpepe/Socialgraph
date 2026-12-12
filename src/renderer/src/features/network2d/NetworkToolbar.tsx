import { SIZE_MODES } from '@domain/encoding'
import * as Popover from '@radix-ui/react-popover'
import { useLayout } from '@renderer/store/layout'
import { useNetwork } from '@renderer/store/network'
import { Button } from '@renderer/ui/Button'
import { Select } from '@renderer/ui/Select'
import { CLOSENESS_MAX, CLOSENESS_MIN, TIE_TYPE_LABELS, TIE_TYPES } from '@shared/schema'
import { Eye, EyeOff, Filter, Maximize, SlidersHorizontal } from 'lucide-react'
import type { ReactNode } from 'react'
import { LayoutMenu } from './LayoutMenu'

const POPOVER = 'z-50 w-64 rounded-lg border border-border bg-surface p-3 text-fg text-sm shadow-xl'

function Toggle({
  checked,
  onChange,
  children,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  children: ReactNode
}) {
  return (
    <label className="flex items-center gap-2 py-0.5">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {children}
    </label>
  )
}

/** Controles de la vista Red: organizar, encuadrar, qué se ve, filtros y "mostrar todo". */
export function NetworkToolbar() {
  const n = useNetwork()
  const hiddenCount = n.hiddenCircleIds.size + n.hiddenPersonIds.size
  const filtering = n.tieTypes.size < TIE_TYPES.length || n.minCloseness > CLOSENESS_MIN
  return (
    <>
      {hiddenCount > 0 && (
        <div className="absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-amber-500/50 bg-surface/95 py-1 pr-1 pl-3 text-sm shadow">
          <EyeOff className="size-3.5 text-amber-500" aria-hidden />
          {hiddenCount} oculto{hiddenCount === 1 ? '' : 's'}
          <Button size="sm" variant="secondary" onClick={n.showAll}>
            <Eye className="size-3.5" /> Mostrar todo
          </Button>
        </div>
      )}
      <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5 rounded-lg border border-border bg-surface/95 p-1.5 shadow">
        <LayoutMenu />
        <Button
          size="sm"
          variant="ghost"
          aria-label="Encuadrar todo"
          title="Encuadrar todo"
          onClick={() => useLayout.getState().run('fit')}
        >
          <Maximize className="size-3.5" />
        </Button>
        <Popover.Root>
          <Popover.Trigger asChild>
            <Button size="sm" variant="ghost">
              <SlidersHorizontal className="size-3.5" /> Ver
            </Button>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content align="end" sideOffset={8} className={POPOVER} aria-label="Qué se ve">
              <Toggle checked={n.showLabels} onChange={n.setShowLabels}>
                Nombres
              </Toggle>
              <Toggle checked={n.showHulls} onChange={n.setShowHulls}>
                Cápsulas de color por círculo
              </Toggle>
              <Toggle checked={n.showFamilyLinks} onChange={n.setShowFamilyLinks}>
                Árbol familiar (líneas finas)
              </Toggle>
              <div className="mt-2 flex flex-col gap-1">
                <span className="font-medium text-muted text-xs uppercase">Tamaño de los nodos</span>
                <Select
                  label="Tamaño de los nodos"
                  value={n.sizeMode}
                  onChange={(v) => {
                    const mode = SIZE_MODES.find((m) => m.id === v)
                    if (mode) n.setSizeMode(mode.id)
                  }}
                  options={SIZE_MODES.map((m) => ({ value: m.id, label: m.label }))}
                />
              </div>
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
        <Popover.Root>
          <Popover.Trigger asChild>
            <Button size="sm" variant={filtering ? 'primary' : 'ghost'}>
              <Filter className="size-3.5" /> Filtros
            </Button>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content align="end" sideOffset={8} className={POPOVER}>
              <fieldset className="flex flex-col gap-1">
                <legend className="mb-1 font-medium text-muted text-xs uppercase">Tipos de vínculo</legend>
                {TIE_TYPES.map((t) => (
                  <label key={t} className="flex items-center gap-2">
                    <input type="checkbox" checked={n.tieTypes.has(t)} onChange={() => n.toggleTieType(t)} />
                    {TIE_TYPE_LABELS[t]}
                  </label>
                ))}
              </fieldset>
              <label className="mt-3 flex flex-col gap-1">
                <span className="font-medium text-muted text-xs uppercase">
                  Cercanía mínima: {n.minCloseness}
                </span>
                <input
                  type="range"
                  min={CLOSENESS_MIN}
                  max={CLOSENESS_MAX}
                  step={0.5}
                  value={n.minCloseness}
                  onChange={(e) => n.setMinCloseness(Number(e.target.value))}
                />
              </label>
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      </div>
    </>
  )
}
