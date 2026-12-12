import { moveNodes } from '@domain/commands'
import { NETWORK_VIEW, type NetworkGraph } from '@domain/graph-model'
import { useData } from '@renderer/store/data'

/**
 * Guarda las posiciones actuales de unos nodos (tras arrastrar o tras un layout) como un solo
 * paso deshacible. Los círculos colapsados no son personas y no se guardan.
 */
export async function savePositions(
  graph: NetworkGraph,
  ids: readonly string[],
  options: { pinned?: boolean; label?: string } = {},
): Promise<void> {
  const personIds = ids.filter((id) => graph.getNodeAttribute(id, 'kind') === 'person')
  if (personIds.length === 0) return
  const { snapshot, run } = useData.getState()
  const command = moveNodes(
    snapshot,
    NETWORK_VIEW,
    personIds.map((id) => ({
      personId: id,
      x: graph.getNodeAttribute(id, 'x'),
      y: graph.getNodeAttribute(id, 'y'),
      pinned: options.pinned,
    })),
  )
  await run(options.label ? { ...command, label: options.label } : command)
}
