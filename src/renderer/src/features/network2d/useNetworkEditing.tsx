import { createPerson, createTie } from '@domain/commands'
import { type EdgeAttrs, NETWORK_VIEW, type NetworkGraph, type NodeAttrs } from '@domain/graph-model'
import { undoableToast } from '@renderer/features/actions/actions'
import { useData } from '@renderer/store/data'
import { useSelection } from '@renderer/store/selection'
import { toast } from '@renderer/store/toasts'
import { type ReactNode, type RefObject, useEffect, useState } from 'react'
import type Sigma from 'sigma'
import { NewPersonDialog } from './NewPersonDialog'
import { savePositions } from './positions'

/**
 * Edición directa sobre el lienzo:
 * - arrastrar un nodo lo mueve y lo deja fijado;
 * - Mayús + arrastrar de un nodo a otro crea un vínculo;
 * - doble clic en el fondo crea una persona ahí;
 */
export function useNetworkEditing(
  sigmaRef: RefObject<Sigma<NodeAttrs, EdgeAttrs> | null>,
  graphRef: RefObject<NetworkGraph>,
): ReactNode {
  const [line, setLine] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null)
  const [newAt, setNewAt] = useState<{ x: number; y: number } | null>(null)

  useEffect(() => {
    const sigma = sigmaRef.current
    if (!sigma) return
    let drag: { node: string; moved: boolean } | null = null
    let connectFrom: string | null = null

    sigma.on('downNode', ({ node, event }) => {
      // Los círculos colapsados no se arrastran ni se conectan (no son personas).
      if (graphRef.current.getNodeAttribute(node, 'kind') !== 'person') return
      const original = event.original
      sigma.getCamera().disable()
      if ('shiftKey' in original && original.shiftKey) {
        connectFrom = node
        const d = sigma.graphToViewport(graphRef.current.getNodeAttributes(node))
        setLine({ x1: d.x, y1: d.y, x2: d.x, y2: d.y })
      } else {
        drag = { node, moved: false }
      }
    })

    sigma.on('moveBody', ({ event }) => {
      if (drag) {
        const pos = sigma.viewportToGraph(event)
        graphRef.current.mergeNodeAttributes(drag.node, { x: pos.x, y: pos.y })
        drag.moved = true
        event.preventSigmaDefault()
      } else if (connectFrom) {
        setLine((l) => l && { ...l, x2: event.x, y2: event.y })
        event.preventSigmaDefault()
      }
    })

    sigma.on('upNode', ({ node }) => {
      if (!connectFrom || node === connectFrom) return
      if (graphRef.current.getNodeAttribute(node, 'kind') !== 'person') return
      const { snapshot, run } = useData.getState()
      const { command, tieId } = createTie(snapshot, {
        a: connectFrom,
        b: node,
        type: 'amistad',
        closeness: 3,
      })
      void run(command).then((ok) => {
        if (!ok) return
        useSelection.getState().select({ kind: 'tie', id: tieId })
        undoableToast('Vínculo creado: ajusta el tipo y la cercanía a la derecha.')
      })
    })

    const finish = () => {
      if (drag?.moved) void savePositions(graphRef.current, [drag.node], { pinned: true })
      drag = null
      connectFrom = null
      setLine(null)
      sigma.getCamera().enable()
    }
    // Doble clic en el fondo (no en un nodo): nueva persona ahí, en vez del zoom por defecto.
    sigma.on('doubleClickStage', ({ event }) => {
      event.preventSigmaDefault()
      setNewAt(sigma.viewportToGraph(event))
    })

    const captor = sigma.getMouseCaptor()
    captor.on('mouseup', finish)
    return () => {
      captor.off('mouseup', finish)
    }
  }, [sigmaRef, graphRef])

  const overlay = (
    <>
      {line && (
        <svg className="pointer-events-none absolute inset-0 size-full" aria-hidden>
          <line
            x1={line.x1}
            y1={line.y1}
            x2={line.x2}
            y2={line.y2}
            stroke="var(--color-accent)"
            strokeWidth={2}
            strokeDasharray="6 4"
          />
        </svg>
      )}
      {newAt && (
        <NewPersonDialog
          onClose={() => setNewAt(null)}
          onCreate={async (name, circleId) => {
            const { run } = useData.getState()
            const { command, personId } = createPerson({
              name,
              circleIds: circleId ? [circleId] : [],
              position: { view: NETWORK_VIEW, ...newAt },
            })
            if (await run(command)) {
              useSelection.getState().select({ kind: 'person', id: personId })
              setNewAt(null)
              undoableToast(`${command.label}.`)
            }
          }}
        />
      )}
    </>
  )

  return overlay
}
