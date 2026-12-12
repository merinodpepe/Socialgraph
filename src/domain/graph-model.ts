/**
 * Construye el grafo que se dibuja (graphology) a partir de los datos y de lo que el usuario
 * ha decidido ver. Puro: mismos datos y opciones → mismo grafo. Lo usan la vista 2D y la 3D.
 */
import type { Circle, Snapshot, TieType } from '@shared/schema'
import { MultiUndirectedGraph } from 'graphology'
import {
  closenessColor,
  closenessWidth,
  FAMILY_LINK_COLOR,
  isCurvedTie,
  ME_COLOR,
  NO_CIRCLE_COLOR,
  nodeSize,
  type SizeMode,
  tieColor,
} from './encoding'

export interface NodeAttrs {
  /** person: una persona · circle: un círculo colapsado en un solo nodo. */
  kind: 'person' | 'circle'
  label: string
  x: number
  y: number
  size: number
  color: string
  isMe: boolean
  circleIds: string[]
  primaryCircleId: string | null
  degree: number
  /** Solo en los círculos colapsados: cuántas personas contiene. */
  memberCount: number
  /** Fijado a mano (arrastrado): el layout orgánico no lo mueve. */
  fixed: boolean
}

export interface EdgeAttrs {
  tieId: string
  tieType: TieType
  closeness: number | null
  label: string
  color: string
  size: number
  curved: boolean
  /** Vínculos agrupados hacia un círculo colapsado (0 si es un vínculo normal). */
  aggregated: number
  /** Línea del árbol familiar (no es un vínculo personal: no se selecciona ni cuenta para el tamaño). */
  family: boolean
}

export type NetworkGraph = MultiUndirectedGraph<NodeAttrs, EdgeAttrs>

export interface ViewFilters {
  hiddenCircleIds: ReadonlySet<string>
  hiddenPersonIds: ReadonlySet<string>
  tieTypes: ReadonlySet<TieType>
  /** Solo se muestran vínculos con cercanía ≥ este valor (los "sin valorar" siempre). */
  minCloseness: number
  sizeMode: SizeMode
  /** Círculos colapsados en un solo nodo (con sus subcírculos dentro). */
  collapsedCircleIds: ReadonlySet<string>
  /** Dibujar también los hechos genealógicos (padre/madre, pareja, hermanos) como líneas finas. */
  showFamilyLinks: boolean
}

export const circleNodeId = (circleId: string) => `circle:${circleId}`

export const NETWORK_VIEW = 'red'

/** Círculo + todos los que cuelgan de él. */
export function circleWithDescendants(circles: readonly Circle[], circleId: string): Set<string> {
  const result = new Set([circleId])
  let added = true
  while (added) {
    added = false
    for (const c of circles) {
      if (c.parentId && result.has(c.parentId) && !result.has(c.id)) {
        result.add(c.id)
        added = true
      }
    }
  }
  return result
}

/**
 * Una persona se ve si no está oculta a mano y, en caso de tener círculos, al menos uno está visible.
 * "Yo" y quien no tiene círculos siempre se ven (salvo que se oculten a mano, excepto "yo").
 */
export function visiblePersonIds(snapshot: Snapshot, filters: ViewFilters): Set<string> {
  const circlesOf = new Map<string, string[]>()
  for (const m of snapshot.memberships)
    circlesOf.set(m.personId, [...(circlesOf.get(m.personId) ?? []), m.circleId])
  const visible = new Set<string>()
  for (const p of snapshot.persons) {
    if (p.isMe) {
      visible.add(p.id)
      continue
    }
    if (filters.hiddenPersonIds.has(p.id)) continue
    const circles = circlesOf.get(p.id) ?? []
    if (circles.length === 0 || circles.some((c) => !filters.hiddenCircleIds.has(c))) visible.add(p.id)
  }
  return visible
}

