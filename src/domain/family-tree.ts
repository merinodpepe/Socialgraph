/**
 * Qué se dibuja en el árbol familiar de una persona: su familia (todo lo conectado por
 * vínculos familiares) y las "uniones": cada pareja o grupo de padres, del que cuelgan
 * sus hijos. Las uniones sin padres conocidos agrupan a hermanos.
 */
import type { Snapshot } from '@shared/schema'

export interface Union {
  id: string
  /** Padres (o pareja sin hijos). Vacío si solo sabemos que los hijos son hermanos. */
  partners: string[]
  children: string[]
}

export interface FamilyTree {
  persons: string[]
  unions: Union[]
}

/** Personas conectadas con `focusId` por cualquier vínculo familiar (padre, pareja, hermano). */
export function familyOf(snapshot: Snapshot, focusId: string): Set<string> {
  const adjacent = new Map<string, string[]>()
  const link = (a: string, b: string) => {
    adjacent.set(a, [...(adjacent.get(a) ?? []), b])
    adjacent.set(b, [...(adjacent.get(b) ?? []), a])
  }
  for (const f of snapshot.familyLinks) if (f.kind !== 'partner' || f.status !== 'ex') link(f.a, f.b)
  const seen = new Set([focusId])
  const queue = [focusId]
  for (let i = 0; i < queue.length; i++) {
    for (const n of adjacent.get(queue[i] ?? '') ?? []) {
      if (!seen.has(n)) {
        seen.add(n)
        queue.push(n)
      }
    }
  }
  return seen
}

export function buildFamilyTree(snapshot: Snapshot, focusId: string): FamilyTree {
  const members = familyOf(snapshot, focusId)
  const inFamily = (id: string) => members.has(id)
  const links = snapshot.familyLinks.filter((f) => inFamily(f.a) && inFamily(f.b))

  const parentsOf = new Map<string, string[]>()
  for (const f of links) if (f.kind === 'parent') parentsOf.set(f.b, [...(parentsOf.get(f.b) ?? []), f.a])

  // Hermanos sin padres conocidos: se agrupan (unión sin padres).
  const siblingGroup = new Map<string, string>()
  const groupOf = (id: string): string => {
    let r = id
    while (siblingGroup.get(r) && siblingGroup.get(r) !== r) r = siblingGroup.get(r) ?? r
    return r
  }
  for (const f of links) {
    if (f.kind !== 'sibling') continue
    for (const id of [f.a, f.b]) if (!siblingGroup.has(id)) siblingGroup.set(id, id)
    const ra = groupOf(f.a)
    const rb = groupOf(f.b)
    if (ra !== rb) siblingGroup.set(rb, ra)
  }
  // Los hermanos sin padres heredan los padres conocidos de su grupo.
  const groupParents = new Map<string, Set<string>>()
  for (const id of siblingGroup.keys()) {
    const g = groupOf(id)
    const set = groupParents.get(g) ?? new Set<string>()
    for (const p of parentsOf.get(id) ?? []) set.add(p)
    groupParents.set(g, set)
  }

  const unions = new Map<string, Union>()
  const unionFor = (partners: string[], key: string) => {
    const existing = unions.get(key)
    if (existing) return existing
    const u: Union = { id: `u:${key}`, partners, children: [] }
    unions.set(key, u)
    return u
  }

  for (const id of members) {
    let parents = parentsOf.get(id) ?? []
    if (parents.length === 0 && siblingGroup.has(id)) parents = [...(groupParents.get(groupOf(id)) ?? [])]
    if (parents.length > 0) {
      const sorted = [...parents].sort()
      unionFor(sorted, sorted.join('+')).children.push(id)
    } else if (siblingGroup.has(id)) {
      unionFor([], `hermanos:${groupOf(id)}`).children.push(id)
    }
  }
  // Parejas sin hijos en común también se unen.
  for (const f of links) {
    if (f.kind !== 'partner' || f.status === 'ex') continue
    const sorted = [f.a, f.b].sort()
    unionFor(sorted, sorted.join('+'))
  }

  for (const u of unions.values()) u.children.sort()
  return {
    persons: [...members].sort(),
    unions: [...unions.values()].filter((u) => u.children.length > 0 || u.partners.length > 1),
  }
}
