/**
 * Constructores de comandos: funciones puras que traducen una intención ("borra a Ana")
 * a la lista de operaciones sobre filas. No tocan la base de datos; el Repo las aplica
 * y calcula la inversa para deshacer. Los borrados incluyen explícitamente todo lo que
 * depende de la fila, así deshacer lo restaura todo.
 */
import type {
  Circle,
  Command,
  FamilyLink,
  Gender,
  Membership,
  Op,
  Person,
  Snapshot,
  Tie,
  TieType,
} from '@shared/schema'

export class DomainError extends Error {}

export interface Ctx {
  now: () => string
  newId: () => string
}

export const defaultCtx: Ctx = {
  now: () => new Date().toISOString(),
  newId: () => crypto.randomUUID(),
}

export const membershipId = (personId: string, circleId: string) => `${personId}:${circleId}`
export const layoutId = (view: string, personId: string) => `${view}:${personId}`

// ── Personas ────────────────────────────────────────────────────────────────

export interface NewPerson {
  name: string
  gender?: Gender
  circleIds?: string[]
  primaryCircleId?: string
  position?: { view: string; x: number; y: number }
}

export function createPerson(
  input: NewPerson,
  ctx: Ctx = defaultCtx,
): { command: Command; personId: string } {
  const name = input.name.trim()
  if (!name) throw new DomainError('La persona necesita un nombre')
  const now = ctx.now()
  const personId = ctx.newId()
  const circleIds = input.circleIds ?? []
  const primary = input.primaryCircleId ?? circleIds[0]
  const person: Person = {
    id: personId,
    name,
    nickname: null,
    gender: input.gender ?? 'x',
    isMe: false,
    photoPath: null,
    birthday: null,
    notes: '',
    phone: null,
    email: null,
    socials: {},
    tags: [],
    createdAt: now,
    updatedAt: now,
  }
  const ops: Op[] = [{ op: 'upsert', table: 'persons', row: person }]
  for (const circleId of circleIds) {
    ops.push({
      op: 'upsert',
      table: 'memberships',
      row: { id: membershipId(personId, circleId), personId, circleId, isPrimary: circleId === primary },
    })
  }
  if (input.position) {
    const { view, x, y } = input.position
    ops.push({
      op: 'upsert',
      table: 'layout',
      row: { id: layoutId(view, personId), view, personId, x, y, pinned: false },
    })
  }
  return { command: { label: `Añadir a ${name}`, ops }, personId }
}

export type PersonPatch = Partial<Omit<Person, 'id' | 'createdAt' | 'updatedAt' | 'isMe'>>

export function updatePerson(prev: Person, patch: PersonPatch, ctx: Ctx = defaultCtx): Command {
  const row: Person = { ...prev, ...patch, id: prev.id, updatedAt: ctx.now() }
  if (!row.name.trim()) throw new DomainError('La persona necesita un nombre')
  return { label: `Editar a ${row.name}`, ops: [{ op: 'upsert', table: 'persons', row }] }
}

export function deletePerson(s: Snapshot, personId: string): Command {
  const person = find(s.persons, personId, 'Persona')
  const touches = (r: { a: string; b: string }) => r.a === personId || r.b === personId
  const ops: Op[] = [
    ...s.layout.filter((l) => l.personId === personId).map((l) => del('layout', l.id)),
    ...s.ties.filter(touches).map((t) => del('ties', t.id)),
    ...s.familyLinks.filter(touches).map((f) => del('familyLinks', f.id)),
    ...s.memberships.filter((m) => m.personId === personId).map((m) => del('memberships', m.id)),
    del('persons', personId),
  ]
  return { label: `Borrar a ${person.name}`, ops }
}

// ── Círculos ────────────────────────────────────────────────────────────────

export interface NewCircle {
  name: string
  color: string
  parentId?: string | null
}

export function createCircle(
  s: Snapshot,
  input: NewCircle,
  ctx: Ctx = defaultCtx,
): { command: Command; circleId: string } {
  const name = input.name.trim()
  if (!name) throw new DomainError('El círculo necesita un nombre')
  assertUniqueCircleName(s, name, null)
  const circleId = ctx.newId()
  const sort = Math.max(-1, ...s.circles.map((c) => c.sort)) + 1
  const row: Circle = { id: circleId, name, color: input.color, parentId: input.parentId ?? null, sort }
  return {
    command: { label: `Crear círculo ${name}`, ops: [{ op: 'upsert', table: 'circles', row }] },
    circleId,
  }
}

