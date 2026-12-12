import { createCircle, deleteCircle, updateCircle } from '@domain/commands'
import { circleWithDescendants } from '@domain/graph-model'
import { paletteColor } from '@domain/palette'
import * as Menu from '@radix-ui/react-dropdown-menu'
import { undoableToast } from '@renderer/features/actions/actions'
import { cn } from '@renderer/lib/cn'
import { useData } from '@renderer/store/data'
import { useNetwork } from '@renderer/store/network'
import { useSelection } from '@renderer/store/selection'
import { toast } from '@renderer/store/toasts'
import { useViewStore } from '@renderer/store/view'
import { EmptyState } from '@renderer/ui/EmptyState'
import type { Circle } from '@shared/schema'
import { CircleDot, Eye, EyeOff, MoreHorizontal, Plus, Shrink } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

const MENU_ITEM =
  'flex cursor-default items-center gap-2 rounded px-2 py-1.5 text-sm outline-none data-[highlighted]:bg-surface-2'

/** Árbol de círculos: color, número de personas y todas las acciones sobre cada círculo. */
export function CirclesPanel() {
  const snapshot = useData((s) => s.snapshot)
  const run = useData((s) => s.run)
  const [renaming, setRenaming] = useState<string | null>(null)
  const { circles, memberships } = snapshot

  const { rows, counts } = useMemo(() => {
    const counts = new Map<string, number>()
    for (const m of memberships) counts.set(m.circleId, (counts.get(m.circleId) ?? 0) + 1)
    const children = new Map<string | null, Circle[]>()
    for (const c of circles) children.set(c.parentId, [...(children.get(c.parentId) ?? []), c])
    const rows: Array<{ circle: Circle; depth: number }> = []
    const walk = (parent: string | null, depth: number) => {
      for (const c of [...(children.get(parent) ?? [])].sort(
        (a, b) => a.sort - b.sort || a.name.localeCompare(b.name),
      )) {
        rows.push({ circle: c, depth })
        walk(c.id, depth + 1)
      }
    }
    walk(null, 0)
    return { rows, counts }
  }, [circles, memberships])

  const newCircle = async (parentId: string | null) => {
    const base = 'Nuevo círculo'
    let name = base
    for (let i = 2; circles.some((c) => c.name.toLowerCase() === name.toLowerCase()); i++)
      name = `${base} ${i}`
    const { command, circleId } = createCircle(snapshot, {
      name,
      color: paletteColor(circles.length),
      parentId,
    })
    if (await run(command)) setRenaming(circleId)
  }

  if (circles.length === 0 && snapshot.persons.length === 0) {
    return (
      <EmptyState icon={CircleDot} title="Sin círculos todavía">
        Aquí aparecerán tus grupos (familia, uni, amigos…) con su color. Llegan al importar tus datos.
      </EmptyState>
    )
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-4 pt-4 pb-2">
        <h2 className="font-medium text-muted text-xs uppercase tracking-wide">Círculos</h2>
        <button
          type="button"
          className="rounded p-1 text-muted hover:bg-surface-2 hover:text-fg"
          aria-label="Nuevo círculo"
          title="Nuevo círculo"
          onClick={() => void newCircle(null)}
        >
          <Plus className="size-4" />
        </button>
      </div>
      <ul className="flex-1 overflow-y-auto px-2 pb-4" aria-label="Lista de círculos">
        {rows.map(({ circle, depth }) => (
          <CircleRow
            key={circle.id}
            circle={circle}
            depth={depth}
            count={counts.get(circle.id) ?? 0}
            renaming={renaming === circle.id}
            onRenameStart={() => setRenaming(circle.id)}
            onRenameEnd={() => setRenaming(null)}
            onNewChild={() => void newCircle(circle.id)}
          />
        ))}
      </ul>
    </div>
  )
}

interface CircleRowProps {
  circle: Circle
  depth: number
  count: number
  renaming: boolean
  onRenameStart: () => void
  onRenameEnd: () => void
  onNewChild: () => void
}

