import {
  createPerson,
  DomainError,
  linkParent,
  linkPartners,
  linkSiblings,
  unlinkFamily,
} from '@domain/commands'
import { describeKinship, relationship } from '@domain/kinship/kinship'
import { useGenealogy } from '@renderer/hooks/useGenealogy'
import { useData } from '@renderer/store/data'
import { useSelection } from '@renderer/store/selection'
import { toastError } from '@renderer/store/toasts'
import { Section } from '@renderer/ui/Field'
import { Select } from '@renderer/ui/Select'
import { applyOps } from '@shared/ops'
import type { Command, Person, Snapshot } from '@shared/schema'
import { Plus, X } from 'lucide-react'
import { useState } from 'react'
import { PersonPicker, type PickResult } from './PersonPicker'

type Relation = 'parent' | 'child' | 'partner' | 'sibling'

const RELATIONS: Record<Relation, { add: string; title: (name: string) => string }> = {
  parent: { add: 'Padre/madre', title: (n) => `Padre o madre de ${n}` },
  child: { add: 'Hijo/a', title: (n) => `Hijo o hija de ${n}` },
  partner: { add: 'Pareja', title: (n) => `Pareja de ${n}` },
  sibling: { add: 'Hermano/a', title: (n) => `Hermano o hermana de ${n}` },
}

const RELATION_ORDER: readonly Relation[] = ['parent', 'child', 'partner', 'sibling']

/** Construye el comando para enlazar (creando antes a la persona si es nueva): un solo paso deshacible. */
function linkCommand(snapshot: Snapshot, person: Person, relation: Relation, pick: PickResult): Command {
  let working = snapshot
  const ops: Command['ops'] = []
  let otherId: string
  if (pick.kind === 'new') {
    const created = createPerson({ name: pick.name })
    ops.push(...created.command.ops)
    working = applyOps(snapshot, created.command.ops)
    otherId = created.personId
  } else otherId = pick.id
  const link =
    relation === 'parent'
      ? linkParent(working, otherId, person.id)
      : relation === 'child'
        ? linkParent(working, person.id, otherId)
        : relation === 'partner'
          ? linkPartners(working, person.id, otherId, 'pareja')
          : linkSiblings(working, person.id, otherId)
  return {
    label: pick.kind === 'new' ? `${link.label} (nueva persona)` : link.label,
    ops: [...ops, ...link.ops],
  }
}

/** Familia directa de la persona (hechos genealógicos) y parentesco calculado. */
export function FamilySection({ person, snapshot }: { person: Person; snapshot: Snapshot }) {
  const run = useData((s) => s.run)
  const focusPerson = useSelection((s) => s.focusPerson)
  const genealogy = useGenealogy()
  const [adding, setAdding] = useState<Relation | null>(null)
  const [compareWith, setCompareWith] = useState('')
  const nameOf = new Map(snapshot.persons.map((p) => [p.id, p.name]))

  const rows: Array<{ id: string; linkId: string; role: string }> = []
  for (const f of snapshot.familyLinks) {
    if (f.kind === 'parent' && f.b === person.id) rows.push({ id: f.a, linkId: f.id, role: 'Padre/madre' })
    else if (f.kind === 'parent' && f.a === person.id) rows.push({ id: f.b, linkId: f.id, role: 'Hijo/a' })
    else if (f.kind === 'partner' && (f.a === person.id || f.b === person.id)) {
      const role = f.status === 'casados' ? 'Matrimonio' : f.status === 'ex' ? 'Ex pareja' : 'Pareja'
      rows.push({ id: f.a === person.id ? f.b : f.a, linkId: f.id, role })
    } else if (f.kind === 'sibling' && (f.a === person.id || f.b === person.id)) {
      rows.push({ id: f.a === person.id ? f.b : f.a, linkId: f.id, role: 'Hermano/a' })
    }
  }
  const order = ['Padre/madre', 'Matrimonio', 'Pareja', 'Ex pareja', 'Hermano/a', 'Hijo/a']
  rows.sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role))

  const other = snapshot.persons.find((p) => p.id === compareWith)
  const comparison = other ? relationship(genealogy, other.id, person.id) : null

  return (
    <Section title="Familia">
      {rows.length === 0 && (
        <p className="text-muted text-sm">Sin familia registrada. Añade padres, pareja, hermanos o hijos.</p>
      )}
      <ul className="flex flex-col" aria-label="Familia directa">
        {rows.map((r) => (
          <li
            key={r.linkId}
            className="flex items-center gap-2 rounded-md px-1 py-1 text-sm hover:bg-surface-2"
          >
            <span className="w-24 shrink-0 text-muted text-xs">{r.role}</span>
            <button
              type="button"
              className="flex-1 truncate text-left hover:underline"
              onClick={() => focusPerson(r.id)}
            >
              {nameOf.get(r.id)}
            </button>
            <button
              type="button"
              aria-label={`Quitar ${r.role.toLowerCase()} ${nameOf.get(r.id)}`}
              className="text-muted hover:text-fg"
              onClick={() => void run(unlinkFamily(snapshot, r.linkId))}
            >
              <X className="size-3" />
            </button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-1">
        {RELATION_ORDER.map((rel) => (
          <button
            key={rel}
            type="button"
            onClick={() => setAdding(rel)}
            className="flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-xs hover:bg-surface-2"
          >
            <Plus className="size-3" /> {RELATIONS[rel].add}
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-1 pt-1">
        <Select
          label="¿Qué es de…?"
          value={compareWith}
          onChange={setCompareWith}
          options={[
            { value: '', label: '¿Qué es de…?' },
            ...[...snapshot.persons]
              .filter((p) => p.id !== person.id)
              .sort((a, b) => a.name.localeCompare(b.name, 'es'))
              .map((p) => ({ value: p.id, label: p.name })),
          ]}
        />
        {other && (
          <p className="px-1 text-sm" data-testid="kinship-comparison">
            {comparison
              ? `${describeKinship(comparison, { isMe: false, name: other.name })}.`
              : `No hay parentesco conocido con ${other.name}.`}
          </p>
        )}
      </div>
      {adding && (
        <PersonPicker
          title={RELATIONS[adding].title(person.name)}
          exclude={new Set([person.id])}
          onClose={() => setAdding(null)}
          onPick={(pick) => {
            try {
              void run(linkCommand(snapshot, person, adding, pick))
              setAdding(null)
            } catch (error) {
              toastError(error instanceof DomainError ? error : new Error(String(error)))
            }
          }}
        />
      )}
    </Section>
  )
}