/** Crea un círculo ya con miembros (p. ej. desde una comunidad detectada): un solo paso deshacible. */
export function createCircleWith(
  s: Snapshot,
  input: NewCircle,
  personIds: readonly string[],
  ctx: Ctx = defaultCtx,
): { command: Command; circleId: string } {
  const { command, circleId } = createCircle(s, input, ctx)
  const ops: Op[] = [...command.ops]
  for (const personId of personIds) {
    find(s.persons, personId, 'Persona')
    const isPrimary = !s.memberships.some((m) => m.personId === personId && m.isPrimary)
    ops.push({
      op: 'upsert',
      table: 'memberships',
      row: { id: membershipId(personId, circleId), personId, circleId, isPrimary },
    })
  }
  return { command: { label: `${command.label} con ${personIds.length} personas`, ops }, circleId }
}

export type CirclePatch = Partial<Omit<Circle, 'id'>>

export function updateCircle(s: Snapshot, prev: Circle, patch: CirclePatch): Command {
  const row: Circle = { ...prev, ...patch, id: prev.id }
  if (!row.name.trim()) throw new DomainError('El círculo necesita un nombre')
  assertUniqueCircleName(s, row.name, row.id)
  if (row.parentId && isCircleDescendant(s, row.parentId, row.id)) {
    throw new DomainError('Un círculo no puede estar dentro de sí mismo')
  }
  return { label: `Editar círculo ${row.name}`, ops: [{ op: 'upsert', table: 'circles', row }] }
}

/** Borra el círculo: sus subcírculos suben un nivel y sus miembros no se borran, solo dejan de pertenecer. */
export function deleteCircle(s: Snapshot, circleId: string): Command {
  const circle = find(s.circles, circleId, 'Círculo')
  const ops: Op[] = []
  for (const child of s.circles.filter((c) => c.parentId === circleId)) {
    ops.push({ op: 'upsert', table: 'circles', row: { ...child, parentId: circle.parentId } })
  }
  for (const tie of s.ties.filter((t) => t.contextCircleId === circleId)) {
    ops.push({ op: 'upsert', table: 'ties', row: { ...tie, contextCircleId: null } })
  }
  for (const m of s.memberships.filter((m) => m.circleId === circleId)) {
    ops.push(...removeMembershipOps(s, m))
  }
  ops.push(del('circles', circleId))
  return { label: `Borrar círculo ${circle.name}`, ops }
}

export function addToCircle(s: Snapshot, personId: string, circleId: string): Command {
  const person = find(s.persons, personId, 'Persona')
  const circle = find(s.circles, circleId, 'Círculo')
  if (s.memberships.some((m) => m.personId === personId && m.circleId === circleId)) {
    throw new DomainError(`${person.name} ya está en ${circle.name}`)
  }
  const isPrimary = !s.memberships.some((m) => m.personId === personId && m.isPrimary)
  const row: Membership = { id: membershipId(personId, circleId), personId, circleId, isPrimary }
  return {
    label: `Añadir a ${person.name} a ${circle.name}`,
    ops: [{ op: 'upsert', table: 'memberships', row }],
  }
}

export function removeFromCircle(s: Snapshot, personId: string, circleId: string): Command {
  const person = find(s.persons, personId, 'Persona')
  const circle = find(s.circles, circleId, 'Círculo')
  const m = s.memberships.find((x) => x.personId === personId && x.circleId === circleId)
  if (!m) throw new DomainError(`${person.name} no está en ${circle.name}`)
  return { label: `Quitar a ${person.name} de ${circle.name}`, ops: removeMembershipOps(s, m) }
}

