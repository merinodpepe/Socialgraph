import {
  addToCircle,
  createPerson,
  createTie,
  deletePerson,
  removeFromCircle,
  setPrimaryCircle,
  updatePerson,
} from '@domain/commands'
import { profileCompleteness } from '@domain/completeness'
import { age, daysUntilBirthday, describeInDays, todayYmd } from '@domain/dates'
import { closenessColor, NO_CIRCLE_COLOR } from '@domain/encoding'
import { describeKinship, relationship } from '@domain/kinship/kinship'
import { undoableToast } from '@renderer/features/actions/actions'
import { useGenealogy } from '@renderer/hooks/useGenealogy'
import { cn } from '@renderer/lib/cn'
import { useData } from '@renderer/store/data'
import { useNetwork } from '@renderer/store/network'
import { useSelection } from '@renderer/store/selection'
import { toast, toastError } from '@renderer/store/toasts'
import { Button } from '@renderer/ui/Button'
import { Row, Section, TextField } from '@renderer/ui/Field'
import { Markdown } from '@renderer/ui/Markdown'
import { Select } from '@renderer/ui/Select'
import { applyOps } from '@shared/ops'
import { type Command, GENDERS, type Person, type Snapshot, TIE_TYPE_LABELS } from '@shared/schema'
import { ArrowDownUp, EyeOff, Pencil, Plus, Star, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Avatar } from './Avatar'
import { FamilySection } from './FamilySection'
import { PersonPicker, type PickResult } from './PersonPicker'

const GENDER_LABELS = { m: 'Hombre', f: 'Mujer', x: 'Sin indicar' } as const

/** Ficha completa de una persona, editable en el sitio. Cada cambio es un paso deshacible. */
export function PersonCard({ person, snapshot }: { person: Person; snapshot: Snapshot }) {
  const run = useData((s) => s.run)
  const save = (patch: Parameters<typeof updatePerson>[1]) => void run(updatePerson(person, patch))
  const memberships = snapshot.memberships.filter((m) => m.personId === person.id)
  const circleById = new Map(snapshot.circles.map((c) => [c.id, c]))
  const primary = memberships.find((m) => m.isPrimary)
  const color = (primary && circleById.get(primary.circleId)?.color) ?? NO_CIRCLE_COLOR
  const completeness = profileCompleteness(person, snapshot)

  const setPhoto = async (get: () => Promise<string | null>) => {
    try {
      const fileName = await get()
      if (fileName) save({ photoPath: fileName })
    } catch (error) {
      toastError(error)
    }
  }

  return (
    <div className="flex h-full flex-col gap-5 overflow-y-auto p-4" data-testid="person-panel">
      <header className="flex items-center gap-3">
        <Avatar
          person={person}
          color={color}
          size="lg"
          onPick={() => void setPhoto(() => window.api.pickPhoto(person.id))}
          onDropImage={(bytes) => void setPhoto(() => window.api.photoFromBytes(person.id, bytes))}
        />
        <div className="flex min-w-0 flex-1 flex-col">
          <TextField
            label="Nombre"
            value={person.name}
            className="w-full py-1 font-semibold text-lg"
            onCommit={(name) => name.trim() && save({ name: name.trim() })}
          />
          <TextField
            label="Apodo"
            placeholder="Apodo"
            value={person.nickname ?? ''}
            className="w-full py-0.5 text-muted text-sm"
            onCommit={(v) => save({ nickname: v.trim() || null })}
          />
          <KinshipToMe person={person} snapshot={snapshot} />
        </div>
      </header>

      {completeness.missing.length > 0 && (
        <div className="flex flex-col gap-1" title={`Falta: ${completeness.missing.join(', ')}`}>
          <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
            <div
              className="h-full rounded-full bg-accent"
              style={{ width: `${Math.round(completeness.ratio * 100)}%` }}
            />
          </div>
          <span className="text-muted text-xs">
            Ficha al {Math.round(completeness.ratio * 100)}% · falta {completeness.missing.join(', ')}
          </span>
        </div>
      )}

      <Section title="Datos">
        <Row label="Género">
          <Select
            label="Género"
            value={person.gender}
            onChange={(v) => {
              const gender = GENDERS.find((g) => g === v)
              if (gender) save({ gender })
            }}
            options={GENDERS.map((g) => ({ value: g, label: GENDER_LABELS[g] }))}
          />
        </Row>
        <Row label="Cumpleaños">
          <BirthdayField birthday={person.birthday} onChange={(birthday) => save({ birthday })} />
        </Row>
        {person.photoPath && (
          <Row label="Foto">
            <button
              type="button"
              className="justify-self-start px-2 text-muted text-xs hover:text-fg"
              onClick={() => save({ photoPath: null })}
            >
              Quitar foto
            </button>
          </Row>
        )}
      </Section>

      <Section title="Contacto">
        <Row label="Teléfono">
          <TextField
            label="Teléfono"
            type="tel"
            placeholder="—"
            value={person.phone ?? ''}
            className="h-7"
            onCommit={(v) => save({ phone: v.trim() || null })}
          />
        </Row>
        <Row label="Email">
          <TextField
            label="Email"
            type="email"
            placeholder="—"
            value={person.email ?? ''}
            className="h-7"
            onCommit={(v) => save({ email: v.trim() || null })}
          />
        </Row>
        <SocialsEditor socials={person.socials} onChange={(socials) => save({ socials })} />
      </Section>

      <Section title="Etiquetas">
        <TagsEditor tags={person.tags} onChange={(tags) => save({ tags })} />
      </Section>

      <Section title="Círculos">
        <ul className="flex flex-wrap gap-1.5">
          {memberships.map((m) => {
            const c = circleById.get(m.circleId)
            if (!c) return null
            return (
              <li
                key={m.id}
                className="flex items-center gap-1 rounded-full border border-border py-0.5 pr-1 pl-2 text-xs"
              >
                <span className="size-2 rounded-full" style={{ background: c.color }} aria-hidden />
                {c.name}
                <button
                  type="button"
                  title={m.isPrimary ? 'Círculo principal (da el color)' : 'Hacer principal'}
                  aria-label={m.isPrimary ? `${c.name} es el principal` : `Hacer ${c.name} principal`}
                  className={m.isPrimary ? 'text-amber-500' : 'text-muted hover:text-fg'}
                  onClick={() => !m.isPrimary && void run(setPrimaryCircle(snapshot, person.id, c.id))}
                >
                  <Star className="size-3" fill={m.isPrimary ? 'currentColor' : 'none'} />
                </button>
                <button
                  type="button"
                  aria-label={`Quitar de ${c.name}`}
                  className="text-muted hover:text-fg"
                  onClick={() => void run(removeFromCircle(snapshot, person.id, c.id))}
                >
                  <X className="size-3" />
                </button>
              </li>
            )
          })}
        </ul>
        <AddToCircle person={person} snapshot={snapshot} />
      </Section>

      <FamilySection person={person} snapshot={snapshot} />

      <Section title="Notas">
        <NotesEditor notes={person.notes} onChange={(notes) => save({ notes })} />
      </Section>

      <TiesList person={person} snapshot={snapshot} />

      {!person.isMe && <PersonActions person={person} snapshot={snapshot} />}
    </div>
  )
}

