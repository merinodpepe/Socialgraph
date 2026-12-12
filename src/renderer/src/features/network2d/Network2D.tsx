import { lerpColor } from '@domain/encoding'
import { buildNetworkGraph, type EdgeAttrs, type NetworkGraph, type NodeAttrs } from '@domain/graph-model'
import { useData } from '@renderer/store/data'
import { useExporter } from '@renderer/store/exporter'
import { useHighlight } from '@renderer/store/highlight'
import { effectiveFilters, useNetwork } from '@renderer/store/network'
import { useSelection } from '@renderer/store/selection'
import { useTheme } from '@renderer/store/theme'
import { useViewStore } from '@renderer/store/view'
import { createEdgeCurveProgram } from '@sigma/edge-curve'
import { createNodeBorderProgram } from '@sigma/node-border'
import { MultiUndirectedGraph } from 'graphology'
import { X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import Sigma from 'sigma'
import { EdgeRectangleProgram, NodeCircleProgram } from 'sigma/rendering'
import type { EdgeDisplayData, NodeDisplayData } from 'sigma/types'
import { buildScene, sceneSvg, svgToPng } from './exportImage'
import { HoverCard } from './HoverCard'
import { NetworkOverlay } from './NetworkOverlay'
import { useLayoutRunner } from './useLayoutRunner'
import { useNetworkEditing } from './useNetworkEditing'

function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#888888'
}

/** Vecinos directos de un nodo (para el modo enfoque). */
function neighborsOf(graph: NetworkGraph, node: string): Set<string> {
  return graph.hasNode(node) ? new Set(graph.neighbors(node)) : new Set()
}

