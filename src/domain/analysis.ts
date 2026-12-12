/**
 * Análisis de la red: quién es clave, qué grupos existen de verdad, cómo llegar a alguien,
 * quién es imprescindible y qué datos faltan o no cuadran. Todo puro y determinista.
 */
import type { Snapshot } from '@shared/schema'
import { UndirectedGraph } from 'graphology'
import louvain from 'graphology-communities-louvain'
import { bidirectional } from 'graphology-shortest-path/dijkstra'
import { profileCompleteness } from './completeness'

interface PairAttrs {
  /** Mayor cercanía entre los vínculos del par (null si ninguno está valorado). */
  closeness: number | null
  count: number
}

/** Grafo simple persona–persona (varios vínculos de un par se funden en uno). */
export function socialGraph(snapshot: Snapshot): UndirectedGraph<Record<string, never>, PairAttrs> {
  const g = new UndirectedGraph<Record<string, never>, PairAttrs>()
  for (const p of snapshot.persons) g.addNode(p.id, {})
  for (const t of snapshot.ties) {
    if (!g.hasNode(t.a) || !g.hasNode(t.b)) continue
    const edge = g.edge(t.a, t.b)
    if (edge === undefined) {
      g.addEdge(t.a, t.b, { closeness: t.closeness, count: 1 })
      continue
    }
    const prev = g.getEdgeAttributes(edge)
    const closeness =
      prev.closeness === null
        ? t.closeness
        : t.closeness === null
          ? prev.closeness
          : Math.max(prev.closeness, t.closeness)
    g.mergeEdgeAttributes(edge, { closeness, count: prev.count + 1 })
  }
  return g
}

// ── Personas clave ──────────────────────────────────────────────────────────

export interface PersonScore {
  personId: string
  value: number
}

export interface KeyPeople {
  /** Con más personas distintas conectadas. */
  mostConnected: PersonScore[]
  /** Intermediación: por quién pasan más caminos entre los demás (puentes entre grupos). */
  bridges: PersonScore[]
  /** Mayor cercanía media en sus vínculos valorados (mínimo 2). */
  closest: PersonScore[]
}

const top = (scores: PersonScore[], n: number) =>
  scores
    .filter((s) => s.value > 0)
    .sort((a, b) => b.value - a.value || a.personId.localeCompare(b.personId))
    .slice(0, n)

/** Hasta este tamaño la intermediación es exacta; por encima se estima con una muestra. */
export const EXACT_BETWEENNESS_LIMIT = 600
export const BETWEENNESS_SAMPLES = 300

/**
 * Intermediación normalizada (Brandes, sin pesos): qué fracción de los caminos más cortos
 * entre otras dos personas pasa por cada una. Con redes grandes se usa una muestra
 * determinista de orígenes y se escala: el orden de quién es puente se mantiene y pasa
 * de segundos a milisegundos.
 */
export function betweennessCentrality(
  g: UndirectedGraph,
  samples: number = BETWEENNESS_SAMPLES,
  exactLimit: number = EXACT_BETWEENNESS_LIMIT,
): Map<string, number> {
  const nodes = g.nodes()
  const n = nodes.length
  const result = new Map(nodes.map((id) => [id, 0]))
  if (n < 3) return result
  const index = new Map(nodes.map((id, i) => [id, i]))
  const adjacency = nodes.map((id) => g.neighbors(id).map((m) => index.get(m) ?? 0))

  let sources = nodes.map((_, i) => i)
  if (n > exactLimit) {
    const rand = seeded(7)
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1))
      ;[sources[i], sources[j]] = [sources[j] ?? 0, sources[i] ?? 0]
    }
    sources = sources.slice(0, samples)
  }

  const centrality = new Float64Array(n)
  const sigma = new Float64Array(n)
  const dist = new Int32Array(n)
  const delta = new Float64Array(n)
  const preds: number[][] = nodes.map(() => [])
  for (const s of sources) {
    sigma.fill(0)
    dist.fill(-1)
    delta.fill(0)
    for (const list of preds) list.length = 0
    sigma[s] = 1
    dist[s] = 0
    const order: number[] = []
    const queue = [s]
    for (let head = 0; head < queue.length; head++) {
      const v = queue[head] ?? 0
      order.push(v)
      for (const w of adjacency[v] ?? []) {
        if (dist[w] === -1) {
          dist[w] = (dist[v] ?? 0) + 1
          queue.push(w)
        }
        if (dist[w] === (dist[v] ?? 0) + 1) {
          sigma[w] = (sigma[w] ?? 0) + (sigma[v] ?? 0)
          preds[w]?.push(v)
        }
      }
    }
    for (let k = order.length - 1; k >= 0; k--) {
      const w = order[k] ?? 0
      for (const v of preds[w] ?? []) {
        delta[v] = (delta[v] ?? 0) + ((sigma[v] ?? 0) / (sigma[w] ?? 1)) * (1 + (delta[w] ?? 0))
      }
      if (w !== s) centrality[w] = (centrality[w] ?? 0) + (delta[w] ?? 0)
    }
  }
  // No dirigido (cada camino se cuenta dos veces) y normalizado a 0..1; escalado si hubo muestra.
  const scale = n / sources.length / ((n - 1) * (n - 2))
  for (const [i, id] of nodes.entries()) result.set(id, (centrality[i] ?? 0) * scale)
  return result
}

