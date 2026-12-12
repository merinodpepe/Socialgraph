/**
 * Layouts deterministas: calculan posiciones a partir del grafo, sin tocarlo.
 * El orgánico (ForceAtlas2) va aparte porque es iterativo y corre en un worker.
 */
import { CLOSENESS_MAX } from '@shared/schema'
import type { NetworkGraph } from './graph-model'

export type Positions = Map<string, { x: number; y: number }>

/** Guía de un anillo (para dibujarla detrás de los nodos). */
export interface RingGuide {
  radius: number
  label: string
}

/** Distancia entre anillos consecutivos. */
export const RING_STEP = 60
/** Separación mínima (a lo largo del anillo) entre dos huecos angulares vecinos. */
export const MIN_SLOT_ARC = 24
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))

function centerNode(graph: NetworkGraph): string | null {
  const me = graph.findNode((_, a) => a.isMe)
  if (me) return me
  let best: string | null = null
  graph.forEachNode((id) => {
    if (best === null || graph.degree(id) > graph.degree(best)) best = id
  })
  return best
}

/** Orden estable: por círculo principal (según el orden de los círculos) y luego por nombre. */
function byCircle(graph: NetworkGraph, ids: string[], circleOrder: ReadonlyMap<string, number>): string[] {
  const key = (id: string) => {
    const c = graph.getNodeAttribute(id, 'primaryCircleId')
    return c === null ? Number.MAX_SAFE_INTEGER : (circleOrder.get(c) ?? Number.MAX_SAFE_INTEGER - 1)
  }
  return [...ids].sort(
    (a, b) =>
      key(a) - key(b) ||
      graph.getNodeAttribute(a, 'label').localeCompare(graph.getNodeAttribute(b, 'label'), 'es'),
  )
}

/** Saltos desde `from` hasta cada nodo (búsqueda en anchura). */
function hops(graph: NetworkGraph, from: string): Map<string, number> {
  const dist = new Map([[from, 0]])
  const queue = [from]
  for (let i = 0; i < queue.length; i++) {
    const node = queue[i] as string
    const d = dist.get(node) ?? 0
    for (const n of graph.neighbors(node)) {
      if (!dist.has(n)) {
        dist.set(n, d + 1)
        queue.push(n)
      }
    }
  }
  return dist
}

/**
 * Anillos de cercanía: tú en el centro. Quien tiene vínculo directo contigo queda en el anillo
 * de su cercanía (redondeada: +5 el más cercano, -5 el más lejano); el resto, fuera, según a
 * cuántos pasos está. Solo se dibujan los anillos que tienen a alguien, todos a la misma
 * distancia entre sí, para que unos pocos lejanos no aplasten el centro. El ángulo agrupa por
 * círculo principal: cada círculo ocupa su propio sector.
 */
