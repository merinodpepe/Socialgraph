import type { EdgeAttrs, NetworkGraph, NodeAttrs } from '@domain/graph-model'
import { useHighlight } from '@renderer/store/highlight'
import { useLayout } from '@renderer/store/layout'
import { useNetwork } from '@renderer/store/network'
import { useSelection } from '@renderer/store/selection'
import { type RefObject, useEffect, useRef } from 'react'
import type Sigma from 'sigma'
import { type CircleHull, circleHulls } from './hulls'

/** Margen de la cápsula alrededor de los nodos, en píxeles. */
export const HULL_PADDING = 18

function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#888888'
}

/**
 * Capa dibujada por debajo de los nodos: cápsulas de cada círculo principal y guías de los
 * anillos de cercanía. Se repinta cada vez que Sigma pinta (zoom, arrastre, cambios).
 */
export function NetworkOverlay({
  sigma,
  graphRef,
}: {
  sigma: Sigma<NodeAttrs, EdgeAttrs> | null
  graphRef: RefObject<NetworkGraph>
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const showHulls = useNetwork((s) => s.showHulls)
  const ringGuides = useLayout((s) => s.ringGuides)
  // Con alguien enfocado solo se dibuja la cápsula de su círculo (si no, tapan la vista al acercarse).
  const selection = useSelection((s) => s.selection)
  const hovered = useSelection((s) => s.hoveredPersonId)
  const focusId = selection?.kind === 'person' ? selection.id : hovered
  const highlighting = useHighlight((s) => s.highlight !== null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!sigma || !canvas) return

    // Envolventes en coordenadas del grafo: solo se recalculan si cambia el grafo o se mueve un nodo.
    let hulls: CircleHull[] | null = null
    let watched: NetworkGraph | null = null
    const invalidate = () => {
      hulls = null
    }
    const watch = (graph: NetworkGraph) => {
      if (graph === watched) return
      watched?.off('nodeAttributesUpdated', invalidate)
      watched?.off('eachNodeAttributesUpdated', invalidate)
      graph.on('nodeAttributesUpdated', invalidate)
      graph.on('eachNodeAttributesUpdated', invalidate)
      watched = graph
      hulls = null
    }

    const draw = () => {
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      const { width, height } = sigma.getDimensions()
      const ratio = window.devicePixelRatio || 1
      if (canvas.width !== width * ratio || canvas.height !== height * ratio) {
        canvas.width = width * ratio
        canvas.height = height * ratio
        canvas.style.width = `${width}px`
        canvas.style.height = `${height}px`
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      ctx.clearRect(0, 0, width, height)
      const graph = graphRef.current

      if (ringGuides) {
        const me = graph.findNode((_, a) => a.isMe)
        const origin = me ? graph.getNodeAttributes(me) : { x: 0, y: 0 }
        const center = sigma.graphToViewport(origin)
        ctx.strokeStyle = cssVar('--color-border')
        ctx.fillStyle = cssVar('--color-muted')
        ctx.font = '11px system-ui, sans-serif'
        ctx.lineWidth = 1
        for (const guide of ringGuides) {
          const edge = sigma.graphToViewport({ x: origin.x + guide.radius, y: origin.y })
          const r = Math.hypot(edge.x - center.x, edge.y - center.y)
          ctx.setLineDash([4, 6])
          ctx.beginPath()
          ctx.arc(center.x, center.y, r, 0, 2 * Math.PI)
          ctx.stroke()
          ctx.setLineDash([])
          ctx.fillText(guide.label, center.x + 4, center.y - r - 4)
        }
      }

      if (showHulls && !highlighting) {
        ctx.lineJoin = 'round'
        ctx.lineCap = 'round'
        const focusCircle =
          focusId && graph.hasNode(focusId) ? graph.getNodeAttribute(focusId, 'primaryCircleId') : null
        watch(graph)
        if (!hulls) hulls = circleHulls(graph)
        for (const hull of hulls) {
          const { circleId, color } = hull
          const points = hull.points.map((p) => sigma.graphToViewport(p))
          if (focusId && circleId !== focusCircle) continue
          const first = points[0]
          if (!first) continue
          // Truco clásico: un trazo muy grueso con uniones redondeadas "infla" el polígono.
          ctx.beginPath()
          ctx.moveTo(first.x, first.y)
          for (const p of points.slice(1)) ctx.lineTo(p.x, p.y)
          ctx.closePath()
          ctx.globalAlpha = 0.1
          ctx.fillStyle = color
          ctx.strokeStyle = color
          ctx.lineWidth = HULL_PADDING * 2
          ctx.stroke()
          ctx.fill()
          ctx.globalAlpha = 1
        }
      }
    }

    sigma.on('afterRender', draw)
    draw()
    return () => {
      sigma.off('afterRender', draw)
      watched?.off('nodeAttributesUpdated', invalidate)
      watched?.off('eachNodeAttributesUpdated', invalidate)
    }
  }, [sigma, graphRef, showHulls, ringGuides, focusId, highlighting])

  return <canvas ref={canvasRef} className="pointer-events-none absolute inset-0" aria-hidden />
}
