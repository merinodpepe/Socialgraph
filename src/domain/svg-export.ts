/** Genera un SVG autocontenido a partir de la red ya proyectada a coordenadas de pantalla. */
import type { Point } from './geometry'

export interface SvgNode {
  x: number
  y: number
  size: number
  color: string
  label: string
  isMe: boolean
}

export interface SvgEdge {
  x1: number
  y1: number
  x2: number
  y2: number
  color: string
  size: number
  curved: boolean
}

export interface SvgScene {
  width: number
  height: number
  background: string
  foreground: string
  nodes: readonly SvgNode[]
  edges: readonly SvgEdge[]
  hulls: ReadonlyArray<{ color: string; points: readonly Point[] }>
  showLabels: boolean
}

export function escapeXml(text: string): string {
  return text.replace(
    /[<>&'"]/g,
    (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c] ?? c,
  )
}

const n = (v: number) => Math.round(v * 10) / 10

/** Curva cuadrática con el punto de control desplazado a un lado (como las aristas curvas de la vista). */
function curvePath(e: SvgEdge): string {
  const mx = (e.x1 + e.x2) / 2
  const my = (e.y1 + e.y2) / 2
  const dx = e.x2 - e.x1
  const dy = e.y2 - e.y1
  const cx = mx - dy * 0.25
  const cy = my + dx * 0.25
  return `M${n(e.x1)} ${n(e.y1)} Q${n(cx)} ${n(cy)} ${n(e.x2)} ${n(e.y2)}`
}

export function sceneToSvg(scene: SvgScene, hullPadding = 18): string {
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${scene.width}" height="${scene.height}" viewBox="0 0 ${scene.width} ${scene.height}" font-family="system-ui, sans-serif">`,
    `<rect width="100%" height="100%" fill="${scene.background}"/>`,
    '<g id="capsulas" stroke-linejoin="round" stroke-linecap="round">',
  ]
  for (const h of scene.hulls) {
    if (h.points.length === 0) continue
    const pts = h.points.map((p) => `${n(p.x)},${n(p.y)}`).join(' ')
    parts.push(
      `<polygon points="${pts}" fill="${h.color}" fill-opacity="0.1" stroke="${h.color}" stroke-opacity="0.1" stroke-width="${hullPadding * 2}"/>`,
    )
  }
  parts.push('</g>', '<g id="vinculos" fill="none">')
  for (const e of scene.edges) {
    const d = e.curved ? curvePath(e) : `M${n(e.x1)} ${n(e.y1)} L${n(e.x2)} ${n(e.y2)}`
    parts.push(`<path d="${d}" stroke="${e.color}" stroke-width="${n(e.size)}" stroke-opacity="0.8"/>`)
  }
  parts.push('</g>', '<g id="personas">')
  for (const node of scene.nodes) {
    const ring = node.isMe ? ` stroke="${scene.foreground}" stroke-width="${n(node.size * 0.22)}"` : ''
    parts.push(
      `<circle cx="${n(node.x)}" cy="${n(node.y)}" r="${n(node.size)}" fill="${node.color}"${ring}/>`,
    )
  }
  parts.push('</g>')
  if (scene.showLabels) {
    parts.push(`<g id="nombres" font-size="12" font-weight="500" fill="${scene.foreground}">`)
    for (const node of scene.nodes) {
      if (!node.label) continue
      parts.push(
        `<text x="${n(node.x + node.size + 3)}" y="${n(node.y + 4)}">${escapeXml(node.label)}</text>`,
      )
    }
    parts.push('</g>')
  }
  parts.push('</svg>')
  return parts.join('\n')
}