/** Personas clave (sin contarte a ti: eres el centro de tu propia red por definición). */
export function keyPeople(snapshot: Snapshot, n = 10): KeyPeople {
  const me = snapshot.persons.find((p) => p.isMe)?.id
  const g = socialGraph(snapshot)
  const between = betweennessCentrality(g)
  const closest: PersonScore[] = []
  g.forEachNode((id) => {
    const values = g.mapEdges(id, (_, a) => a.closeness).filter((c): c is number => c !== null)
    if (values.length >= 2)
      closest.push({ personId: id, value: values.reduce((s, v) => s + v, 0) / values.length })
  })
  const notMe = (list: PersonScore[]) => list.filter((x) => x.personId !== me)
  return {
    mostConnected: top(notMe(g.mapNodes((id) => ({ personId: id, value: g.degree(id) }))), n),
    bridges: top(notMe(g.mapNodes((id) => ({ personId: id, value: between.get(id) ?? 0 }))), n),
    closest: top(notMe(closest), n),
  }
}

// ── Comunidades ─────────────────────────────────────────────────────────────

export interface Community {
  id: number
  members: string[]
  /** Círculo que mejor coincide (por solapamiento Jaccard) y cuánto coincide (0..1). */
  bestCircle: { circleId: string; overlap: number } | null
  /** No se parece a ningún círculo tuyo: un grupo que existe pero no has etiquetado. */
  unlabeled: boolean
}

export const UNLABELED_THRESHOLD = 0.5
const MIN_COMMUNITY_SIZE = 3

/** Generador pseudoaleatorio con semilla: las comunidades salen iguales cada vez. */
function seeded(seed: number): () => number {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  }
}

/**
 * Comunidades (Louvain) sobre los vínculos positivos, pesados por cercanía. "Yo" se excluye:
 * está conectado con todos y mezclaría los grupos.
 */
export function communities(snapshot: Snapshot): Community[] {
  const me = snapshot.persons.find((p) => p.isMe)?.id
  const full = socialGraph(snapshot)
  const g = new UndirectedGraph<Record<string, never>, { weight: number }>()
  full.forEachNode((id) => {
    if (id !== me) g.addNode(id, {})
  })
  full.forEachEdge((_, a, s, t) => {
    if (s === me || t === me) return
    const c = a.closeness ?? 1
    if (c > 0) g.addEdge(s, t, { weight: c })
  })
  if (g.size === 0) return []
  const assignment = louvain(g, { getEdgeWeight: 'weight', rng: seeded(42) })

  const groups = new Map<number, string[]>()
  for (const [id, c] of Object.entries(assignment)) groups.set(c, [...(groups.get(c) ?? []), id])

  const circleMembers = new Map<string, Set<string>>()
  for (const m of snapshot.memberships) {
    circleMembers.set(m.circleId, (circleMembers.get(m.circleId) ?? new Set()).add(m.personId))
  }

  return [...groups.values()]
    .filter((members) => members.length >= MIN_COMMUNITY_SIZE)
    .sort((a, b) => b.length - a.length)
    .map((members, i) => {
      const set = new Set(members)
      let best: Community['bestCircle'] = null
      for (const [circleId, circle] of circleMembers) {
        const inter = [...set].filter((m) => circle.has(m)).length
        const overlap = inter / (set.size + circle.size - inter)
        if (inter > 0 && (!best || overlap > best.overlap)) best = { circleId, overlap }
      }
      return {
        id: i,
        members: [...members].sort(),
        bestCircle: best,
        unlabeled: !best || best.overlap < UNLABELED_THRESHOLD,
      }
    })
}

