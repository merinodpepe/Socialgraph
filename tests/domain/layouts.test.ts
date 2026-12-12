import { buildNetworkGraph, type ViewFilters } from '@domain/graph-model'
import { circlesLayout, RING_STEP, ringsLayout, scatterLayout } from '@domain/layouts'
import { applyOps } from '@shared/ops'
import { emptySnapshot, type Op, TIE_TYPES } from '@shared/schema'
import { describe, expect, it } from 'vitest'
import { circle, membership, person, tie } from '../fixtures'

const filters: ViewFilters = {
  hiddenCircleIds: new Set(),
  hiddenPersonIds: new Set(),
  collapsedCircleIds: new Set(),
  tieTypes: new Set(TIE_TYPES),
  minCloseness: -5,
  sizeMode: 'degree',
  showFamilyLinks: false,
}

const ops: Op[] = [
  { op: 'upsert', table: 'persons', row: person('me', { isMe: true }) },
  { op: 'upsert', table: 'circles', row: circle('fam', { sort: 0 }) },
  { op: 'upsert', table: 'circles', row: circle('uni', { sort: 1 }) },
]
for (const [id, c, closeness] of [
  ['f1', 'fam', 5],
  ['f2', 'fam', 4],
  ['u1', 'uni', 1],
  ['u2', 'uni', -3],
] as const) {
  ops.push({ op: 'upsert', table: 'persons', row: person(id) })
  ops.push({ op: 'upsert', table: 'memberships', row: membership(id, c, true) })
  ops.push({ op: 'upsert', table: 'ties', row: tie(`t-${id}`, 'me', id, { closeness }) })
}
ops.push({ op: 'upsert', table: 'persons', row: person('far') })
ops.push({ op: 'upsert', table: 'ties', row: tie('t-far', 'u1', 'far') })
ops.push({ op: 'upsert', table: 'persons', row: person('alone') })

const graph = buildNetworkGraph(applyOps(emptySnapshot(), ops), filters)
const order = new Map([
  ['fam', 0],
  ['uni', 1],
])
const r = (p: { x: number; y: number } | undefined) => (p ? Math.hypot(p.x, p.y) : Number.NaN)

describe('ringsLayout', () => {
  const { positions: pos, guides } = ringsLayout(graph, order)

  it('coloca a todos, contigo en el centro', () => {
    expect(pos.size).toBe(graph.order)
    expect(pos.get('me')).toEqual({ x: 0, y: 0 })
  })

  it('más cercanía = más cerca del centro, con anillos equiespaciados solo donde hay alguien', () => {
    expect(r(pos.get('f1'))).toBeCloseTo(RING_STEP)
    expect(r(pos.get('f2'))).toBeCloseTo(2 * RING_STEP)
    expect(r(pos.get('alone'))).toBeCloseTo(6 * RING_STEP)
  })

  it('con mucha gente el primer anillo crece para que quepan todos sin pisarse', () => {
    const many = graph.copy()
    for (let i = 0; i < 200; i++) {
      many.addNode(`x${i}`, { ...many.getNodeAttributes('f1'), label: `x${i}` })
      many.addEdge('me', `x${i}`, many.getEdgeAttributes(many.edges('me', 'f1')[0] ?? ''))
    }
    const { guides: g } = ringsLayout(many, order)
    expect(g[0]?.radius).toBeGreaterThan(RING_STEP * 10)
    expect(r(pos.get('f1'))).toBeLessThan(r(pos.get('f2')))
    expect(r(pos.get('f2'))).toBeLessThan(r(pos.get('u1')))
    expect(r(pos.get('u1'))).toBeLessThan(r(pos.get('u2')))
  })

  it('devuelve una guía por anillo ocupado, con su etiqueta', () => {
    expect(guides.map((g) => g.label)).toEqual(['+5', '+4', '+1', '-3', 'a 2 pasos', 'sin conexión'])
  })

  it('sin vínculo directo va fuera de todos los anillos directos; desconectado, más fuera aún', () => {
    expect(r(pos.get('far'))).toBeGreaterThan(r(pos.get('u2')))
    expect(r(pos.get('alone'))).toBeGreaterThan(r(pos.get('far')))
  })
})

describe('circlesLayout', () => {
  const pos = circlesLayout(graph, order)
  const d = (a: string, b: string) => {
    const p = pos.get(a)
    const q = pos.get(b)
    return p && q ? Math.hypot(p.x - q.x, p.y - q.y) : Number.NaN
  }

  it('los del mismo círculo quedan juntos y lejos de los de otro círculo', () => {
    expect(pos.size).toBe(graph.order)
    expect(d('f1', 'f2')).toBeLessThan(d('f1', 'u1'))
    expect(d('u1', 'u2')).toBeLessThan(d('u2', 'f2'))
  })
})

describe('scatterLayout', () => {
  it('coloca a todos con posiciones finitas y es reproducible con la misma semilla', () => {
    let seed = 1
    const rand = () => {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }
    const a = scatterLayout(graph, rand)
    seed = 1
    const b = scatterLayout(graph, rand)
    expect(a).toEqual(b)
    for (const p of a.values()) expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true)
  })
})
