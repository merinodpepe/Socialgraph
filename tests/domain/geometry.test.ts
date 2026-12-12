import { convexHull } from '@domain/geometry'
import { describe, expect, it } from 'vitest'

describe('convexHull', () => {
  it('descarta los puntos interiores', () => {
    const hull = convexHull([
      { x: 0, y: 0 },
      { x: 2, y: 0 },
      { x: 2, y: 2 },
      { x: 0, y: 2 },
      { x: 1, y: 1 },
      { x: 1, y: 0 },
    ])
    expect(hull).toHaveLength(4)
    expect(hull).not.toContainEqual({ x: 1, y: 1 })
    expect(hull).not.toContainEqual({ x: 1, y: 0 })
  })
  it('con uno o dos puntos los devuelve tal cual', () => {
    expect(convexHull([{ x: 3, y: 4 }])).toEqual([{ x: 3, y: 4 }])
    expect(convexHull([])).toEqual([])
  })
})