// ── Caminos ─────────────────────────────────────────────────────────────────

/** Coste de atravesar un vínculo: cuanto más cercano, más barato. Los negativos no se usan. */
export function tieCost(closeness: number | null): number {
  // Nunca por debajo de 1: Dijkstra no admite pesos negativos aunque llegara un dato fuera de rango.
  return Math.max(1, 6 - (closeness ?? 1))
}

export interface PathStep {
  personId: string
  /** Cercanía con el anterior en el camino (null en el primero o si no está valorada). */
  closeness: number | null
}

/** El camino "más cercano" entre dos personas, o null si no hay ninguno sin relaciones negativas. */
export function closestPath(snapshot: Snapshot, from: string, to: string): PathStep[] | null {
  if (from === to) return [{ personId: from, closeness: null }]
  const full = socialGraph(snapshot)
  const g = new UndirectedGraph<Record<string, never>, { cost: number; closeness: number | null }>()
  full.forEachNode((id) => g.addNode(id, {}))
  full.forEachEdge((_, a, s, t) => {
    if ((a.closeness ?? 0) < 0) return
    g.addEdge(s, t, { cost: tieCost(a.closeness), closeness: a.closeness })
  })
  if (!g.hasNode(from) || !g.hasNode(to)) return null
  const path = bidirectional(g, from, to, 'cost')
  if (!path || path.length === 0) return null
  return path.map((id, i) => {
    const prev = path[i - 1]
    const edge = prev === undefined ? undefined : g.edge(prev, id)
    return { personId: id, closeness: edge === undefined ? null : g.getEdgeAttribute(edge, 'closeness') }
  })
}

// ── Personas imprescindibles ────────────────────────────────────────────────

export interface CutVertex {
  personId: string
  /** Cuántas personas quedarían sin ningún camino hasta ti si esta faltara. */
  isolates: number
}

/**
 * Personas que conectan partes de la red: si faltan, alguien queda aislado de ti.
 * Tarjan (puntos de articulación) con la búsqueda en profundidad empezando en ti: si un
 * hijo `c` de `v` no puede volver por encima de `v` (low[c] ≥ disc[v]), todo el subárbol de
 * `c` depende de `v`. Una sola pasada, O(personas + vínculos), iterativa (sin recursión).
 */
export function essentialPeople(snapshot: Snapshot): CutVertex[] {
  const me = snapshot.persons.find((p) => p.isMe)?.id
  const g = socialGraph(snapshot)
  if (!me || !g.hasNode(me)) return []

  const disc = new Map<string, number>()
  const low = new Map<string, number>()
  const size = new Map<string, number>()
  const isolates = new Map<string, number>()
  let time = 0

  disc.set(me, time)
  low.set(me, time++)
  size.set(me, 1)
  const stack: Array<{ node: string; parent: string | null; neighbors: string[]; i: number }> = [
    { node: me, parent: null, neighbors: g.neighbors(me), i: 0 },
  ]
  while (stack.length > 0) {
    const frame = stack[stack.length - 1]
    if (!frame) break
    if (frame.i < frame.neighbors.length) {
      const next = frame.neighbors[frame.i++]
      if (next === undefined || next === frame.parent) continue
      const seen = disc.get(next)
      if (seen === undefined) {
        disc.set(next, time)
        low.set(next, time++)
        size.set(next, 1)
        stack.push({ node: next, parent: frame.node, neighbors: g.neighbors(next), i: 0 })
      } else {
        low.set(frame.node, Math.min(low.get(frame.node) ?? 0, seen))
      }
      continue
    }
    stack.pop()
    const parent = frame.parent
    if (parent === null) continue
    const childLow = low.get(frame.node) ?? 0
    low.set(parent, Math.min(low.get(parent) ?? 0, childLow))
    size.set(parent, (size.get(parent) ?? 1) + (size.get(frame.node) ?? 1))
    // Tú no cuentas como imprescindible para ti mismo.
    if (parent !== me && childLow >= (disc.get(parent) ?? 0)) {
      isolates.set(parent, (isolates.get(parent) ?? 0) + (size.get(frame.node) ?? 1))
    }
  }

  return [...isolates.entries()]
    .map(([personId, n]) => ({ personId, isolates: n }))
    .sort((a, b) => b.isolates - a.isolates || a.personId.localeCompare(b.personId))
}

