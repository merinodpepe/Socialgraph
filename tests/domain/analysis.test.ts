import {
  betweennessCentrality,
  circleStats,
  closestPath,
  communities,
  dataQuality,
  essentialPeople,
  keyPeople,
  negativeTies,
  tieCost,
} from '@domain/analysis'
import { applyOps } from '@shared/ops'
import { emptySnapshot, type Op } from '@shared/schema'
import { UndirectedGraph } from 'graphology'
import betweenness from 'graphology-metrics/centrality/betweenness'
import { describe, expect, it } from 'vitest'
import { circle, membership, person, tie } from '../fixtures'

/**
 * me ── a, b, c (grupo "uni", muy cercanos entre sí)
 * me ── x ── d ── e ── y      (d, e, f: grupo sin círculo; x es el único puente)
 *            d ── f, e ── f
 * a ── z (relación negativa)
 */
const ops: Op[] = [
  { op: 'upsert', table: 'persons', row: person('me', { isMe: true, gender: 'm' }) },
  { op: 'upsert', table: 'circles', row: circle('uni') },
]
for (const id of ['a', 'b', 'c', 'x', 'd', 'e', 'f', 'y', 'z']) {
  ops.push({ op: 'upsert', table: 'persons', row: person(id) })
}
for (const id of ['a', 'b', 'c'])
  ops.push({ op: 'upsert', table: 'memberships', row: membership(id, 'uni', true) })
let n = 0
const link = (a: string, b: string, closeness: number | null) =>
  ops.push({ op: 'upsert', table: 'ties', row: tie(`t${n++}`, a, b, { closeness }) })
link('me', 'a', 5)
link('me', 'b', 4)
link('me', 'c', 3)
link('a', 'b', 5)
link('b', 'c', 5)
link('a', 'c', 5)
link('me', 'x', 2)
link('x', 'd', 3)
link('d', 'e', 4)
link('d', 'f', 4)
link('e', 'f', 4)
link('e', 'y', 1)
link('a', 'z', -3)
// Datos incoherentes a propósito: z tendría como padre a alguien más joven.
ops.push({ op: 'upsert', table: 'persons', row: person('z', { birthday: '1990-01-01' }) })
ops.push({ op: 'upsert', table: 'persons', row: person('y', { birthday: '2000-01-01' }) })
ops.push({
  op: 'upsert',
  table: 'familyLinks',
  row: { id: 'f1', kind: 'parent', a: 'y', b: 'z', status: null },
})
const snap = applyOps(emptySnapshot(), ops)

describe('personas clave', () => {
  const k = keyPeople(snap)
  it('más conectadas (sin contarte a ti)', () => {
    expect(k.mostConnected[0]).toEqual({ personId: 'a', value: 4 })
    expect(k.mostConnected.some((x) => x.personId === 'me')).toBe(false)
    expect(k.bridges.some((x) => x.personId === 'me')).toBe(false)
  })
  it('puentes: quien une grupos tiene más intermediación que quien está dentro de uno', () => {
    const score = (id: string) => k.bridges.find((b) => b.personId === id)?.value ?? 0
    expect(score('x')).toBeGreaterThan(score('b'))
    expect(score('d')).toBeGreaterThan(score('f'))
  })
  it('más cercanas: media de sus vínculos valorados', () => {
    expect(k.closest.find((c) => c.personId === 'b')?.value).toBeCloseTo(14 / 3)
  })
})

describe('comunidades', () => {
  const list = communities(snap)
  it('encuentra el grupo de uni (etiquetado) y el de d, e, f (sin etiquetar)', () => {
    const uni = list.find((c) => c.members.includes('a'))
    const other = list.find((c) => c.members.includes('d'))
    expect(uni?.members).toEqual(['a', 'b', 'c'])
    expect(uni?.bestCircle).toEqual({ circleId: 'uni', overlap: 1 })
    expect(uni?.unlabeled).toBe(false)
    expect(other?.members).toEqual(expect.arrayContaining(['d', 'e', 'f']))
    expect(other?.unlabeled).toBe(true)
  })
  it('es determinista', () => {
    expect(communities(snap)).toEqual(list)
  })
})

describe('¿cómo llego a…?', () => {
  it('va por los vínculos más cercanos', () => {
    expect(closestPath(snap, 'me', 'e')?.map((s) => s.personId)).toEqual(['me', 'x', 'd', 'e'])
    expect(closestPath(snap, 'me', 'e')?.[1]).toEqual({ personId: 'x', closeness: 2 })
  })
  it('no usa relaciones negativas', () => {
    expect(closestPath(snap, 'me', 'z')).toBeNull()
  })
  it('más cercanía = más barato', () => {
    expect(tieCost(5)).toBeLessThan(tieCost(1))
    expect(tieCost(null)).toBe(tieCost(1))
    expect(tieCost(99)).toBe(1)
  })
})

describe('personas imprescindibles', () => {
  it('cuenta a quién dejarían aislado de ti', () => {
    expect(essentialPeople(snap)).toEqual([
      { personId: 'x', isolates: 4 },
      { personId: 'd', isolates: 3 },
      { personId: 'a', isolates: 1 },
      { personId: 'e', isolates: 1 },
    ])
  })
})