/** "Tu tía segunda", "Eres tú"… respecto a la persona marcada como "yo". */
function KinshipToMe({ person, snapshot }: { person: Person; snapshot: Snapshot }) {
  const genealogy = useGenealogy()
  const me = snapshot.persons.find((p) => p.isMe)
  if (!me) return null
  const k = relationship(genealogy, me.id, person.id)
  if (!k) return null
  return (
    <span className="px-2 font-medium text-accent text-xs" data-testid="kinship-to-me">
      {describeKinship(k, { isMe: true, name: me.name })}
    </span>
  )
}

function BirthdayField({
  birthday,
  onChange,
}: {
  birthday: string | null
  onChange: (v: string | null) => void
}) {
  const today = todayYmd()
  const years = birthday ? age(birthday, today) : null
  const inDays = birthday ? daysUntilBirthday(birthday, today) : null
  return (
    <div className="flex flex-col">
      <TextField
        label="Cumpleaños"
        type="date"
        value={birthday ?? ''}
        className="h-7"
        onCommit={(v) => onChange(v || null)}
      />
      {years !== null && inDays !== null && (
        <span className="px-2 text-muted text-xs">
          {years} años · cumple {describeInDays(inDays)}
        </span>
      )}
    </div>
  )
}

function SocialsEditor({
  socials,
  onChange,
}: {
  socials: Record<string, string>
  onChange: (s: Record<string, string>) => void
}) {
  const [network, setNetwork] = useState('')
  const [handle, setHandle] = useState('')
  const add = () => {
    if (!network.trim() || !handle.trim()) return
    onChange({ ...socials, [network.trim()]: handle.trim() })
    setNetwork('')
    setHandle('')
  }
  return (
    <div className="flex flex-col gap-1">
      {Object.entries(socials).map(([k, v]) => (
        <Row key={k} label={k}>
          <span className="flex items-center justify-between gap-2 px-2 text-sm">
            <span className="truncate">{v}</span>
            <button
              type="button"
              aria-label={`Quitar ${k}`}
              className="text-muted hover:text-fg"
              onClick={() =>
                onChange(Object.fromEntries(Object.entries(socials).filter(([key]) => key !== k)))
              }
            >
              <X className="size-3" />
            </button>
          </span>
        </Row>
      ))}
      <form
        className="grid grid-cols-[88px_1fr_auto] items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          add()
        }}
      >
        <input
          aria-label="Red social"
          placeholder="Instagram…"
          value={network}
          onChange={(e) => setNetwork(e.target.value)}
          className="h-7 min-w-0 rounded-md border border-border bg-surface-2 px-2 text-xs"
        />
        <input
          aria-label="Usuario"
          placeholder="@usuario"
          value={handle}
          onChange={(e) => setHandle(e.target.value)}
          className="h-7 min-w-0 rounded-md border border-border bg-surface-2 px-2 text-xs"
        />
        <Button
          size="sm"
          type="submit"
          variant="ghost"
          aria-label="Añadir red social"
          disabled={!network.trim() || !handle.trim()}
        >
          <Plus className="size-3.5" />
        </Button>
      </form>
    </div>
  )
}

