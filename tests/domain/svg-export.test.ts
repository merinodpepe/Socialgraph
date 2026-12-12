import { escapeXml, sceneToSvg } from '@domain/svg-export'
import { describe, expect, it } from 'vitest'

describe('sceneToSvg', () => {
  const svg = sceneToSvg({
    width: 200,
    height: 100,
    background: '#ffffff',
    foreground: '#111111',
    nodes: [
      { x: 10, y: 10, size: 5, color: '#ff0000', label: 'Ana & <Bea>', isMe: true },
      { x: 50, y: 50, size: 4, color: '#00ff00', label: 'Carlos', isMe: false },
    ],
    edges: [
      { x1: 10, y1: 10, x2: 50, y2: 50, color: '#888888', size: 2, curved: false },
      { x1: 10, y1: 10, x2: 50, y2: 50, color: '#ff69b4', size: 1, curved: true },
    ],
    hulls: [
      {
        color: '#0000ff',
        points: [
          { x: 0, y: 0 },
          { x: 10, y: 0 },
          { x: 5, y: 8 },
        ],
      },
    ],
    showLabels: true,
  })

  it('es un SVG con fondo, cápsulas, vínculos, personas y nombres', () => {
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"')).toBe(true)
    expect(svg).toContain('<rect width="100%" height="100%" fill="#ffffff"/>')
    expect(svg.match(/<polygon /g)).toHaveLength(1)
    expect(svg.match(/<path /g)).toHaveLength(2)
    expect(svg).toContain(' Q')
    expect(svg.match(/<circle /g)).toHaveLength(2)
    expect(svg).toContain('stroke="#111111"')
    expect(svg.trim().endsWith('</svg>')).toBe(true)
  })

  it('escapa los nombres', () => {
    expect(svg).toContain('Ana &amp; &lt;Bea&gt;')
    expect(escapeXml(`"'`)).toBe('&quot;&apos;')
  })

  it('sin nombres si están desactivados', () => {
    const plain = sceneToSvg({
      width: 1,
      height: 1,
      background: '#000000',
      foreground: '#ffffff',
      nodes: [{ x: 0, y: 0, size: 1, color: '#fff', label: 'X', isMe: false }],
      edges: [],
      hulls: [],
      showLabels: false,
    })
    expect(plain).not.toContain('<text')
  })
})
