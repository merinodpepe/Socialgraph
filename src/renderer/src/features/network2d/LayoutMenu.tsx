import * as Popover from '@radix-ui/react-popover'
import { type LayoutAction, useLayout } from '@renderer/store/layout'
import { Button } from '@renderer/ui/Button'
import { LayoutGrid, Pause, Pin, Play, Shuffle, Sparkles, Target, Ungroup, Zap } from 'lucide-react'
import type { ReactNode } from 'react'

function Option({
  icon,
  title,
  hint,
  action,
}: {
  icon: ReactNode
  title: string
  hint: string
  action: LayoutAction
}) {
  const run = useLayout((s) => s.run)
  return (
    <button
      type="button"
      onClick={() => run(action)}
      className="flex w-full items-start gap-3 rounded-md px-2 py-2 text-left hover:bg-surface-2"
    >
      <span className="mt-0.5 text-accent">{icon}</span>
      <span className="flex flex-col">
        <span className="font-medium text-sm">{title}</span>
        <span className="text-muted text-xs">{hint}</span>
      </span>
    </button>
  )
}

function Slider(props: {
  label: string
  value: number
  min: number
  max: number
  step: number
  onChange: (v: number) => void
}) {
  return (
    <label className="flex flex-col gap-1 text-xs">
      <span className="flex justify-between text-muted">
        {props.label} <span className="tabular-nums">{props.value}</span>
      </span>
      <input
        type="range"
        min={props.min}
        max={props.max}
        step={props.step}
        value={props.value}
        onChange={(e) => props.onChange(Number(e.target.value))}
      />
    </label>
  )
}

/** Menú "Organizar": elegir cómo se colocan las personas en la red. */
export function LayoutMenu() {
  const run = useLayout((s) => s.run)
  const running = useLayout((s) => s.organicRunning)
  const physics = useLayout((s) => s.physics)
  const setPhysics = useLayout((s) => s.setPhysics)
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <Button size="sm" variant={running ? 'primary' : 'ghost'}>
          <LayoutGrid className="size-3.5" /> Organizar
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          className="z-50 w-80 rounded-lg border border-border bg-surface p-2 text-fg shadow-xl"
        >
          <Option
            action="rings"
            icon={<Target className="size-4" />}
            title="Anillos de cercanía"
            hint="Tú en el centro; cuanto más cercana la relación, más cerca. Cada círculo en su sector."
          />
          <Option
            action="circles"
            icon={<Ungroup className="size-4" />}
            title="Por círculos"
            hint="Un grupo compacto por círculo principal."
          />
          <div className="my-1 rounded-md border border-border p-2">
            <div className="flex items-center gap-2">
              <Sparkles className="size-4 text-accent" />
              <span className="flex-1 font-medium text-sm">Orgánico</span>
              {running ? (
                <Button size="sm" variant="primary" onClick={() => run('organic-stop')}>
                  <Pause className="size-3.5" /> Detener
                </Button>
              ) : (
                <>
                  <Button size="sm" onClick={() => run('organic-start')}>
                    <Play className="size-3.5" /> Ejecutar
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => run('organic-burst')}
                    title="Ejecutar 3 segundos"
                  >
                    <Zap className="size-3.5" /> 3 s
                  </Button>
                </>
              )}
            </div>
            <p className="mt-1 mb-2 text-muted text-xs">
              Las relaciones cercanas atraen y todos se repelen. Los nodos que arrastraste se quedan fijos.
            </p>
            <div className="flex flex-col gap-2">
              <Slider
                label="Repulsión"
                value={physics.repulsion}
                min={1}
                max={60}
                step={1}
                onChange={(repulsion) => setPhysics({ repulsion })}
              />
              <Slider
                label="Gravedad"
                value={physics.gravity}
                min={0}
                max={5}
                step={0.1}
                onChange={(gravity) => setPhysics({ gravity })}
              />
              <Slider
                label="Atracción por cercanía"
                value={physics.attraction}
                min={0}
                max={3}
                step={0.1}
                onChange={(attraction) => setPhysics({ attraction })}
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-1 pt-1">
            <Button size="sm" variant="ghost" onClick={() => run('scatter')}>
              <Shuffle className="size-3.5" /> Dispersar
            </Button>
            <Button size="sm" variant="ghost" onClick={() => run('noverlap')}>
              Separar solapados
            </Button>
            <Button size="sm" variant="ghost" onClick={() => run('unpin')}>
              <Pin className="size-3.5" /> Desfijar
            </Button>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