/** El círculo principal da el color de la persona. */
export function setPrimaryCircle(s: Snapshot, personId: string, circleId: string): Command {
  const person = find(s.persons, personId, 'Persona')
  const target = s.memberships.find((m) => m.personId === personId && m.circleId === circleId)
  if (!target) throw new DomainError(`${person.name} no está en ese círculo`)
  const ops: Op[] = []
  // Primero se quita el principal actual: el índice único no admite dos a la vez.
  for (const m of s.memberships.filter((x) => x.personId === personId && x.isPrimary && x.id !== target.id)) {
    ops.push({ op: 'upsert', table: 'memberships', row: { ...m, isPrimary: false } })
  }
  ops.push({ op: 'upsert', table: 'memberships', row: { ...target, isPrimary: true } })
  return { label: `Cambiar círculo principal de ${person.name}`, ops }
}

// ── Vínculos personales ─────────────────────────────────────────────────────

export interface NewTie {
  a: string
  b: string
  type: TieType
  closeness: number | null
  label?: string
  contextCircleId?: string | null
}

export function createTie(
  s: Snapshot,
  input: NewTie,
  ctx: Ctx = defaultCtx,
): { command: Command; tieId: string } {
  if (input.a === input.b) throw new DomainError('Un vínculo necesita dos personas distintas')
  const a = find(s.persons, input.a, 'Persona')
  const b = find(s.persons, input.b, 'Persona')
  const tieId = ctx.newId()
  const row: Tie = {
    id: tieId,
    a: input.a,
    b: input.b,
    type: input.type,
    closeness: input.closeness,
    label: input.label ?? '',
    contextCircleId: input.contextCircleId ?? null,
    sinceYear: null,
    notes: '',
  }
  return {
    command: { label: `Conectar ${a.name} y ${b.name}`, ops: [{ op: 'upsert', table: 'ties', row }] },
    tieId,
  }
}

export type TiePatch = Partial<Omit<Tie, 'id' | 'a' | 'b'>>

export function updateTie(prev: Tie, patch: TiePatch): Command {
  return {
    label: 'Editar vínculo',
    ops: [{ op: 'upsert', table: 'ties', row: { ...prev, ...patch, id: prev.id } }],
  }
}

export function deleteTie(s: Snapshot, tieId: string): Command {
  find(s.ties, tieId, 'Vínculo')
  return { label: 'Borrar vínculo', ops: [del('ties', tieId)] }
}

// ── Genealogía ──────────────────────────────────────────────────────────────

export const MAX_PARENTS = 2

export function linkParent(s: Snapshot, parentId: string, childId: string, ctx: Ctx = defaultCtx): Command {
  if (parentId === childId) throw new DomainError('Nadie puede ser su propio padre o madre')
  const parent = find(s.persons, parentId, 'Persona')
  const child = find(s.persons, childId, 'Persona')
  const parents = parentsOf(s, childId)
  if (parents.includes(parentId)) throw new DomainError(`${parent.name} ya es padre/madre de ${child.name}`)
  if (parents.length >= MAX_PARENTS) throw new DomainError(`${child.name} ya tiene ${MAX_PARENTS} padres`)
  if (isAncestor(s, childId, parentId)) {
    throw new DomainError(`${child.name} es antepasado de ${parent.name}: sería un bucle`)
  }
  const row: FamilyLink = { id: ctx.newId(), kind: 'parent', a: parentId, b: childId, status: null }
  return {
    label: `${parent.name} es padre/madre de ${child.name}`,
    ops: [{ op: 'upsert', table: 'familyLinks', row }],
  }
}

export function linkPartners(
  s: Snapshot,
  a: string,
  b: string,
  status: 'pareja' | 'casados' | 'ex',
  ctx: Ctx = defaultCtx,
): Command {
  if (a === b) throw new DomainError('Una pareja necesita dos personas distintas')
  const pa = find(s.persons, a, 'Persona')
  const pb = find(s.persons, b, 'Persona')
  const existing = s.familyLinks.find(
    (f) => f.kind === 'partner' && ((f.a === a && f.b === b) || (f.a === b && f.b === a)),
  )
  const row: FamilyLink = { id: existing?.id ?? ctx.newId(), kind: 'partner', a, b, status }
  return { label: `${pa.name} y ${pb.name}: ${status}`, ops: [{ op: 'upsert', table: 'familyLinks', row }] }
}