/** Posición inicial para quien aún no tiene: en círculo alrededor del centro, repartidos por su id. */
export function fallbackPosition(personId: string, index: number): { x: number; y: number } {
  let hash = 0
  for (const ch of personId) hash = (hash * 31 + ch.charCodeAt(0)) | 0
  const angle = ((hash >>> 0) % 360) * (Math.PI / 180)
  const radius = 150 + (index % 5) * 40
  return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius }
}

export function buildNetworkGraph(snapshot: Snapshot, filters: ViewFilters): NetworkGraph {
  const graph: NetworkGraph = new MultiUndirectedGraph()
  const visible = visiblePersonIds(snapshot, filters)
  const circleColor = new Map(snapshot.circles.map((c) => [c.id, c.color]))
  const positions = new Map(
    snapshot.layout.filter((l) => l.view === NETWORK_VIEW).map((l) => [l.personId, l]),
  )
  const circlesOf = new Map<string, { ids: string[]; primary: string | null }>()
  for (const m of snapshot.memberships) {
    const entry = circlesOf.get(m.personId) ?? { ids: [], primary: null }
    entry.ids.push(m.circleId)
    if (m.isPrimary) entry.primary = m.circleId
    circlesOf.set(m.personId, entry)
  }

  const ties = snapshot.ties.filter(
    (t) =>
      visible.has(t.a) &&
      visible.has(t.b) &&
      filters.tieTypes.has(t.type) &&
      (t.closeness === null || t.closeness >= filters.minCloseness),
  )
  const degree = new Map<string, number>()
  for (const t of ties) {
    degree.set(t.a, (degree.get(t.a) ?? 0) + 1)
    degree.set(t.b, (degree.get(t.b) ?? 0) + 1)
  }

  snapshot.persons.forEach((p, index) => {
    if (!visible.has(p.id)) return
    const pos = positions.get(p.id) ?? fallbackPosition(p.id, index)
    const circles = circlesOf.get(p.id) ?? { ids: [], primary: null }
    const primary = circles.primary ?? circles.ids[0] ?? null
    const d = degree.get(p.id) ?? 0
    graph.addNode(p.id, {
      kind: 'person',
      label: p.name,
      x: pos.x,
      y: pos.y,
      size: nodeSize(filters.sizeMode, d, p.isMe),
      color: p.isMe ? ME_COLOR : ((primary && circleColor.get(primary)) ?? NO_CIRCLE_COLOR),
      isMe: p.isMe,
      circleIds: circles.ids,
      primaryCircleId: primary,
      degree: d,
      memberCount: 0,
      fixed: positions.get(p.id)?.pinned ?? false,
    })
  })

  for (const t of ties) {
    graph.addEdgeWithKey(t.id, t.a, t.b, {
      tieId: t.id,
      tieType: t.type,
      closeness: t.closeness,
      label: t.label,
      color: tieColor(t.type, t.closeness),
      size: closenessWidth(t.closeness),
      curved: isCurvedTie(t.type),
      aggregated: 0,
      family: false,
    })
  }
  if (filters.showFamilyLinks) {
    for (const f of snapshot.familyLinks) {
      if (!graph.hasNode(f.a) || !graph.hasNode(f.b)) continue
      graph.addEdgeWithKey(`fam:${f.id}`, f.a, f.b, {
        tieId: '',
        tieType: 'familiar',
        closeness: null,
        label: f.kind === 'parent' ? 'padre/madre' : f.kind === 'partner' ? 'pareja' : 'hermanos',
        color: FAMILY_LINK_COLOR,
        size: 0.8,
        curved: false,
        aggregated: 0,
        family: true,
      })
    }
  }
  return filters.collapsedCircleIds.size
    ? collapseCircles(graph, snapshot, filters.collapsedCircleIds)
    : graph
}

