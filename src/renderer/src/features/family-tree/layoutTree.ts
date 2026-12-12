import type { FamilyTree } from '@domain/family-tree'
import ELK from 'elkjs/lib/elk.bundled.js'

export const PERSON_W = 190
export const PERSON_H = 58
export const UNION_SIZE = 10

const elk = new ELK()

/** Posiciones (esquina superior izquierda) de personas y uniones: una fila por generación. */
export async function layoutTree(tree: FamilyTree): Promise<Map<string, { x: number; y: number }>> {
  const graph = {
    id: 'arbol',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'DOWN',
      'elk.layered.spacing.nodeNodeBetweenLayers': '46',
      'elk.spacing.nodeNode': '28',
      'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX',
      'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
    },
    children: [
      ...tree.persons.map((id) => ({ id, width: PERSON_W, height: PERSON_H })),
      ...tree.unions.map((u) => ({ id: u.id, width: UNION_SIZE, height: UNION_SIZE })),
    ],
    edges: tree.unions.flatMap((u) => [
      ...u.partners.map((p) => ({ id: `${p}->${u.id}`, sources: [p], targets: [u.id] })),
      ...u.children.map((c) => ({ id: `${u.id}->${c}`, sources: [u.id], targets: [c] })),
    ]),
  }
  const result = await elk.layout(graph)
  return new Map((result.children ?? []).map((n) => [n.id, { x: n.x ?? 0, y: n.y ?? 0 }]))
}