// ── Círculos ────────────────────────────────────────────────────────────────

export interface CircleStats {
  circleId: string
  size: number
  internalTies: number
  /** Vínculos internos / vínculos posibles (0..1): ¿se conocen todos entre sí? */
  density: number
  averageCloseness: number | null
}

export function circleStats(snapshot: Snapshot): CircleStats[] {
  const g = socialGraph(snapshot)
  return snapshot.circles
    .map((c) => {
      const members = snapshot.memberships.filter((m) => m.circleId === c.id).map((m) => m.personId)
      const set = new Set(members)
      let internal = 0
      const values: number[] = []
      g.forEachEdge((_, a, s, t) => {
        if (!set.has(s) || !set.has(t)) return
        internal++
        if (a.closeness !== null) values.push(a.closeness)
      })
      const possible = (members.length * (members.length - 1)) / 2
      return {
        circleId: c.id,
        size: members.length,
        internalTies: internal,
        density: possible > 0 ? internal / possible : 0,
        averageCloseness: values.length ? values.reduce((s, v) => s + v, 0) / values.length : null,
      }
    })
    .sort((a, b) => b.size - a.size)
}

// ── Calidad de datos ────────────────────────────────────────────────────────

export interface QualityIssue {
  id:
    | 'sin-circulo'
    | 'sin-vinculos'
    | 'ficha-incompleta'
    | 'sin-genero'
    | 'demasiados-padres'
    | 'padre-mas-joven'
  label: string
  personIds: string[]
}

export const INCOMPLETE_BELOW = 0.5

export function dataQuality(snapshot: Snapshot): QualityIssue[] {
  const inCircle = new Set(snapshot.memberships.map((m) => m.personId))
  const withTies = new Set(snapshot.ties.flatMap((t) => [t.a, t.b]))
  const parents = new Map<string, string[]>()
  for (const f of snapshot.familyLinks)
    if (f.kind === 'parent') parents.set(f.b, [...(parents.get(f.b) ?? []), f.a])
  const birthday = new Map(snapshot.persons.map((p) => [p.id, p.birthday]))
  const others = snapshot.persons.filter((p) => !p.isMe)

  const issues: QualityIssue[] = [
    {
      id: 'sin-circulo',
      label: 'Sin ningún círculo',
      personIds: others.filter((p) => !inCircle.has(p.id)).map((p) => p.id),
    },
    {
      id: 'sin-vinculos',
      label: 'Sin ningún vínculo',
      personIds: others.filter((p) => !withTies.has(p.id)).map((p) => p.id),
    },
    {
      id: 'ficha-incompleta',
      label: 'Ficha casi vacía',
      personIds: others
        .filter((p) => profileCompleteness(p, snapshot).ratio < INCOMPLETE_BELOW)
        .map((p) => p.id),
    },
    {
      id: 'sin-genero',
      label: 'Sin género (los parentescos salen en neutro)',
      personIds: snapshot.persons.filter((p) => p.gender === 'x').map((p) => p.id),
    },
    {
      id: 'demasiados-padres',
      label: 'Con más de dos padres',
      personIds: [...parents.entries()].filter(([, list]) => list.length > 2).map(([id]) => id),
    },
    {
      id: 'padre-mas-joven',
      label: 'Padre o madre más joven que su hijo',
      personIds: [...parents.entries()]
        .filter(([child, list]) => {
          const b = birthday.get(child)
          return (
            b &&
            list.some((p) => {
              const pb = birthday.get(p)
              return pb !== null && pb !== undefined && pb >= b
            })
          )
        })
        .map(([id]) => id),
    },
  ]
  return issues.filter((i) => i.personIds.length > 0)
}

export function negativeTies(snapshot: Snapshot): Snapshot['ties'] {
  return snapshot.ties
    .filter((t) => t.closeness !== null && t.closeness < 0)
    .sort((a, b) => (a.closeness ?? 0) - (b.closeness ?? 0))
}