export function ringsLayout(
  graph: NetworkGraph,
  circleOrder: ReadonlyMap<string, number>,
): { positions: Positions; guides: RingGuide[] } {
  const positions: Positions = new Map()
  const center = centerNode(graph)
  if (!center) return { positions, guides: [] }
  positions.set(center, { x: 0, y: 0 })

  const directCloseness = new Map<string, number>()
  graph.forEachEdge(center, (_, attrs, source, target) => {
    const other = source === center ? target : source
    const c = Math.round(attrs.closeness ?? 0)
    directCloseness.set(other, Math.max(directCloseness.get(other) ?? -Infinity, c))
  })
  const distance = hops(graph, center)

  // Nivel: primero los vínculos directos (de más a menos cercanos), luego por saltos, luego desconectados.
  const level = (id: string) => {
    const c = directCloseness.get(id)
    if (c !== undefined) return CLOSENESS_MAX - c
    const h = distance.get(id)
    return 2 * CLOSENESS_MAX + (h === undefined ? 100 : h)
  }
  const occupied = [...new Set(graph.filterNodes((id) => id !== center).map(level))].sort((a, b) => a - b)
  const ringOf = new Map(occupied.map((l, i) => [l, i]))

  const others = byCircle(
    graph,
    graph.filterNodes((id) => id !== center),
    circleOrder,
  )
  // Un hueco entre círculos distintos para que los sectores se distingan.
  const slots: Array<string | null> = []
  let previous: string | null | undefined
  for (const id of others) {
    const c = graph.getNodeAttribute(id, 'primaryCircleId')
    if (previous !== undefined && c !== previous) slots.push(null)
    slots.push(id)
    previous = c
  }

  // El primer anillo es lo bastante grande para que dos huecos vecinos no se pisen;
  // los siguientes van añadiendo RING_STEP.
  const base = Math.max(RING_STEP, (slots.length * MIN_SLOT_ARC) / (2 * Math.PI))
  const ringRadius = (index: number) => base + index * RING_STEP
  const guideLabel = (l: number) => {
    if (l <= 2 * CLOSENESS_MAX) {
      const c = CLOSENESS_MAX - l
      return c > 0 ? `+${c}` : String(c)
    }
    return l >= 2 * CLOSENESS_MAX + 100 ? 'sin conexión' : `a ${l - 2 * CLOSENESS_MAX} pasos`
  }
  const guides = occupied.map((l, i) => ({ radius: ringRadius(i), label: guideLabel(l) }))

  slots.forEach((id, i) => {
    if (!id) return
    const angle = (2 * Math.PI * i) / slots.length - Math.PI / 2
    const r = ringRadius(ringOf.get(level(id)) ?? occupied.length - 1)
    positions.set(id, { x: Math.cos(angle) * r, y: Math.sin(angle) * r })
  })
  return { positions, guides }
}

/**
 * Por círculos: un racimo por círculo principal, repartidos en un gran círculo alrededor de ti.
 * Dentro de cada racimo, espiral (girasol) para que nadie se solape.
 */
export function circlesLayout(graph: NetworkGraph, circleOrder: ReadonlyMap<string, number>): Positions {
  const positions: Positions = new Map()
  const center = graph.findNode((_, a) => a.isMe)
  if (center) positions.set(center, { x: 0, y: 0 })

  const groups = new Map<string, string[]>()
  for (const id of byCircle(
    graph,
    graph.filterNodes((id) => id !== center),
    circleOrder,
  )) {
    const key = graph.getNodeAttribute(id, 'primaryCircleId') ?? '—'
    groups.set(key, [...(groups.get(key) ?? []), id])
  }
  const spacing = 22
  const clusterRadius = (n: number) => spacing * Math.sqrt(n) + spacing
  const gap = 40
  const perimeter = [...groups.values()].reduce((sum, ids) => sum + 2 * clusterRadius(ids.length) + gap, 0)
  const bigRadius = Math.max(250, perimeter / (2 * Math.PI))

  let travelled = 0
  for (const ids of groups.values()) {
    const r = clusterRadius(ids.length)
    const angle = ((travelled + r + gap / 2) / perimeter) * 2 * Math.PI - Math.PI / 2
    travelled += 2 * r + gap
    const cx = Math.cos(angle) * bigRadius
    const cy = Math.sin(angle) * bigRadius
    ids.forEach((id, k) => {
      const rr = spacing * Math.sqrt(k)
      const a = k * GOLDEN_ANGLE
      positions.set(id, { x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr })
    })
  }
  return positions
}

/** Posiciones aleatorias (para "Dispersar" y empezar el orgánico desde cero). */
export function scatterLayout(graph: NetworkGraph, random: () => number = Math.random): Positions {
  const positions: Positions = new Map()
  const radius = 60 * Math.sqrt(graph.order) + 100
  graph.forEachNode((id) => {
    const a = random() * 2 * Math.PI
    const r = Math.sqrt(random()) * radius
    positions.set(id, { x: Math.cos(a) * r, y: Math.sin(a) * r })
  })
  return positions
}
