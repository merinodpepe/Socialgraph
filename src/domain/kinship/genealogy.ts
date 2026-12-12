/**
 * Estructura genealógica calculada a partir de los hechos (padre/madre, pareja, hermanos).
 * Cada grupo de hermanos comparte un "padre virtual": así los parentescos salen aunque no
 * se sepa quiénes eran sus padres (p. ej. dos hermanas cuyos padres no están en la app).
 */
import type { Gender, Snapshot } from '@shared/schema'

export const VIRTUAL_PREFIX = '~hermanos:'

export interface Genealogy {
  /** Padres reales + el virtual del grupo de hermanos (si lo hay). */
  parents: ReadonlyMap<string, readonly string[]>
  /** Solo los padres reales (para distinguir medio hermanos). */
  realParents: ReadonlyMap<string, readonly string[]>
  children: ReadonlyMap<string, readonly string[]>
  /** Parejas actuales (casados o pareja; las ex no generan parentesco político). */
  partners: ReadonlyMap<string, ReadonlyArray<{ id: string; married: boolean }>>
  gender: ReadonlyMap<string, Gender>
}

const push = <K, V>(map: Map<K, V[]>, key: K, value: V) => {
  const list = map.get(key)
  if (list) {
    if (!list.includes(value)) list.push(value)
  } else map.set(key, [value])
}

export function buildGenealogy(snapshot: Snapshot): Genealogy {
  const realParents = new Map<string, string[]>()
  const partners = new Map<string, Array<{ id: string; married: boolean }>>()
  const siblingRoot = new Map<string, string>()

  const root = (id: string): string => {
    let r = id
    while (siblingRoot.get(r) && siblingRoot.get(r) !== r) r = siblingRoot.get(r) ?? r
    siblingRoot.set(id, r)
    return r
  }

  for (const f of snapshot.familyLinks) {
    if (f.kind === 'parent') push(realParents, f.b, f.a)
    else if (f.kind === 'partner' && f.status !== 'ex') {
      push(partners, f.a, { id: f.b, married: f.status === 'casados' })
      push(partners, f.b, { id: f.a, married: f.status === 'casados' })
    } else if (f.kind === 'sibling') {
      if (!siblingRoot.has(f.a)) siblingRoot.set(f.a, f.a)
      if (!siblingRoot.has(f.b)) siblingRoot.set(f.b, f.b)
      const ra = root(f.a)
      const rb = root(f.b)
      if (ra !== rb) siblingRoot.set(rb, ra)
    }
  }

  const parents = new Map<string, string[]>()
  for (const [child, list] of realParents) parents.set(child, [...list])
  for (const id of siblingRoot.keys()) push(parents, id, `${VIRTUAL_PREFIX}${root(id)}`)

  // Los hermanos comparten también los padres reales conocidos de cualquiera de ellos.
  const groups = new Map<string, string[]>()
  for (const id of siblingRoot.keys()) push(groups, root(id), id)
  for (const members of groups.values()) {
    const known = new Set(members.flatMap((m) => realParents.get(m) ?? []))
    for (const m of members) for (const p of known) push(parents, m, p)
  }

  const children = new Map<string, string[]>()
  for (const [child, list] of parents) for (const p of list) push(children, p, child)

  return {
    parents,
    realParents,
    children,
    partners,
    gender: new Map(snapshot.persons.map((p) => [p.id, p.gender])),
  }
}

/** Antepasados (incluido uno mismo, a distancia 0) con su distancia mínima en generaciones. */
export function ancestors(g: Genealogy, id: string): Map<string, number> {
  const dist = new Map([[id, 0]])
  const queue = [id]
  for (let i = 0; i < queue.length; i++) {
    const node = queue[i]
    if (node === undefined) break
    const d = dist.get(node) ?? 0
    for (const p of g.parents.get(node) ?? []) {
      if (!dist.has(p)) {
        dist.set(p, d + 1)
        queue.push(p)
      }
    }
  }
  return dist
}