/** Hermanos (de padre y madre, o sin saber quiénes son sus padres). */
export function linkSiblings(s: Snapshot, a: string, b: string, ctx: Ctx = defaultCtx): Command {
  if (a === b) throw new DomainError('Nadie es hermano de sí mismo')
  const pa = find(s.persons, a, 'Persona')
  const pb = find(s.persons, b, 'Persona')
  const exists = s.familyLinks.some(
    (f) => f.kind === 'sibling' && ((f.a === a && f.b === b) || (f.a === b && f.b === a)),
  )
  if (exists) throw new DomainError(`${pa.name} y ${pb.name} ya son hermanos`)
  if (isAncestor(s, a, b) || isAncestor(s, b, a)) {
    throw new DomainError(`${pa.name} y ${pb.name} no pueden ser hermanos: uno es antepasado del otro`)
  }
  const row: FamilyLink = { id: ctx.newId(), kind: 'sibling', a, b, status: null }
  return { label: `${pa.name} y ${pb.name} son hermanos`, ops: [{ op: 'upsert', table: 'familyLinks', row }] }
}

export function unlinkFamily(s: Snapshot, linkId: string): Command {
  find(s.familyLinks, linkId, 'Vínculo familiar')
  return { label: 'Quitar vínculo familiar', ops: [del('familyLinks', linkId)] }
}

// ── Posiciones ──────────────────────────────────────────────────────────────

export interface NodePosition {
  personId: string
  x: number
  y: number
  pinned?: boolean
}

export function moveNodes(s: Snapshot, view: string, positions: readonly NodePosition[]): Command {
  const current = new Map(s.layout.filter((l) => l.view === view).map((l) => [l.personId, l]))
  const ops: Op[] = positions.map((p) => ({
    op: 'upsert',
    table: 'layout',
    row: {
      id: layoutId(view, p.personId),
      view,
      personId: p.personId,
      x: p.x,
      y: p.y,
      pinned: p.pinned ?? current.get(p.personId)?.pinned ?? false,
    },
  }))
  return { label: positions.length === 1 ? 'Mover nodo' : `Mover ${positions.length} nodos`, ops }
}

// ── Utilidades ──────────────────────────────────────────────────────────────

export function parentsOf(s: Snapshot, personId: string): string[] {
  return s.familyLinks.filter((f) => f.kind === 'parent' && f.b === personId).map((f) => f.a)
}

/** ¿Es `ancestorId` antepasado de `personId`? */
export function isAncestor(s: Snapshot, ancestorId: string, personId: string): boolean {
  const seen = new Set<string>()
  const stack = parentsOf(s, personId)
  for (let id = stack.pop(); id !== undefined; id = stack.pop()) {
    if (id === ancestorId) return true
    if (seen.has(id)) continue
    seen.add(id)
    stack.push(...parentsOf(s, id))
  }
  return false
}

function isCircleDescendant(s: Snapshot, circleId: string, ancestorId: string): boolean {
  let current: string | null = circleId
  const seen = new Set<string>()
  while (current && !seen.has(current)) {
    if (current === ancestorId) return true
    seen.add(current)
    current = s.circles.find((c) => c.id === current)?.parentId ?? null
  }
  return false
}

function assertUniqueCircleName(s: Snapshot, name: string, exceptId: string | null): void {
  const key = name.trim().toLocaleLowerCase('es')
  if (s.circles.some((c) => c.id !== exceptId && c.name.trim().toLocaleLowerCase('es') === key)) {
    throw new DomainError(`Ya existe un círculo llamado ${name}`)
  }
}

/** Quita una pertenencia; si era la principal, otra pertenencia de la persona pasa a serlo. */
function removeMembershipOps(s: Snapshot, m: Membership): Op[] {
  const ops: Op[] = [del('memberships', m.id)]
  if (m.isPrimary) {
    const next = s.memberships.find((x) => x.personId === m.personId && x.id !== m.id)
    if (next) ops.push({ op: 'upsert', table: 'memberships', row: { ...next, isPrimary: true } })
  }
  return ops
}

function find<R extends { id: string }>(rows: readonly R[], id: string, what: string): R {
  const row = rows.find((r) => r.id === id)
  if (!row) throw new DomainError(`${what} no encontrado`)
  return row
}

function del(table: Op['table'], id: string): Op {
  return { op: 'delete', table, id }
}
