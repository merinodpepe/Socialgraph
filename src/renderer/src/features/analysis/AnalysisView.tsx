import {
  circleStats,
  closestPath,
  communities,
  dataQuality,
  essentialPeople,
  keyPeople,
  negativeTies,
} from '@domain/analysis'
import { createCircleWith } from '@domain/commands'
import { closenessColor, NO_CIRCLE_COLOR } from '@domain/encoding'
import { paletteColor } from '@domain/palette'
import { cn } from '@renderer/lib/cn'
import { useData } from '@renderer/store/data'
import { showInNetwork } from '@renderer/store/highlight'
import { useSelection } from '@renderer/store/selection'
import { toast } from '@renderer/store/toasts'
import { useViewStore } from '@renderer/store/view'
import { Button } from '@renderer/ui/Button'
import { Select } from '@renderer/ui/Select'
import type { Snapshot } from '@shared/schema'
import { ArrowRight, Eye, Plus } from 'lucide-react'
import { type ReactNode, useMemo, useState } from 'react'

/** Nombre y color de cada persona, para las listas. */
function usePeople(snapshot: Snapshot) {
  return useMemo(() => {
    const circleColor = new Map(snapshot.circles.map((c) => [c.id, c.color]))
    const primary = new Map(
      snapshot.memberships.filter((m) => m.isPrimary).map((m) => [m.personId, m.circleId]),
    )
    const byId = new Map(
      snapshot.persons.map((p) => [
        p.id,
        { name: p.name, color: circleColor.get(primary.get(p.id) ?? '') ?? NO_CIRCLE_COLOR },
      ]),
    )
    return {
      name: (id: string) => byId.get(id)?.name ?? '¿?',
      color: (id: string) => byId.get(id)?.color ?? NO_CIRCLE_COLOR,
    }
  }, [snapshot])
}

const goTo = (personId: string) => {
  useViewStore.getState().setActiveView('red')
  useSelection.getState().focusPerson(personId)
}

function Card({
  title,
  hint,
  action,
  children,
  className,
}: {
  title: string
  hint: string
  action?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section
      className={cn('flex flex-col gap-3 rounded-xl border border-border bg-surface p-4', className)}
      aria-label={title}
    >
      <header className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">{title}</h2>
          <p className="text-muted text-xs">{hint}</p>
        </div>
        {action}
      </header>
      {children}
    </section>
  )
}

function PersonLink({ id, people }: { id: string; people: ReturnType<typeof usePeople> }) {
  return (
    <button
      type="button"
      onClick={() => goTo(id)}
      className="inline-flex min-w-0 items-center gap-1.5 hover:underline"
    >
      <span className="size-2.5 shrink-0 rounded-full" style={{ background: people.color(id) }} aria-hidden />
      <span className="truncate">{people.name(id)}</span>
    </button>
  )
}

function HighlightButton({
  label,
  personIds,
  path,
}: {
  label: string
  personIds: string[]
  path?: string[]
}) {
  return (
    <Button
      size="sm"
      variant="ghost"
      disabled={personIds.length === 0}
      onClick={() => showInNetwork({ label, personIds, path })}
    >
      <Eye className="size-3.5" /> Ver en la red
    </Button>
  )
}

/** Barra horizontal con el valor al lado. */
function Bar({
  ratio,
  color = 'var(--color-accent)',
  label,
}: {
  ratio: number
  color?: string
  label: string
}) {
  return (
    <span className="flex items-center gap-2">
      <span className="h-2 w-24 overflow-hidden rounded-full bg-surface-2">
        <span
          className="block h-full rounded-full"
          style={{ width: `${Math.max(2, Math.min(100, ratio * 100))}%`, background: color }}
        />
      </span>
      <span className="w-10 text-right text-muted text-xs tabular-nums">{label}</span>
    </span>
  )
}

const KEY_TABS = [
  { id: 'mostConnected', label: 'Más conectadas', hint: 'Con más personas distintas' },
  { id: 'bridges', label: 'Puentes', hint: 'Unen grupos que si no estarían separados' },
  { id: 'closest', label: 'Más cercanas', hint: 'Mayor cercanía media en sus vínculos' },
] as const

