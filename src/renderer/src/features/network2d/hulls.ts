import { convexHull, type Point } from '@domain/geometry'
import type { NetworkGraph } from '@domain/graph-model'

export interface CircleHull {
  circleId: string
  color: string
  /** Vértices de la envolvente en coordenadas del grafo (proyectar solo estos al pintar). */
  points: Point[]
}

/**
 * Envolvente de los miembros visibles de cada círculo principal, en coordenadas del grafo.
 * La cámara es una transformación afín: proyectar después solo los vértices da el mismo
 * resultado que proyectar todos los nodos, y cuesta mucho menos en cada fotograma.
 */
export function circleHulls(graph: NetworkGraph): CircleHull[] {
  const groups = new Map<string, { color: string; points: Point[] }>()
  graph.forEachNode((_, a) => {
    if (a.kind !== 'person' || a.isMe || !a.primaryCircleId) return
    const g = groups.get(a.primaryCircleId) ?? { color: a.color, points: [] }
    g.points.push({ x: a.x, y: a.y })
    groups.set(a.primaryCircleId, g)
  })
  return [...groups.entries()].map(([circleId, g]) => ({
    circleId,
    color: g.color,
    points: convexHull(g.points),
  }))
}
