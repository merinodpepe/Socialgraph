import type { EdgeAttrs, NetworkGraph, NodeAttrs } from '@domain/graph-model'
import { type SvgScene, sceneToSvg } from '@domain/svg-export'
import type Sigma from 'sigma'
import { circleHulls } from './hulls'
import { HULL_PADDING } from './NetworkOverlay'

/** Escala del PNG respecto a lo que se ve en pantalla (nítido para imprimir). */
export const PNG_SCALE = 3

function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#888888'
}

/** Lo que se ve ahora mismo en la vista Red, en coordenadas de pantalla. */
export function buildScene(
  sigma: Sigma<NodeAttrs, EdgeAttrs>,
  graph: NetworkGraph,
  options: { showLabels: boolean; showHulls: boolean; curvedAll: boolean },
): SvgScene {
  const { width, height } = sigma.getDimensions()
  const project = (a: { x: number; y: number }) => sigma.graphToViewport(a)
  return {
    width,
    height,
    background: cssVar('--color-bg'),
    foreground: cssVar('--color-fg'),
    showLabels: options.showLabels,
    hulls: options.showHulls
      ? circleHulls(graph).map((h) => ({ color: h.color, points: h.points.map(project) }))
      : [],
    nodes: graph.mapNodes((_, a) => {
      const p = project(a)
      return { x: p.x, y: p.y, size: sigma.scaleSize(a.size), color: a.color, label: a.label, isMe: a.isMe }
    }),
    edges: graph.mapEdges((_, a, source, target) => {
      const s = project(graph.getNodeAttributes(source))
      const t = project(graph.getNodeAttributes(target))
      return {
        x1: s.x,
        y1: s.y,
        x2: t.x,
        y2: t.y,
        color: a.color,
        size: sigma.scaleSize(a.size),
        curved: a.curved || options.curvedAll,
      }
    }),
  }
}

export function sceneSvg(scene: SvgScene): string {
  return sceneToSvg(scene, HULL_PADDING)
}

/** Rasteriza el SVG a PNG a PNG_SCALE veces el tamaño de pantalla. */
export async function svgToPng(svg: string, width: number, height: number): Promise<Uint8Array> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = width * PNG_SCALE
    canvas.height = height * PNG_SCALE
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('No se pudo crear el lienzo para exportar')
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (!blob) throw new Error('No se pudo generar el PNG')
    return new Uint8Array(await blob.arrayBuffer())
  } finally {
    URL.revokeObjectURL(url)
  }
}
