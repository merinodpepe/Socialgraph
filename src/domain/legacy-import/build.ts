/** Convierte el plan de importación, con las decisiones del asistente, en una foto del modelo nuevo. */
import {
  type Circle,
  type FamilyLink,
  type LayoutPos,
  type Membership,
  type Person,
  type Snapshot,
  SnapshotSchema,
  type Tie,
} from '@shared/schema'
import { type Ctx, defaultCtx, layoutId, MAX_PARENTS, membershipId } from '../commands'
import { type Classification, type ImportPlan, inferGenders, type ParentChoice } from './analyze'

export const NETWORK_VIEW = 'red'

export interface ImportDecisions {
  /** Clasificación elegida para cada etiqueta (clave normalizada). */
  rules: ReadonlyMap<string, Classification>
  /** Círculo padre elegido para cada círculo (clave → clave o null). */
  circleParents: ReadonlyMap<string, string | null>
  /** Aristas de padre/madre ya orientadas; las descartadas no se incluyen. */
  parents: readonly ParentChoice[]
}

export interface ImportReport {
  persons: number
  circles: number
  ties: number
  parentLinks: number
  partnerLinks: number
  siblingLinks: number
  /** Cosas que no se pudieron importar tal cual, explicadas. */
  skipped: string[]
}

export function defaultDecisions(plan: ImportPlan, parents: readonly ParentChoice[]): ImportDecisions {
  return {
    rules: new Map(plan.labelRules.map((r) => [r.key, r.suggestion])),
    circleParents: new Map(plan.circles.map((c) => [c.key, c.suggestedParent])),
    parents,
  }
}