export function Network2D() {
  const containerRef = useRef<HTMLDivElement>(null)
  const sigmaRef = useRef<Sigma<NodeAttrs, EdgeAttrs> | null>(null)
  const graphRef = useRef<NetworkGraph>(new MultiUndirectedGraph())
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null)
  // La instancia también como estado: los hijos (la capa inferior) necesitan re-renderizar cuando exista.
  const [sigmaInstance, setSigmaInstance] = useState<Sigma<NodeAttrs, EdgeAttrs> | null>(null)

  const snapshot = useData((s) => s.snapshot)
  const network = useNetwork()
  const filters = useMemo(() => effectiveFilters(network, snapshot.circles), [network, snapshot.circles])
  const graph = useMemo(() => buildNetworkGraph(snapshot, filters), [snapshot, filters])
  const selection = useSelection((s) => s.selection)
  const hoveredPersonId = useSelection((s) => s.hoveredPersonId)
  const focusRequest = useSelection((s) => s.focusRequest)
  const theme = useTheme((s) => s.resolved)
  const highlight = useHighlight((s) => s.highlight)
  const presentation = useViewStore((s) => s.presentation)

  // Estado que leen los reducers de Sigma (se leen en cada frame, sin recrear Sigma).
  const renderState = useRef({
    focusId: null as string | null,
    neighbors: new Set<string>(),
    selectedTieId: null as string | null,
    showLabels: true,
    /** En modo presentación todas las aristas van curvas (más limpio para exportar). */
    curvedAll: false,
    /** Resaltado del análisis (si no hay nadie enfocado). */
    highlight: null as ReadonlySet<string> | null,
    highlightPath: null as ReadonlySet<string> | null,
    bg: '#000000',
    fg: '#ffffff',
  })

  // Crear Sigma una sola vez.
  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const fg = cssVar('--color-fg')
    renderState.current.bg = cssVar('--color-bg')
    renderState.current.fg = fg
    const sigma = new Sigma<NodeAttrs, EdgeAttrs>(graphRef.current, container, {
      allowInvalidContainer: true,
      enableEdgeEvents: true,
      renderEdgeLabels: false,
      zIndex: true,
      labelColor: { color: fg },
      labelFont: 'system-ui, sans-serif',
      labelSize: 12,
      labelWeight: '500',
      labelDensity: 0.9,
      labelGridCellSize: 70,
      labelRenderedSizeThreshold: 5,
      stagePadding: 40,
      defaultEdgeType: 'line',
      nodeProgramClasses: {
        circle: NodeCircleProgram,
        me: createNodeBorderProgram<NodeAttrs, EdgeAttrs>({
          borders: [
            { size: { value: 0.22 }, color: { attribute: 'borderColor' } },
            { size: { fill: true }, color: { attribute: 'color' } },
          ],
        }),
      },
      edgeProgramClasses: {
        line: EdgeRectangleProgram,
        curved: createEdgeCurveProgram<NodeAttrs, EdgeAttrs>(),
      },
      nodeReducer: (node, data) => {
        const st = renderState.current
        const res: Partial<NodeDisplayData> & { borderColor?: string } = {
          ...data,
          type: data.isMe ? 'me' : 'circle',
          borderColor: st.fg,
        }
        if (st.focusId) {
          if (node === st.focusId) Object.assign(res, { highlighted: true, forceLabel: true, zIndex: 2 })
          else if (st.neighbors.has(node)) Object.assign(res, { forceLabel: true, zIndex: 1 })
          else Object.assign(res, { color: lerpColor(String(data.color), st.bg, 0.82), label: '', zIndex: 0 })
        } else if (st.highlight) {
          if (st.highlight.has(node)) Object.assign(res, { forceLabel: true, zIndex: 1, highlighted: true })
          else Object.assign(res, { color: lerpColor(String(data.color), st.bg, 0.82), label: '', zIndex: 0 })
        }
        if (!st.showLabels && !res.forceLabel) res.label = ''
        return res
      },
      edgeReducer: (edge, data) => {
        const st = renderState.current
        const res: Partial<EdgeDisplayData> = {
          ...data,
          type: data.curved || st.curvedAll ? 'curved' : 'line',
        }
        if (edge === st.selectedTieId) {
          res.size = Number(data.size) + 3
          res.zIndex = 2
        } else if (st.focusId) {
          const g = graphRef.current
          const incident = g.hasEdge(edge) && g.extremities(edge).includes(st.focusId)
          if (!incident) res.hidden = true
          else res.zIndex = 1
        } else if (st.highlight) {
          const g = graphRef.current
          const [s, t] = g.hasEdge(edge) ? g.extremities(edge) : ['', '']
          const inside = st.highlightPath
            ? st.highlightPath.has(`${s}>${t}`) || st.highlightPath.has(`${t}>${s}`)
            : st.highlight.has(s) && st.highlight.has(t)
          if (!inside) res.hidden = true
          else Object.assign(res, { zIndex: 1, size: Number(data.size) + (st.highlightPath ? 2 : 0) })
        }
        return res
      },
    })
    sigmaRef.current = sigma
    setSigmaInstance(sigma)

    sigma.on('enterNode', ({ node, event }) => {
      if (graphRef.current.getNodeAttribute(node, 'kind') === 'person') useSelection.getState().hover(node)
      setHover({ id: node, x: event.x, y: event.y })
    })
    sigma.on('leaveNode', () => {
      useSelection.getState().hover(null)
      setHover(null)
    })
    sigma.on('clickNode', ({ node }) => {
      const attrs = graphRef.current.getNodeAttributes(node)
      // Clic en un círculo colapsado: se expande.
      if (attrs.kind === 'circle' && attrs.primaryCircleId)
        useNetwork.getState().toggleCollapse(attrs.primaryCircleId)
      else useSelection.getState().select({ kind: 'person', id: node })
    })
    sigma.on('clickEdge', ({ edge }) => {
      const tieId = graphRef.current.getEdgeAttribute(edge, 'tieId')
      if (tieId) useSelection.getState().select({ kind: 'tie', id: tieId })
    })
    sigma.on('clickStage', () => useSelection.getState().select(null))

    return () => {
      sigma.kill()
      sigmaRef.current = null
      setSigmaInstance(null)
    }
  }, [])

  // Después de crear Sigma: los efectos se ejecutan en orden de declaración.
  const editingOverlay = useNetworkEditing(sigmaRef, graphRef)
  const { stop: stopLayout } = useLayoutRunner(sigmaRef, graphRef)

  // Cambian los datos o los filtros → nuevo grafo. La caja de coordenadas se fija en la primera
  // carga para que mover un nodo del borde no reescale (y "salte") toda la vista.
  useEffect(() => {
    const sigma = sigmaRef.current
    if (!sigma) return
    stopLayout()
    const hadNodes = graphRef.current.order > 0
    graphRef.current = graph
    sigma.setGraph(graph)
    if (!hadNodes && graph.order > 0) sigma.setCustomBBox(sigma.getBBox())
  }, [graph, stopLayout])

  // Enfoque: la persona seleccionada (o, si no hay, la que está bajo el ratón) y sus vecinos.
  useEffect(() => {
    const st = renderState.current
    const focusId = selection?.kind === 'person' ? selection.id : hoveredPersonId
    st.focusId = focusId && graph.hasNode(focusId) ? focusId : null
    st.neighbors = st.focusId ? neighborsOf(graph, st.focusId) : new Set()
    st.selectedTieId = selection?.kind === 'tie' ? selection.id : null
    st.showLabels = network.showLabels
    st.highlight = highlight ? new Set(highlight.personIds) : null
    st.highlightPath = highlight?.path
      ? new Set(highlight.path.slice(1).map((id, i) => `${highlight.path?.[i]}>${id}`))
      : null
    sigmaRef.current?.refresh({ skipIndexation: true })
  }, [selection, hoveredPersonId, graph, network.showLabels, highlight])

  // Cambio de tema o de modo presentación: colores de etiquetas, anillo de "yo" y atenuado.
  useEffect(() => {
    renderState.current.curvedAll = presentation
    // Se espera un frame para leer las variables CSS ya con el tema nuevo aplicado.
    const id = requestAnimationFrame(() => {
      const sigma = sigmaRef.current
      if (!sigma || document.documentElement.dataset.theme !== theme) return
      renderState.current.fg = cssVar('--color-fg')
      renderState.current.bg = cssVar('--color-bg')
      sigma.setSetting('labelColor', { color: renderState.current.fg })
      sigma.refresh({ skipIndexation: true })
    })
    return () => cancelAnimationFrame(id)
  }, [theme, presentation])

  // Mientras la vista Red está abierta, ella es quien exporta la imagen (lo que se ve ahora).
  useEffect(() => {
    if (!sigmaInstance) return
    useExporter.getState().register(async (format) => {
      const { showLabels, showHulls } = useNetwork.getState()
      const curvedAll = useViewStore.getState().presentation
      const scene = buildScene(sigmaInstance, graphRef.current, { showLabels, showHulls, curvedAll })
      const svg = sceneSvg(scene)
      const date = new Date().toISOString().slice(0, 10)
      if (format === 'svg') {
        return window.api.saveFile(new TextEncoder().encode(svg), `red-${date}.svg`, {
          name: 'Imagen SVG',
          extensions: ['svg'],
        })
      }
      const png = await svgToPng(svg, scene.width, scene.height)
      return window.api.saveFile(png, `red-${date}.png`, { name: 'Imagen PNG', extensions: ['png'] })
    })
    return () => useExporter.getState().register(null)
  }, [sigmaInstance])

  // Peticiones de cámara (buscador, lista de vínculos, círculos).
  useEffect(() => {
    const sigma = sigmaRef.current
    if (!sigma || !focusRequest) return
    const { target } = focusRequest
    const ids =
      target.kind === 'person'
        ? [target.id]
        : graph.filterNodes((_, attrs) => attrs.circleIds.includes(target.id))
    const points = ids.map((id) => sigma.getNodeDisplayData(id)).filter((d) => d !== undefined)
    if (points.length === 0) return
    const x = points.reduce((sum, p) => sum + p.x, 0) / points.length
    const y = points.reduce((sum, p) => sum + p.y, 0) / points.length
    void sigma.getCamera().animate({ x, y, ratio: target.kind === 'person' ? 0.45 : 0.7 }, { duration: 500 })
  }, [focusRequest, graph])

  return (
    <div className="absolute inset-0">
      <NetworkOverlay sigma={sigmaInstance} graphRef={graphRef} />
      <div ref={containerRef} className="absolute inset-0" data-testid="network-canvas" />
      {editingOverlay}
      {highlight && (
        <div className="absolute top-3 left-3 z-10 flex items-center gap-2 rounded-lg border border-accent/60 bg-surface/95 py-1 pr-1 pl-3 text-sm shadow">
          <span className="size-2 rounded-full bg-accent" aria-hidden />
          Resaltado: {highlight.label}
          <button
            type="button"
            aria-label="Quitar resaltado"
            className="rounded p-1 text-muted hover:bg-surface-2 hover:text-fg"
            onClick={() => useHighlight.getState().clear()}
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}
      {hover && graph.hasNode(hover.id) && (
        <HoverCard nodeId={hover.id} attrs={graph.getNodeAttributes(hover.id)} x={hover.x} y={hover.y} />
      )}
    </div>
  )
}