function TagsEditor({ tags, onChange }: { tags: string[]; onChange: (t: string[]) => void }) {
  const [draft, setDraft] = useState('')
  const add = () => {
    const tag = draft.trim()
    if (tag && !tags.some((t) => t.toLowerCase() === tag.toLowerCase())) onChange([...tags, tag])
    setDraft('')
  }
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {tags.map((t) => (
        <span key={t} className="flex items-center gap-1 rounded-full bg-surface-2 py-0.5 pr-1 pl-2 text-xs">
          {t}
          <button
            type="button"
            aria-label={`Quitar etiqueta ${t}`}
            className="text-muted hover:text-fg"
            onClick={() => onChange(tags.filter((x) => x !== t))}
          >
            <X className="size-3" />
          </button>
        </span>
      ))}
      <input
        aria-label="Nueva etiqueta"
        placeholder="+ etiqueta"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault()
            add()
          }
        }}
        onBlur={add}
        className="h-6 w-24 rounded-md bg-transparent px-1 text-xs placeholder:text-muted focus:bg-surface-2 focus:outline-none"
      />
    </div>
  )
}

function NotesEditor({ notes, onChange }: { notes: string; onChange: (n: string) => void }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(notes)
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (editing) ref.current?.focus()
  }, [editing])
  if (editing) {
    return (
      <textarea
        aria-label="Notas"
        ref={ref}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          setEditing(false)
          if (draft !== notes) onChange(draft)
        }}
        rows={6}
        placeholder="**negrita**, *cursiva*, - listas, [enlace](https://…)"
        className="w-full rounded-md border border-border bg-surface-2 p-2 text-sm focus:outline-none"
      />
    )
  }
  return (
    <button
      type="button"
      onClick={() => {
        setDraft(notes)
        setEditing(true)
      }}
      className="markdown min-h-10 w-full rounded-md border border-transparent px-2 py-1 text-left text-sm hover:border-border"
      aria-label="Editar notas"
    >
      {notes.trim() ? <Markdown source={notes} /> : <span className="text-muted">Añadir notas…</span>}
    </button>
  )
}

function AddToCircle({ person, snapshot }: { person: Person; snapshot: Snapshot }) {
  const run = useData((s) => s.run)
  const available = snapshot.circles
    .filter((c) => !snapshot.memberships.some((m) => m.personId === person.id && m.circleId === c.id))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'))
  if (available.length === 0) return null
  return (
    <Select
      label="Añadir a un círculo"
      value=""
      onChange={(id) => id && void run(addToCircle(snapshot, person.id, id))}
      options={[
        { value: '', label: '+ Añadir a un círculo…' },
        ...available.map((c) => ({ value: c.id, label: c.name })),
      ]}
    />
  )
}

/** Crea el vínculo (y la persona, si es nueva) en un solo paso deshacible y lo abre para editarlo. */
function createTieWith(
  snapshot: Snapshot,
  person: Person,
  pick: PickResult,
): { command: Command; tieId: string } {
  const ops: Command['ops'] = []
  let working = snapshot
  let otherId: string
  if (pick.kind === 'new') {
    const created = createPerson({ name: pick.name })
    ops.push(...created.command.ops)
    working = applyOps(snapshot, created.command.ops)
    otherId = created.personId
  } else otherId = pick.id
  const { command, tieId } = createTie(working, { a: person.id, b: otherId, type: 'amistad', closeness: 3 })
  return { command: { label: command.label, ops: [...ops, ...command.ops] }, tieId }
}