function CircleRow({
  circle,
  depth,
  count,
  renaming,
  onRenameStart,
  onRenameEnd,
  onNewChild,
}: CircleRowProps) {
  const snapshot = useData((s) => s.snapshot)
  const run = useData((s) => s.run)
  const hiddenIds = useNetwork((s) => s.hiddenCircleIds)
  const collapsed = useNetwork((s) => s.collapsedCircleIds.has(circle.id))
  const toggleCircle = useNetwork((s) => s.toggleCircle)
  const toggleCollapse = useNetwork((s) => s.toggleCollapse)
  const [color, setColor] = useState(circle.color)
  useEffect(() => setColor(circle.color), [circle.color])

  const explicitlyHidden = hiddenIds.has(circle.id)
  const hiddenByParent =
    !explicitlyHidden &&
    snapshot.circles.some(
      (c) => hiddenIds.has(c.id) && circleWithDescendants(snapshot.circles, c.id).has(circle.id),
    )
  const hidden = explicitlyHidden || hiddenByParent

  const invalidParents = circleWithDescendants(snapshot.circles, circle.id)
  const parentOptions = [...snapshot.circles]
    .filter((c) => !invalidParents.has(c.id) && c.id !== circle.parentId)
    .sort((a, b) => a.name.localeCompare(b.name, 'es'))

  const patch = (p: Parameters<typeof updateCircle>[2]) => {
    try {
      void run(updateCircle(snapshot, circle, p))
    } catch (error) {
      toast(error instanceof Error ? error.message : String(error), { tone: 'error' })
    }
  }

  const focus = () => {
    useViewStore.getState().setActiveView('red')
    useSelection.getState().focusCircle(circle.id)
  }

  return (
    <li
      className={cn(
        'group flex items-center gap-1.5 rounded-md py-0.5 pr-1 text-sm hover:bg-surface-2',
        hidden && 'opacity-45',
      )}
      style={{ paddingLeft: 6 + depth * 16 }}
      data-testid={`circle-row-${circle.name}`}
    >
      <label
        className="relative flex size-4 shrink-0 cursor-pointer items-center justify-center"
        title="Cambiar color"
      >
        <span
          className="size-2.5 rounded-full ring-offset-1 group-hover:ring-1 group-hover:ring-border"
          style={{ background: color }}
        />
        <input
          type="color"
          aria-label={`Color de ${circle.name}`}
          value={color}
          onChange={(e) => setColor(e.target.value)}
          onBlur={() => color !== circle.color && patch({ color })}
          className="absolute inset-0 cursor-pointer opacity-0"
        />
      </label>

      {renaming ? (
        <RenameInput
          initial={circle.name}
          onDone={(name) => {
            onRenameEnd()
            if (name && name !== circle.name) patch({ name })
          }}
        />
      ) : (
        <button
          type="button"
          className="flex-1 truncate text-left"
          title="Clic: centrar en la red · Doble clic: renombrar"
          onClick={focus}
          onDoubleClick={onRenameStart}
        >
          {circle.name}
          {collapsed && <Shrink className="ml-1 inline size-3 text-muted" aria-label="colapsado" />}
        </button>
      )}

      <span className="text-muted text-xs tabular-nums">{count}</span>

      <button
        type="button"
        aria-label={explicitlyHidden ? `Mostrar ${circle.name}` : `Ocultar ${circle.name}`}
        aria-pressed={explicitlyHidden}
        title={
          hiddenByParent
            ? 'Oculto porque su círculo padre está oculto'
            : explicitlyHidden
              ? 'Mostrar'
              : 'Ocultar (con sus subcírculos)'
        }
        disabled={hiddenByParent}
        onClick={() => toggleCircle(circle.id)}
        className={cn(
          'rounded p-0.5 text-muted hover:text-fg disabled:cursor-not-allowed',
          !hidden && 'opacity-0 group-hover:opacity-100 focus:opacity-100',
        )}
      >
        {hidden ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
      </button>

      <Menu.Root>
        <Menu.Trigger
          aria-label={`Acciones de ${circle.name}`}
          className="rounded p-0.5 text-muted opacity-0 hover:text-fg focus:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100"
        >
          <MoreHorizontal className="size-3.5" />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Content
            align="start"
            sideOffset={4}
            className="z-50 min-w-48 rounded-lg border border-border bg-surface p-1 text-fg shadow-xl"
          >
            <Menu.Item className={MENU_ITEM} onSelect={() => toggleCollapse(circle.id)}>
              {collapsed ? 'Expandir' : 'Colapsar en un nodo'}
            </Menu.Item>
            <Menu.Item className={MENU_ITEM} onSelect={focus}>
              Centrar en la red
            </Menu.Item>
            <Menu.Item className={MENU_ITEM} onSelect={onRenameStart}>
              Renombrar
            </Menu.Item>
            <Menu.Item className={MENU_ITEM} onSelect={onNewChild}>
              Nuevo subcírculo
            </Menu.Item>
            <Menu.Sub>
              <Menu.SubTrigger className={MENU_ITEM}>Mover dentro de…</Menu.SubTrigger>
              <Menu.Portal>
                <Menu.SubContent className="z-50 max-h-80 min-w-44 overflow-y-auto rounded-lg border border-border bg-surface p-1 text-fg shadow-xl">
                  {circle.parentId && (
                    <Menu.Item className={MENU_ITEM} onSelect={() => patch({ parentId: null })}>
                      Nivel superior
                    </Menu.Item>
                  )}
                  {parentOptions.map((c) => (
                    <Menu.Item key={c.id} className={MENU_ITEM} onSelect={() => patch({ parentId: c.id })}>
                      <span className="size-2 rounded-full" style={{ background: c.color }} aria-hidden />
                      {c.name}
                    </Menu.Item>
                  ))}
                </Menu.SubContent>
              </Menu.Portal>
            </Menu.Sub>
            <Menu.Separator className="my-1 h-px bg-border" />
            <Menu.Item
              className={cn(MENU_ITEM, 'text-red-500')}
              onSelect={() => {
                const command = deleteCircle(snapshot, circle.id)
                void run(command).then(
                  (ok) => ok && undoableToast(`${command.label}. Las personas no se borran.`),
                )
              }}
            >
              Borrar círculo
            </Menu.Item>
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>
    </li>
  )
}

function RenameInput({ initial, onDone }: { initial: string; onDone: (name: string | null) => void }) {
  const [value, setValue] = useState(initial)
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => ref.current?.focus(), [])
  return (
    <input
      aria-label="Nuevo nombre del círculo"
      ref={ref}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onFocus={(e) => e.currentTarget.select()}
      onBlur={() => onDone(value.trim() || null)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') onDone(null)
      }}
      className="h-6 min-w-0 flex-1 rounded border border-accent bg-surface-2 px-1 text-sm outline-none"
    />
  )
}