function KeyPeopleCard({ snapshot, people }: { snapshot: Snapshot; people: ReturnType<typeof usePeople> }) {
  const [tab, setTab] = useState<(typeof KEY_TABS)[number]['id']>('mostConnected')
  const result = useMemo(() => keyPeople(snapshot), [snapshot])
  const list = result[tab]
  const max = Math.max(...list.map((s) => Math.abs(s.value)), 1)
  const current = KEY_TABS.find((t) => t.id === tab) ?? KEY_TABS[0]
  const format = (v: number) =>
    tab === 'bridges' ? `${Math.round(v * 100)}%` : tab === 'closest' ? v.toFixed(1) : String(v)
  return (
    <Card
      title="Personas clave"
      hint={current.hint}
      action={
        <HighlightButton
          label={`Personas clave: ${current.label.toLowerCase()}`}
          personIds={list.map((s) => s.personId)}
        />
      }
    >
      <div className="flex gap-1" role="tablist" aria-label="Tipo de persona clave">
        {KEY_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={t.id === tab}
            onClick={() => setTab(t.id)}
            className={cn(
              'rounded-md px-2.5 py-1 text-xs',
              t.id === tab ? 'bg-accent text-accent-fg' : 'text-muted hover:bg-surface-2',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      <ol className="flex flex-col gap-1 text-sm">
        {list.map((s, i) => (
          <li key={s.personId} className="flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-2">
              <span className="w-5 text-right text-muted text-xs">{i + 1}</span>
              <PersonLink id={s.personId} people={people} />
            </span>
            <Bar
              ratio={Math.abs(s.value) / max}
              label={format(s.value)}
              color={tab === 'closest' ? closenessColor(s.value) : undefined}
            />
          </li>
        ))}
        {list.length === 0 && <li className="text-muted">Todavía no hay suficientes vínculos.</li>}
      </ol>
    </Card>
  )
}

function CommunitiesCard({ snapshot, people }: { snapshot: Snapshot; people: ReturnType<typeof usePeople> }) {
  const run = useData((s) => s.run)
  const list = useMemo(() => communities(snapshot), [snapshot])
  const circleById = new Map(snapshot.circles.map((c) => [c.id, c]))
  const unlabeled = list.filter((c) => c.unlabeled).length
  return (
    <Card
      title="Comunidades detectadas"
      hint={`Grupos que se forman solos por quién conoce a quién (sin contarte a ti). ${unlabeled ? `${unlabeled} no coinciden con ningún círculo tuyo.` : 'Todas coinciden con algún círculo.'}`}
      className="lg:col-span-2"
    >
      <ul className="grid gap-2 md:grid-cols-2">
        {list.map((c, i) => {
          const circle = c.bestCircle ? circleById.get(c.bestCircle.circleId) : undefined
          return (
            <li
              key={c.id}
              className={cn(
                'flex flex-col gap-2 rounded-lg border p-3',
                c.unlabeled ? 'border-amber-500/50 bg-amber-500/5' : 'border-border',
              )}
            >
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="font-medium">
                  Grupo {i + 1} · {c.members.length} personas
                </span>
                {c.unlabeled ? (
                  <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-amber-600 text-xs dark:text-amber-400">
                    Sin etiquetar
                  </span>
                ) : (
                  <span className="flex items-center gap-1 text-muted text-xs">
                    <span className="size-2 rounded-full" style={{ background: circle?.color }} aria-hidden />
                    ≈ {circle?.name} ({Math.round((c.bestCircle?.overlap ?? 0) * 100)}%)
                  </span>
                )}
              </div>
              <p className="text-muted text-xs">
                {c.members.slice(0, 8).map(people.name).join(', ')}
                {c.members.length > 8 && ` y ${c.members.length - 8} más`}
              </p>
              <div className="flex gap-1">
                <HighlightButton label={`Grupo ${i + 1}`} personIds={c.members} />
                {c.unlabeled && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      let name = `Grupo ${i + 1}`
                      for (
                        let k = 2;
                        snapshot.circles.some((x) => x.name.toLowerCase() === name.toLowerCase());
                        k++
                      )
                        name = `Grupo ${i + 1} (${k})`
                      const { command } = createCircleWith(
                        snapshot,
                        { name, color: paletteColor(snapshot.circles.length) },
                        c.members,
                      )
                      void run(command).then(
                        (ok) => ok && toast(`Círculo «${name}» creado: renómbralo en el panel izquierdo.`),
                      )
                    }}
                  >
                    <Plus className="size-3.5" /> Crear círculo
                  </Button>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      {list.length === 0 && <p className="text-muted text-sm">No hay grupos claros todavía.</p>}
    </Card>
  )
}

function PathCard({ snapshot, people }: { snapshot: Snapshot; people: ReturnType<typeof usePeople> }) {
  const me = snapshot.persons.find((p) => p.isMe)
  const [from, setFrom] = useState(me?.id ?? '')
  const [to, setTo] = useState('')
  const path = useMemo(() => (from && to ? closestPath(snapshot, from, to) : null), [snapshot, from, to])
  const options = [...snapshot.persons]
    .sort((a, b) => a.name.localeCompare(b.name, 'es'))
    .map((p) => ({ value: p.id, label: p.isMe ? `${p.name} (tú)` : p.name }))
  return (
    <Card
      title="¿Cómo llego a…?"
      hint="El camino que pasa por las relaciones más cercanas (nunca por relaciones negativas)."
      action={
        path && path.length > 1 ? (
          <HighlightButton
            label={`Camino hasta ${people.name(to)}`}
            personIds={path.map((s) => s.personId)}
            path={path.map((s) => s.personId)}
          />
        ) : undefined
      }
    >
      <div className="grid grid-cols-2 gap-2">
        <Select
          label="Desde"
          value={from}
          onChange={setFrom}
          options={[{ value: '', label: 'Desde…' }, ...options]}
        />
        <Select
          label="Hasta"
          value={to}
          onChange={setTo}
          options={[{ value: '', label: 'Hasta…' }, ...options]}
        />
      </div>
      {from && to && !path && (
        <p className="text-muted text-sm">No hay ningún camino sin relaciones negativas.</p>
      )}
      {path && path.length > 1 && (
        <ol className="flex flex-wrap items-center gap-1.5 text-sm" aria-label="Camino">
          {path.map((step, i) => (
            <li key={step.personId} className="flex items-center gap-1.5">
              {i > 0 && (
                <span
                  className="flex items-center gap-0.5 text-xs"
                  style={{ color: closenessColor(step.closeness) }}
                >
                  <ArrowRight className="size-3" />
                  {step.closeness ?? '–'}
                </span>
              )}
              <span className="rounded-full border border-border px-2 py-0.5">
                <PersonLink id={step.personId} people={people} />
              </span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  )
}

function EssentialCard({ snapshot, people }: { snapshot: Snapshot; people: ReturnType<typeof usePeople> }) {
  const list = useMemo(() => essentialPeople(snapshot), [snapshot])
  return (
    <Card
      title="Personas imprescindibles"
      hint="Si faltaran, alguien de tu red quedaría sin ningún camino hasta ti."
      action={<HighlightButton label="Personas imprescindibles" personIds={list.map((c) => c.personId)} />}
    >
      <ul className="flex flex-col gap-1 text-sm">
        {list.slice(0, 10).map((c) => (
          <li key={c.personId} className="flex items-center justify-between gap-2">
            <PersonLink id={c.personId} people={people} />
            <span className="text-muted text-xs">
              sin ella/él, {c.isolates} persona{c.isolates === 1 ? '' : 's'} desconectada
              {c.isolates === 1 ? '' : 's'}
            </span>
          </li>
        ))}
        {list.length === 0 && <li className="text-muted">Nadie: tu red no depende de una sola persona.</li>}
      </ul>
    </Card>
  )
}

function CirclesCard({ snapshot }: { snapshot: Snapshot }) {
  const stats = useMemo(() => circleStats(snapshot), [snapshot])
  const circleById = new Map(snapshot.circles.map((c) => [c.id, c]))
  return (
    <Card title="Tus círculos" hint="Densidad: cuántos de sus miembros se conocen entre sí.">
      <table className="w-full text-sm">
        <thead className="text-left text-muted text-xs">
          <tr>
            <th className="py-1 font-normal">Círculo</th>
            <th className="py-1 font-normal">Personas</th>
            <th className="py-1 font-normal">Densidad</th>
            <th className="py-1 font-normal">Cercanía</th>
          </tr>
        </thead>
        <tbody>
          {stats.map((s) => {
            const c = circleById.get(s.circleId)
            return (
              <tr key={s.circleId} className="border-border border-t">
                <td className="py-1.5">
                  <span className="flex items-center gap-1.5">
                    <span className="size-2.5 rounded-full" style={{ background: c?.color }} aria-hidden />
                    {c?.name}
                  </span>
                </td>
                <td className="py-1.5 tabular-nums">{s.size}</td>
                <td className="py-1.5">
                  <Bar ratio={s.density} label={`${Math.round(s.density * 100)}%`} />
                </td>
                <td
                  className="py-1.5 font-medium tabular-nums"
                  style={{ color: closenessColor(s.averageCloseness) }}
                >
                  {s.averageCloseness === null ? '–' : s.averageCloseness.toFixed(1)}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </Card>
  )
}

function NegativeCard({ snapshot, people }: { snapshot: Snapshot; people: ReturnType<typeof usePeople> }) {
  const list = useMemo(() => negativeTies(snapshot), [snapshot])
  return (
    <Card
      title="Relaciones negativas"
      hint="Vínculos con cercanía por debajo de 0."
      action={
        <HighlightButton
          label="Relaciones negativas"
          personIds={[...new Set(list.flatMap((t) => [t.a, t.b]))]}
        />
      }
    >
      <ul className="flex flex-col gap-1 text-sm">
        {list.map((t) => (
          <li key={t.id} className="flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-1.5">
              <PersonLink id={t.a} people={people} />
              <span className="text-muted">—</span>
              <PersonLink id={t.b} people={people} />
            </span>
            <button
              type="button"
              className="font-semibold text-xs tabular-nums hover:underline"
              style={{ color: closenessColor(t.closeness) }}
              onClick={() => {
                useViewStore.getState().setActiveView('red')
                useSelection.getState().select({ kind: 'tie', id: t.id })
              }}
            >
              {t.closeness} {t.label && <span className="font-normal text-muted">· {t.label}</span>}
            </button>
          </li>
        ))}
        {list.length === 0 && <li className="text-muted">Ninguna.</li>}
      </ul>
    </Card>
  )
}

function QualityCard({ snapshot, people }: { snapshot: Snapshot; people: ReturnType<typeof usePeople> }) {
  const issues = useMemo(() => dataQuality(snapshot), [snapshot])
  const [open, setOpen] = useState<string | null>(null)
  return (
    <Card
      title="Calidad de los datos"
      hint="Lo que falta o no cuadra. Cada punto se arregla desde la ficha de cada persona."
    >
      <ul className="flex flex-col gap-1 text-sm">
        {issues.map((issue) => (
          <li key={issue.id} className="flex flex-col">
            <button
              type="button"
              onClick={() => setOpen((o) => (o === issue.id ? null : issue.id))}
              aria-expanded={open === issue.id}
              className="flex items-center justify-between gap-2 rounded-md px-1 py-1 text-left hover:bg-surface-2"
            >
              <span>{issue.label}</span>
              <span className="rounded-full bg-surface-2 px-2 text-xs tabular-nums">
                {issue.personIds.length}
              </span>
            </button>
            {open === issue.id && (
              <div className="flex flex-wrap gap-x-3 gap-y-1 px-2 pb-2 text-xs">
                {issue.personIds.map((id) => (
                  <PersonLink key={id} id={id} people={people} />
                ))}
              </div>
            )}
          </li>
        ))}
        {issues.length === 0 && <li className="text-muted">Todo en orden.</li>}
      </ul>
    </Card>
  )
}

/** Pestaña Análisis: cada tarjeta responde a una pregunta sobre tu red. */
export function AnalysisView() {
  const snapshot = useData((s) => s.snapshot)
  const people = usePeople(snapshot)
  return (
    <div className="absolute inset-0 overflow-y-auto p-4" data-testid="analysis">
      <div className="mx-auto grid max-w-6xl gap-4 lg:grid-cols-2">
        <KeyPeopleCard snapshot={snapshot} people={people} />
        <PathCard snapshot={snapshot} people={people} />
        <CommunitiesCard snapshot={snapshot} people={people} />
        <EssentialCard snapshot={snapshot} people={people} />
        <NegativeCard snapshot={snapshot} people={people} />
        <CirclesCard snapshot={snapshot} />
        <QualityCard snapshot={snapshot} people={people} />
      </div>
    </div>
  )
}