function TiesList({ person, snapshot }: { person: Person; snapshot: Snapshot }) {
  const run = useData((s) => s.run)
  const [byName, setByName] = useState(false)
  const [adding, setAdding] = useState(false)
  const focusPerson = useSelection((s) => s.focusPerson)
  const nameOf = new Map(snapshot.persons.map((p) => [p.id, p.name]))
  const other = (t: { a: string; b: string }) => (t.a === person.id ? t.b : t.a)
  const openTie = (id: string) => useSelection.getState().select({ kind: 'tie', id })
  const ties = snapshot.ties
    .filter((t) => t.a === person.id || t.b === person.id)
    .sort((x, y) =>
      byName
        ? (nameOf.get(other(x)) ?? '').localeCompare(nameOf.get(other(y)) ?? '', 'es')
        : (y.closeness ?? -99) - (x.closeness ?? -99),
    )
  return (
    <Section
      title={`Vínculos (${ties.length})`}
      action={
        <button
          type="button"
          onClick={() => setByName((v) => !v)}
          className="flex items-center gap-1 text-muted text-xs hover:text-fg"
          title="Cambiar orden"
        >
          <ArrowDownUp className="size-3" /> {byName ? 'por nombre' : 'por cercanía'}
        </button>
      }
    >
      <Button size="sm" variant="secondary" className="self-start" onClick={() => setAdding(true)}>
        <Plus className="size-3.5" /> Nuevo vínculo
      </Button>
      <ul className="flex flex-col" aria-label="Lista de vínculos">
        {ties.map((t) => (
          <li
            key={t.id}
            className="group flex items-center gap-2 rounded-md px-1 py-1 text-sm hover:bg-surface-2"
          >
            <span
              className="h-4 w-1.5 shrink-0 rounded-full"
              style={{ background: closenessColor(t.closeness) }}
              aria-hidden
            />
            <button
              type="button"
              className="flex-1 truncate text-left hover:underline"
              title="Ir a su ficha"
              onClick={() => focusPerson(other(t))}
            >
              {nameOf.get(other(t))}
            </button>
            <button
              type="button"
              className="text-muted text-xs hover:text-fg"
              onClick={() => openTie(t.id)}
              title="Editar el vínculo"
            >
              {t.label || TIE_TYPE_LABELS[t.type]} · {t.closeness ?? '–'}
            </button>
            <button
              type="button"
              aria-label={`Editar vínculo con ${nameOf.get(other(t))}`}
              title="Editar el vínculo"
              className="rounded p-0.5 text-muted hover:bg-border hover:text-fg"
              onClick={() => openTie(t.id)}
            >
              <Pencil className="size-3.5" />
            </button>
          </li>
        ))}
      </ul>
      {adding && (
        <PersonPicker
          title={`Nuevo vínculo de ${person.name}`}
          exclude={new Set([person.id])}
          onClose={() => setAdding(false)}
          onPick={(pick) => {
            try {
              const { command, tieId } = createTieWith(snapshot, person, pick)
              setAdding(false)
              void run(command).then((ok) => {
                if (!ok) return
                openTie(tieId)
                undoableToast('Vínculo creado: ajusta el tipo y la cercanía.')
              })
            } catch (error) {
              toastError(error)
            }
          }}
        />
      )}
    </Section>
  )
}

function PersonActions({ person, snapshot }: { person: Person; snapshot: Snapshot }) {
  const run = useData((s) => s.run)
  const togglePerson = useNetwork((s) => s.togglePerson)
  const hidden = useNetwork((s) => s.hiddenPersonIds.has(person.id))
  return (
    <div className="mt-auto flex gap-2 pt-2">
      <Button size="sm" variant="ghost" onClick={() => togglePerson(person.id)}>
        <EyeOff className="size-3.5" /> {hidden ? 'Mostrar en la red' : 'Ocultar de la red'}
      </Button>
      <Button
        size="sm"
        variant="ghost"
        className="ml-auto text-red-500"
        onClick={() => {
          const command = deletePerson(snapshot, person.id)
          void run(command).then((ok) => {
            if (!ok) return
            useSelection.getState().select(null)
            undoableToast(`${command.label}.`)
          })
        }}
      >
        <Trash2 className="size-3.5" /> Borrar
      </Button>
    </div>
  )
}
