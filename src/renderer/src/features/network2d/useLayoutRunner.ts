import type { EdgeAttrs, NetworkGraph, NodeAttrs } from '@domain/graph-model'
import { circlesLayout, type Positions, ringsLayout, scatterLayout } from '@domain/layouts'
import { useData } from '@renderer/store/data'
import { BURST_MS, type Physics, useLayout } from '@renderer/store/layout'
import { toast } from '@renderer/store/toasts'
import FA2Layout from 'graphology-layout-forceatlas2/worker'
import noverlap from 'graphology-layout-noverlap'
import { type RefObject, useCallback, useEffect, useRef } from 'react'
import type Sigma from 'sigma'
import { animateNodes } from 'sigma/utils'
import { savePositions } from './positions'

const ANIMATION_MS = 700

const LABELS = {
  rings: 'Reorganizar: anillos de cercanía',
  circles: 'Reorganizar: por círculos',
  scatter: 'Dispersar',
  noverlap: 'Separar solapados',
  organic: 'Reorganizar: orgánico',
} as const

/** Más cercanía = más atracción. Los vínculos sin valorar cuentan como cercanía 1. */
const edgeWeight = (_edge: string, attrs: EdgeAttrs) => Math.max(0.2, (attrs.closeness ?? 1) + 5) / 5

function createFa2(graph: NetworkGraph, p: Physics): FA2Layout<NodeAttrs, EdgeAttrs> {
  return new FA2Layout<NodeAttrs, EdgeAttrs>(graph, {
    settings: {
      scalingRatio: p.repulsion,
      gravity: p.gravity,
      edgeWeightInfluence: p.attraction,
      slowDown: 4,
      barnesHutOptimize: true,
    },
    getEdgeWeight: edgeWeight,
  })
}

/** Ajusta la cámara a todo el grafo (vuelve a calcular la caja de coordenadas). */
export function fitView(sigma: Sigma<NodeAttrs, EdgeAttrs>): void {
  sigma.setCustomBBox(null)
  sigma.refresh()
  sigma.setCustomBBox(sigma.getBBox())
  void sigma.getCamera().animatedReset({ duration: 400 })
}

/**
 * Ejecuta en la vista Red las acciones de layout que pide la barra.
 * Devuelve `stop` para detener el orgánico sin guardar (p. ej. antes de reconstruir el grafo).
 */
export function useLayoutRunner(
  sigmaRef: RefObject<Sigma<NodeAttrs, EdgeAttrs> | null>,
  graphRef: RefObject<NetworkGraph>,
): { stop: () => void } {
  const fa2Ref = useRef<FA2Layout<NodeAttrs, EdgeAttrs> | null>(null)
  const request = useLayout((s) => s.request)
  const physics = useLayout((s) => s.physics)

  const stopOrganic = useCallback(
    (save: boolean) => {
      const fa2 = fa2Ref.current
      if (!fa2) return
      fa2.kill()
      fa2Ref.current = null
      useLayout.getState().setOrganicRunning(false)
      if (!save) return
      const sigma = sigmaRef.current
      if (sigma) fitView(sigma)
      void savePositions(graphRef.current, graphRef.current.nodes(), { label: LABELS.organic })
    },
    [graphRef, sigmaRef],
  )

  useEffect(() => {
    const sigma = sigmaRef.current
    if (!sigma || !request) return
    const g = graphRef.current
    const circleOrder = new Map(useData.getState().snapshot.circles.map((c) => [c.id, c.sort]))

    const apply = (positions: Positions, label: string) => {
      const targets: Record<string, { x: number; y: number }> = {}
      for (const [id, p] of positions) targets[id] = p
      animateNodes(g, targets, { duration: ANIMATION_MS, easing: 'quadraticInOut' }, () => {
        fitView(sigma)
        void savePositions(g, [...positions.keys()], { pinned: false, label })
      })
    }

    switch (request.action) {
      case 'rings': {
        const { positions, guides } = ringsLayout(g, circleOrder)
        apply(positions, LABELS.rings)
        useLayout.getState().setRingGuides(guides)
        break
      }
      case 'circles':
        apply(circlesLayout(g, circleOrder), LABELS.circles)
        break
      case 'scatter':
        apply(scatterLayout(g), LABELS.scatter)
        break
      case 'noverlap':
        apply(
          new Map(Object.entries(noverlap(g, { maxIterations: 300, settings: { margin: 6, ratio: 1.2 } }))),
          LABELS.noverlap,
        )
        break
      case 'unpin': {
        const pinned = g.filterNodes((_, a) => a.fixed)
        if (pinned.length === 0) {
          toast('No hay nodos fijados.')
          break
        }
        for (const id of pinned) g.setNodeAttribute(id, 'fixed', false)
        void savePositions(g, pinned, { pinned: false, label: `Desfijar ${pinned.length} nodos` })
        break
      }
      case 'fit':
        fitView(sigma)
        break
      case 'organic-start':
      case 'organic-burst':
        if (!fa2Ref.current) {
          fa2Ref.current = createFa2(g, useLayout.getState().physics)
          fa2Ref.current.start()
          useLayout.getState().setOrganicRunning(true)
        }
        if (request.action === 'organic-burst') setTimeout(() => stopOrganic(true), BURST_MS)
        break
      case 'organic-stop':
        stopOrganic(true)
        break
    }
  }, [request, sigmaRef, graphRef, stopOrganic])

  // Cambiar la física con el orgánico en marcha lo reinicia con los nuevos valores.
  useEffect(() => {
    if (!fa2Ref.current) return
    fa2Ref.current.kill()
    fa2Ref.current = createFa2(graphRef.current, physics)
    fa2Ref.current.start()
  }, [physics, graphRef])

  useEffect(() => () => stopOrganic(false), [stopOrganic])

  return { stop: useCallback(() => stopOrganic(false), [stopOrganic]) }
}