describe('círculos, negativas y calidad de datos', () => {
  it('densidad y cercanía media de cada círculo', () => {
    expect(circleStats(snap)).toEqual([
      { circleId: 'uni', size: 3, internalTies: 3, density: 1, averageCloseness: 5 },
    ])
  })
  it('lista las relaciones negativas de peor a menos mala', () => {
    expect(negativeTies(snap).map((t) => [t.a, t.b, t.closeness])).toEqual([['a', 'z', -3]])
  })
  it('detecta datos que faltan o no cuadran', () => {
    const issues = new Map(dataQuality(snap).map((i) => [i.id, i.personIds]))
    expect(issues.get('sin-circulo')).toEqual(expect.arrayContaining(['x', 'd', 'z']))
    expect(issues.get('padre-mas-joven')).toEqual(['z'])
    expect(issues.has('sin-vinculos')).toBe(false)
    expect(issues.get('sin-genero')).not.toContain('me')
  })
})

describe('personas imprescindibles: Tarjan coincide con la fuerza bruta', () => {
  /** Referencia lenta pero obvia: quitar a cada persona y contar a quién dejas de alcanzar. */
  function bruteForce(s: typeof snap) {
    const me = 'me'
    const adj = new Map<string, Set<string>>()
    for (const p of s.persons) adj.set(p.id, new Set())
    for (const t of s.ties) {
      adj.get(t.a)?.add(t.b)
      adj.get(t.b)?.add(t.a)
    }
    const reach = (without: string | null) => {
      const seen = new Set([me])
      const stack = [me]
      for (let n = stack.pop(); n !== undefined; n = stack.pop()) {
        for (const m of adj.get(n) ?? []) {
          if (m !== without && !seen.has(m)) {
            seen.add(m)
            stack.push(m)
          }
        }
      }
      return seen.size
    }
    const base = reach(null)
    return s.persons
      .filter((p) => p.id !== me)
      .map((p) => ({ personId: p.id, isolates: base - reach(p.id) - 1 }))
      .filter((c) => c.isolates > 0)
      .sort((a, b) => b.isolates - a.isolates || a.personId.localeCompare(b.personId))
  }

  it('en 200 redes aleatorias', () => {
    let seed = 7
    const rand = () => {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }
    for (let round = 0; round < 200; round++) {
      const size = 3 + Math.floor(rand() * 25)
      const ids = ['me', ...Array.from({ length: size }, (_, i) => `p${i}`)]
      const rops: Op[] = ids.map((id) => ({
        op: 'upsert',
        table: 'persons',
        row: person(id, { isMe: id === 'me' }),
      }))
      const edges = Math.floor(rand() * size * 1.6)
      for (let e = 0; e < edges; e++) {
        const a = ids[Math.floor(rand() * ids.length)] ?? 'me'
        const b = ids[Math.floor(rand() * ids.length)] ?? 'me'
        if (a !== b) rops.push({ op: 'upsert', table: 'ties', row: tie(`r${e}`, a, b, { closeness: 1 }) })
      }
      const s = applyOps(emptySnapshot(), rops)
      expect(essentialPeople(s)).toEqual(bruteForce(s))
    }
  })
})

describe('intermediación (Brandes propio)', () => {
  const pathGraph = () => {
    const g = new UndirectedGraph()
    for (const id of ['a', 'b', 'c', 'd']) g.addNode(id)
    g.addEdge('a', 'b')
    g.addEdge('b', 'c')
    g.addEdge('c', 'd')
    return g
  }

  it('valores conocidos en un camino a–b–c–d', () => {
    const b = betweennessCentrality(pathGraph())
    expect(b.get('a')).toBe(0)
    expect(b.get('b')).toBeCloseTo(2 / 3)
    expect(b.get('c')).toBeCloseTo(2 / 3)
  })

  it('coincide con graphology-metrics en redes aleatorias (modo exacto)', () => {
    let seed = 3
    const rand = () => {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }
    for (let round = 0; round < 30; round++) {
      const g = new UndirectedGraph()
      const n = 4 + Math.floor(rand() * 30)
      for (let i = 0; i < n; i++) g.addNode(`n${i}`)
      for (let e = 0; e < n * 2; e++) {
        const a = `n${Math.floor(rand() * n)}`
        const b = `n${Math.floor(rand() * n)}`
        if (a !== b && !g.hasEdge(a, b)) g.addEdge(a, b)
      }
      const reference = betweenness(g, { normalized: true })
      const mine = betweennessCentrality(g)
      for (const id of g.nodes()) expect(mine.get(id)).toBeCloseTo(reference[id] ?? 0, 10)
    }
  })

  it('la estimación por muestra ordena igual a los puentes principales', () => {
    let seed = 11
    const rand = () => {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }
    const g = new UndirectedGraph()
    // Diez grupos densos unidos en estrella por un puente central.
    g.addNode('puente')
    for (let c = 0; c < 10; c++) {
      for (let i = 0; i < 60; i++) g.addNode(`g${c}-${i}`)
      for (let e = 0; e < 240; e++) {
        const a = `g${c}-${Math.floor(rand() * 60)}`
        const b = `g${c}-${Math.floor(rand() * 60)}`
        if (a !== b && !g.hasEdge(a, b)) g.addEdge(a, b)
      }
      g.addEdge('puente', `g${c}-0`)
    }
    const sampled = betweennessCentrality(g, 150, 100)
    const best = [...sampled.entries()].sort((x, y) => y[1] - x[1])[0]?.[0]
    expect(best).toBe('puente')
  })
})