/**
 * Sustituye a los miembros de cada círculo colapsado por un solo nodo, en el centro de todos
 * ellos. Sus vínculos con el exterior se agrupan en una arista por destino (cercanía media);
 * los vínculos entre miembros desaparecen. "Yo" nunca se colapsa. Si alguien está en dos
 * círculos colapsados, va al primero según el orden de los círculos.
 */
export function collapseCircles(
  graph: NetworkGraph,
  snapshot: Snapshot,
  collapsedIds: ReadonlySet<string>,
): NetworkGraph {
  const circles = [...snapshot.circles].sort((a, b) => a.sort - b.sort)
  const byId = new Map(circles.map((c) => [c.id, c]))
  // Si un círculo y su padre están colapsados, manda el padre.
  const hasCollapsedAncestor = (c: Circle): boolean => {
    let parent = c.parentId ? byId.get(c.parentId) : undefined
    while (parent) {
      if (collapsedIds.has(parent.id)) return true
      parent = parent.parentId ? byId.get(parent.parentId) : undefined
    }
    return false
  }
  const active = circles.filter((c) => collapsedIds.has(c.id) && !hasCollapsedAncestor(c))

  const repOf = new Map<string, string>()
  for (const c of active) {
    const family = circleWithDescendants(snapshot.circles, c.id)
    for (const m of snapshot.memberships) {
      if (!family.has(m.circleId) || repOf.has(m.personId) || !graph.hasNode(m.personId)) continue
      if (graph.getNodeAttribute(m.personId, 'isMe')) continue
      repOf.set(m.personId, circleNodeId(c.id))
    }
  }
  if (repOf.size === 0) return graph

  const result: NetworkGraph = new MultiUndirectedGraph()
  graph.forEachNode((id, attrs) => {
    if (!repOf.has(id)) result.addNode(id, attrs)
  })
  for (const c of active) {
    const members = [...repOf.entries()].filter(([, rep]) => rep === circleNodeId(c.id)).map(([id]) => id)
    if (members.length === 0) continue
    const pts = members.map((id) => graph.getNodeAttributes(id))
    result.addNode(circleNodeId(c.id), {
      kind: 'circle',
      label: `${c.name} (${members.length})`,
      x: pts.reduce((s, p) => s + p.x, 0) / pts.length,
      y: pts.reduce((s, p) => s + p.y, 0) / pts.length,
      size: Math.min(30, 8 + Math.sqrt(members.length) * 3),
      color: c.color,
      isMe: false,
      circleIds: [c.id],
      primaryCircleId: c.id,
      degree: 0,
      memberCount: members.length,
      fixed: false,
    })
  }

  const groups = new Map<string, { a: string; b: string; sum: number; valued: number; count: number }>()
  graph.forEachEdge((edge, attrs, source, target) => {
    if (attrs.family) return
    const a = repOf.get(source) ?? source
    const b = repOf.get(target) ?? target
    if (a === b) return
    if (a === source && b === target) {
      result.addEdgeWithKey(edge, a, b, attrs)
      return
    }
    const key = a < b ? `agg:${a}|${b}` : `agg:${b}|${a}`
    const g = groups.get(key) ?? { a, b, sum: 0, valued: 0, count: 0 }
    g.count++
    if (attrs.closeness !== null) {
      g.sum += attrs.closeness
      g.valued++
    }
    groups.set(key, g)
  })
  for (const [key, g] of groups) {
    const closeness = g.valued ? Math.round((g.sum / g.valued) * 10) / 10 : null
    result.addEdgeWithKey(key, g.a, g.b, {
      tieId: '',
      tieType: 'amistad',
      closeness,
      label: `${g.count} vínculo${g.count === 1 ? '' : 's'}`,
      color: closenessColor(closeness),
      size: closenessWidth(closeness) + Math.log2(g.count),
      curved: false,
      aggregated: g.count,
      family: false,
    })
  }
  result.forEachNode((id) => result.setNodeAttribute(id, 'degree', result.degree(id)))
  return result
}
