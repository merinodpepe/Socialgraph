import { lerpColor } from '@domain/encoding'
import { buildNetworkGraph, type EdgeAttrs, type NodeAttrs } from '@domain/graph-model'
import { useData } from '@renderer/store/data'
import { useExporter } from '@renderer/store/exporter'
import { effectiveFilters, useNetwork } from '@renderer/store/network'
import { useSelection } from '@renderer/store/selection'
import { useTheme } from '@renderer/store/theme'
import { Button } from '@renderer/ui/Button'
import ForceGraph3D, { type ForceGraph3DInstance, type LinkObject, type NodeObject } from '3d-force-graph'
import { Maximize, Pause, RotateCw } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Group } from 'three'
import SpriteText from 'three-spritetext'
import { Legend } from '../network2d/Legend'

function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#888888'
}

/** Altura del texto de los nombres, en unidades de la escena. */
const LABEL_HEIGHT = 7

const endpointId = (end: LinkObject['source']) =>
  typeof end === 'object' && end !== null ? String(end.id) : String(end)

/**
 * Vista 3D: el mismo grafo que la vista Red (mismos filtros, colores y selección),
 * colocado en tres dimensiones por su propia simulación de fuerzas.
 */
export function Network3D() {
  const containerRef = useRef<HTMLDivElement>(null)
  const fgRef = useRef<ForceGraph3DInstance | null>(null)
  const [rotating, setRotating] = useState(false)

  const snapshot = useData((s) => s.snapshot)
  const network = useNetwork()
  const filters = useMemo(() => effectiveFilters(network, snapshot.circles), [network, snapshot.circles])
  const graph = useMemo(() => buildNetworkGraph(snapshot, filters), [snapshot, filters])
  const selection = useSelection((s) => s.selection)
  const hovered = useSelection((s) => s.hoveredPersonId)
  const theme = useTheme((s) => s.resolved)

  // Datos que leen los accesores de 3d-force-graph (por id de nodo y por objeto enlace).
  const state = useRef({
    nodes: new Map<string, NodeAttrs>(),
    links: new WeakMap<object, EdgeAttrs>(),
    focusId: null as string | null,
    neighbors: new Set<string>(),
    selectedTieId: null as string | null,
    showLabels: true,
    bg: '#000000',
    fg: '#ffffff',
  })

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const st = state.current
    st.bg = cssVar('--color-bg')
    st.fg = cssVar('--color-fg')
    const nodeOf = (n: NodeObject) => st.nodes.get(String(n.id))
    const dimmed = (id: string) => st.focusId !== null && id !== st.focusId && !st.neighbors.has(id)

    const fg = new ForceGraph3D(el, {
      controlType: 'orbit',
      rendererConfig: { preserveDrawingBuffer: true, antialias: true },
    })
      .backgroundColor(st.bg)
      .showNavInfo(false)
      .nodeRelSize(1)
      .nodeVal((n) => (nodeOf(n)?.size ?? 6) ** 3)
      .nodeColor((n) => {
        const a = nodeOf(n)
        if (!a) return '#999999'
        return dimmed(String(n.id)) ? lerpColor(a.color, st.bg, 0.8) : a.color
      })
      .nodeOpacity(0.95)
      .nodeLabel(() => '')
      .nodeThreeObjectExtend(true)
      .nodeThreeObject((n) => {
        const a = nodeOf(n)
        // Sin nombre: un grupo vacío (se mantiene la esfera por defecto).
        if (!a || !st.showLabels || dimmed(String(n.id))) return new Group()
        const sprite = new SpriteText(a.label, LABEL_HEIGHT, st.fg)
        sprite.fontFace = 'system-ui, sans-serif'
        sprite.fontWeight = '600'
        // Fondo translúcido para que el nombre se lea encima de vínculos y otros nodos.
        sprite.backgroundColor = `${st.bg}b3`
        sprite.padding = 1.5
        sprite.borderRadius = 2
        sprite.position.y = a.size + LABEL_HEIGHT
        return sprite
      })
      .linkColor((l) => {
        const a = st.links.get(l)
        if (!a) return '#888888'
        const touches =
          st.focusId === null || [endpointId(l.source), endpointId(l.target)].includes(st.focusId)
        return touches ? a.color : lerpColor(a.color, st.bg, 0.9)
      })
      .linkWidth((l) => {
        const a = st.links.get(l)
        if (!a) return 0.5
        return a.tieId && a.tieId === st.selectedTieId ? a.size + 2 : a.size * 0.6
      })
      .linkOpacity(0.7)
      .linkCurvature((l) => (st.links.get(l)?.curved ? 0.25 : 0))
      .onNodeHover((n) => {
        el.style.cursor = n ? 'pointer' : 'default'
        const a = n ? nodeOf(n) : undefined
        useSelection.getState().hover(a?.kind === 'person' ? String(n?.id) : null)
      })
      .onNodeClick((n) => {
        const a = nodeOf(n)
        if (!a) return
        if (a.kind === 'circle' && a.primaryCircleId) useNetwork.getState().toggleCollapse(a.primaryCircleId)
        else useSelection.getState().select({ kind: 'person', id: String(n.id) })
        // Acercar la cámara a la persona.
        const { x = 0, y = 0, z = 0 } = n
        const d = 120
        const ratio = 1 + d / Math.max(1, Math.hypot(x, y, z))
        fg.cameraPosition({ x: x * ratio, y: y * ratio, z: z * ratio }, { x, y, z }, 900)
      })
      .onLinkClick((l) => {
        const a = st.links.get(l)
        if (a?.tieId) useSelection.getState().select({ kind: 'tie', id: a.tieId })
      })
      .onBackgroundClick(() => useSelection.getState().select(null))
    fgRef.current = fg

    const resize = new ResizeObserver(() => fg.width(el.clientWidth).height(el.clientHeight))
    resize.observe(el)

    useExporter.getState().register(async (format) => {
      if (format === 'svg')
        throw new Error('La vista 3D solo se exporta en PNG (el SVG es para la vista Red).')
      const renderer = fg.renderer()
      renderer.render(fg.scene(), fg.camera())
      const blob = await new Promise<Blob | null>((resolve) =>
        renderer.domElement.toBlob(resolve, 'image/png'),
      )
      if (!blob) throw new Error('No se pudo generar el PNG')
      const date = new Date().toISOString().slice(0, 10)
      return window.api.saveFile(new Uint8Array(await blob.arrayBuffer()), `red-3d-${date}.png`, {
        name: 'Imagen PNG',
        extensions: ['png'],
      })
    })

    return () => {
      useExporter.getState().register(null)
      resize.disconnect()
      fg._destructor()
      fgRef.current = null
      el.replaceChildren()
    }
  }, [])

  // Datos: mismos nodos y vínculos que la vista Red; la posición 2D sirve de punto de partida.
  useEffect(() => {
    const fg = fgRef.current
    if (!fg) return
    const st = state.current
    st.nodes = new Map(graph.mapNodes((id, a) => [id, a]))
    st.links = new WeakMap()
    const scale = 0.5
    const nodes: NodeObject[] = graph.mapNodes((id, a) => ({ id, x: a.x * scale, y: -a.y * scale, z: 0 }))
    const links: LinkObject[] = graph.mapEdges((_, a, source, target) => {
      const link: LinkObject = { source, target }
      st.links.set(link, a)
      return link
    })
    fg.graphData({ nodes, links })
  }, [graph])

  // Enfoque (seleccionado o bajo el ratón) y nombres.
  useEffect(() => {
    const fg = fgRef.current
    if (!fg) return
    const st = state.current
    const focus = selection?.kind === 'person' ? selection.id : hovered
    st.focusId = focus && graph.hasNode(focus) ? focus : null
    st.neighbors = st.focusId ? new Set(graph.neighbors(st.focusId)) : new Set()
    st.selectedTieId = selection?.kind === 'tie' ? selection.id : null
    st.showLabels = network.showLabels
    // Reasignar los accesores obliga a 3d-force-graph a repintar con el estado nuevo.
    fg.nodeColor(fg.nodeColor())
      .linkColor(fg.linkColor())
      .linkWidth(fg.linkWidth())
      .nodeThreeObject(fg.nodeThreeObject())
  }, [selection, hovered, graph, network.showLabels])

  // Tema: fondo y color de los nombres.
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const fg = fgRef.current
      if (!fg || document.documentElement.dataset.theme !== theme) return
      state.current.bg = cssVar('--color-bg')
      state.current.fg = cssVar('--color-fg')
      fg.backgroundColor(state.current.bg).nodeThreeObject(fg.nodeThreeObject()).nodeColor(fg.nodeColor())
    })
    return () => cancelAnimationFrame(id)
  }, [theme])

  // Rotación automática.
  useEffect(() => {
    const controls = fgRef.current?.controls()
    if (controls && 'autoRotate' in controls) {
      Object.assign(controls, { autoRotate: rotating, autoRotateSpeed: 1.2 })
    }
  }, [rotating])

  return (
    <div className="absolute inset-0">
      <div ref={containerRef} className="absolute inset-0" data-testid="network-3d" />
      <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5 rounded-lg border border-border bg-surface/95 p-1.5 shadow">
        <Button
          size="sm"
          variant={rotating ? 'primary' : 'ghost'}
          aria-pressed={rotating}
          onClick={() => setRotating((r) => !r)}
        >
          {rotating ? <Pause className="size-3.5" /> : <RotateCw className="size-3.5" />} Rotación
        </Button>
        <Button size="sm" variant="ghost" onClick={() => fgRef.current?.zoomToFit(600, 40)}>
          <Maximize className="size-3.5" /> Encuadrar
        </Button>
        <Button
          size="sm"
          variant={network.showLabels ? 'secondary' : 'ghost'}
          aria-pressed={network.showLabels}
          onClick={() => network.setShowLabels(!network.showLabels)}
        >
          Nombres
        </Button>
      </div>
      <p className="pointer-events-none absolute top-3 left-3 rounded-md bg-surface/90 px-3 py-1.5 text-muted text-xs shadow">
        Arrastra para girar · rueda para acercar · clic en alguien para ver su ficha
      </p>
      <Legend />
    </div>
  )
}
