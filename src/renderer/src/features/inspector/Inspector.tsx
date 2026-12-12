import { deleteTie, updateTie } from '@domain/commands'
import { closenessColor } from '@domain/encoding'
import { undoableToast } from '@renderer/features/actions/actions'
import { PersonCard } from '@renderer/features/person-card/PersonCard'
import { useData } from '@renderer/store/data'
import { useSelection } from '@renderer/store/selection'
import { toast } from '@renderer/store/toasts'
import { Button } from '@renderer/ui/Button'
import { EmptyState } from '@renderer/ui/EmptyState'
import { Section, TextField } from '@renderer/ui/Field'
import { Select } from '@renderer/ui/Select'
import {
  CLOSENESS_MAX,
  CLOSENESS_MIN,
  type Snapshot,
  TIE_TYPE_LABELS,
  TIE_TYPES,
  type Tie,
} from '@shared/schema'
import { Trash2, UserRound } from 'lucide-react'
import { useEffect, useState } from 'react'

/** Panel derecho: ficha de la persona o del vínculo seleccionado, editable en el sitio. */
export function Inspector() {
  const selection = useSelection((s) => s.selection)
  const snapshot = useData((s) => s.snapshot)
  if (selection?.kind === 'person') {
    const person = snapshot.persons.find((p) => p.id === selection.id)
    if (person) return <PersonCard key={person.id} person={person} snapshot={snapshot} />
  }
  if (selection?.kind === 'tie') {
    const tie = snapshot.ties.find((t) => t.id === selection.id)
    if (tie) return <TiePanel key={tie.id} tie={tie} snapshot={snapshot} />
  }
  return (
    <EmptyState icon={UserRound} title="Nada seleccionado">
      Haz clic en una persona o un vínculo. Doble clic en el fondo para añadir a alguien; Mayús + arrastrar
      entre dos personas para conectarlas.
    </EmptyState>
  )
}

function TiePanel({ tie, snapshot }: { tie: Tie; snapshot: Snapshot }) {
  const run = useData((s) => s.run)
  const focusPerson = useSelection((s) => s.focusPerson)
  const [closeness, setCloseness] = useState(tie.closeness ?? 0)
  useEffect(() => setCloseness(tie.closeness ?? 0), [tie.closeness])
  const nameOf = new Map(snapshot.persons.map((p) => [p.id, p.name]))
  const commitCloseness = () => {
    if (closeness !== tie.closeness) void run(updateTie(tie, { closeness }))
  }

  return (
    <div className="flex h-full flex-col gap-5 overflow-y-auto p-4" data-testid="tie-panel">
      <header className="flex items-center gap-2 font-semibold">
        <button type="button" className="hover:underline" onClick={() => focusPerson(tie.a)}>
          {nameOf.get(tie.a)}
        </button>
        <span className="text-muted">—</span>
        <button type="button" className="hover:underline" onClick={() => focusPerson(tie.b)}>
          {nameOf.get(tie.b)}
        </button>
      </header>

      <Section title="Tipo">
        <Select
          label="Tipo de vínculo"
          value={tie.type}
          onChange={(v) => {
            const type = TIE_TYPES.find((t) => t === v)
            if (type) void run(updateTie(tie, { type }))
          }}
          options={TIE_TYPES.map((t) => ({ value: t, label: TIE_TYPE_LABELS[t] }))}
        />
      </Section>

      <Section title="Cercanía">
        <div className="flex items-center gap-3">
          <input
            type="range"
            aria-label="Cercanía"
            min={CLOSENESS_MIN}
            max={CLOSENESS_MAX}
            step={0.5}
            value={closeness}
            disabled={tie.closeness === null}
            onChange={(e) => setCloseness(Number(e.target.value))}
            onPointerUp={commitCloseness}
            onMouseUp={commitCloseness}
            onKeyUp={commitCloseness}
            onBlur={commitCloseness}
            className="flex-1"
            style={{ accentColor: closenessColor(closeness) }}
          />
          <span
            className="w-10 text-right font-semibold tabular-nums"
            style={{ color: closenessColor(tie.closeness) }}
          >
            {tie.closeness ?? '–'}
          </span>
        </div>
        <label className="flex items-center gap-2 text-muted text-sm">
          <input
            type="checkbox"
            checked={tie.closeness === null}
            onChange={(e) => void run(updateTie(tie, { closeness: e.target.checked ? null : closeness }))}
          />
          Sin valorar
        </label>
      </Section>

      <Section title="Etiqueta">
        <TextField
          label="Etiqueta"
          value={tie.label}
          className="h-8 border-border bg-surface-2"
          onCommit={(label) => void run(updateTie(tie, { label: label.trim() }))}
        />
      </Section>

      <Section title="Dónde os conocisteis">
        <Select
          label="Círculo donde os conocisteis"
          value={tie.contextCircleId ?? ''}
          onChange={(v) => void run(updateTie(tie, { contextCircleId: v || null }))}
          options={[
            { value: '', label: 'Sin indicar' },
            ...[...snapshot.circles]
              .sort((a, b) => a.name.localeCompare(b.name, 'es'))
              .map((c) => ({ value: c.id, label: c.name })),
          ]}
        />
      </Section>

      <Button
        size="sm"
        variant="ghost"
        className="mt-auto self-end text-red-500"
        onClick={() => {
          const command = deleteTie(snapshot, tie.id)
          void run(command).then((ok) => {
            if (!ok) return
            useSelection.getState().select(null)
            undoableToast(`${command.label}.`)
          })
        }}
      >
        <Trash2 className="size-3.5" /> Borrar vínculo
      </Button>
    </div>
  )
}