export function buildSnapshot(
  plan: ImportPlan,
  decisions: ImportDecisions,
  ctx: Ctx = defaultCtx,
): { snapshot: Snapshot; report: ImportReport } {
  const now = ctx.now()
  const skipped: string[] = []
  const personId = new Map(plan.persons.map((p) => [p.key, ctx.newId()]))
  const circleId = new Map(plan.circles.map((c) => [c.key, ctx.newId()]))
  const idOf = (map: Map<string, string>, key: string) => {
    const id = map.get(key)
    if (!id) throw new Error(`Clave desconocida en la importación: ${key}`)
    return id
  }
  const nameOf = new Map(plan.persons.map((p) => [p.key, p.name]))
  const genders = inferGenders(decisions.parents)

  const persons: Person[] = plan.persons.map((p) => ({
    id: idOf(personId, p.key),
    name: p.name,
    nickname: null,
    gender: genders.get(p.key) ?? 'x',
    isMe: p.isMe,
    photoPath: null,
    birthday: null,
    notes: '',
    phone: null,
    email: null,
    socials: {},
    tags: [],
    createdAt: now,
    updatedAt: now,
  }))

  const byName = [...plan.circles].sort((a, b) => a.name.localeCompare(b.name, 'es'))
  const circles: Circle[] = byName.map((c, sort) => {
    const parentKey = decisions.circleParents.get(c.key) ?? null
    const validParent = parentKey && c.parentOptions.includes(parentKey) ? parentKey : null
    return {
      id: idOf(circleId, c.key),
      name: c.name,
      color: c.color,
      parentId: validParent ? idOf(circleId, validParent) : null,
      sort,
    }
  })

  const memberships: Membership[] = plan.persons.flatMap((p) =>
    p.circleKeys.map((key) => {
      const pid = idOf(personId, p.key)
      const cid = idOf(circleId, key)
      return {
        id: membershipId(pid, cid),
        personId: pid,
        circleId: cid,
        isPrimary: key === p.primaryCircleKey,
      }
    }),
  )

  // Genealogía: padres orientados en el asistente, sin duplicados, máximo dos por persona.
  const familyLinks: FamilyLink[] = []
  const parentsByChild = new Map<string, Set<string>>()
  for (const choice of decisions.parents) {
    const set = parentsByChild.get(choice.childKey) ?? new Set<string>()
    if (set.has(choice.parentKey)) continue
    if (set.size >= MAX_PARENTS) {
      skipped.push(
        `${nameOf.get(choice.parentKey)} → ${nameOf.get(choice.childKey)}: ${nameOf.get(choice.childKey)} ya tiene dos padres.`,
      )
      continue
    }
    set.add(choice.parentKey)
    parentsByChild.set(choice.childKey, set)
    familyLinks.push({
      id: ctx.newId(),
      kind: 'parent',
      a: idOf(personId, choice.parentKey),
      b: idOf(personId, choice.childKey),
      status: null,
    })
  }
  const parentCycle = findCycle(parentsByChild)
  if (parentCycle) {
    const names = parentCycle.map((k) => nameOf.get(k)).join(' → ')
    throw new Error(`Los padres elegidos forman un bucle (${names}). Cambia la dirección de alguna fila.`)
  }

  // Cada arista antigua se convierte en exactamente un vínculo: no se pierde ninguna conexión.
  const circleKeys = new Set(plan.circles.map((c) => c.key))
  const partnerPairs = new Set<string>()
  const siblingPairs = new Set<string>()
  const isAncestorKey = (ancestor: string, person: string): boolean => {
    const stack = [...(parentsByChild.get(person) ?? [])]
    const seen = new Set<string>()
    for (let id = stack.pop(); id !== undefined; id = stack.pop()) {
      if (id === ancestor) return true
      if (seen.has(id)) continue
      seen.add(id)
      stack.push(...(parentsByChild.get(id) ?? []))
    }
    return false
  }
  const ties: Tie[] = plan.edges.map((e) => {
    const rule = decisions.rules.get(e.labelKey) ?? { kind: 'tie', type: 'conocido' }
    const a = idOf(personId, e.source)
    const b = idOf(personId, e.target)
    if (!e.special && rule.kind === 'partner') {
      const pair = [a, b].sort().join('|')
      if (!partnerPairs.has(pair)) {
        partnerPairs.add(pair)
        familyLinks.push({ id: ctx.newId(), kind: 'partner', a, b, status: rule.status })
      }
    }
    if (!e.special && rule.kind === 'sibling') {
      const pair = [a, b].sort().join('|')
      if (isAncestorKey(e.source, e.target) || isAncestorKey(e.target, e.source)) {
        skipped.push(
          `${nameOf.get(e.source)} y ${nameOf.get(e.target)}: no pueden ser hermanos (uno es antepasado del otro).`,
        )
      } else if (!siblingPairs.has(pair)) {
        siblingPairs.add(pair)
        familyLinks.push({ id: ctx.newId(), kind: 'sibling', a, b, status: null })
      }
    }
    return {
      id: ctx.newId(),
      a,
      b,
      type: e.special ?? (rule.kind === 'tie' ? rule.type : rule.kind === 'partner' ? 'pareja' : 'familiar'),
      closeness: e.closeness,
      label: e.label,
      contextCircleId: circleKeys.has(e.labelKey) ? idOf(circleId, e.labelKey) : null,
      sinceYear: null,
      notes: '',
    }
  })

  const layout: LayoutPos[] = plan.persons.flatMap((p) => {
    if (p.x === null || p.y === null) return []
    const pid = idOf(personId, p.key)
    return [
      { id: layoutId(NETWORK_VIEW, pid), view: NETWORK_VIEW, personId: pid, x: p.x, y: p.y, pinned: false },
    ]
  })

  const snapshot = SnapshotSchema.parse({ persons, circles, memberships, familyLinks, ties, layout })
  return {
    snapshot,
    report: {
      persons: persons.length,
      circles: circles.length,
      ties: ties.length,
      parentLinks: familyLinks.filter((f) => f.kind === 'parent').length,
      partnerLinks: familyLinks.filter((f) => f.kind === 'partner').length,
      siblingLinks: familyLinks.filter((f) => f.kind === 'sibling').length,
      skipped,
    },
  }
}

/** Devuelve un ciclo en el grafo hijo → padres, o null si no hay. */
function findCycle(parentsByChild: ReadonlyMap<string, ReadonlySet<string>>): string[] | null {
  const state = new Map<string, 'visiting' | 'done'>()
  const path: string[] = []
  const visit = (node: string): string[] | null => {
    if (state.get(node) === 'done') return null
    if (state.get(node) === 'visiting') return [...path.slice(path.indexOf(node)), node]
    state.set(node, 'visiting')
    path.push(node)
    for (const parent of parentsByChild.get(node) ?? []) {
      const cycle = visit(parent)
      if (cycle) return cycle
    }
    path.pop()
    state.set(node, 'done')
    return null
  }
  for (const node of parentsByChild.keys()) {
    const cycle = visit(node)
    if (cycle) return cycle
  }
  return null
}
