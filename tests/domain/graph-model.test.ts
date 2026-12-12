import {
  closenessColor,
  closenessWidth,
  initials,
  lerpColor,
  ME_COLOR,
  NEGATIVE_EDGE,
  NEUTRAL_EDGE,
  NO_CIRCLE_COLOR,
  nodeSize,
  POSITIVE_EDGE,
  tieColor,
} from '@domain/encoding'
import {
  buildNetworkGraph,
  circleNodeId,
  circleWithDescendants,
  NETWORK_VIEW,
  type ViewFilters,
  visiblePersonIds,
} from '@domain/graph-model'
import { applyOps } from '@shared/ops'
import { emptySnapshot, TIE_TYPES } from '@shared/schema'
import { describe, expect, it } from 'vitest'
import { circle, membership, person, tie } from '../fixtures'

describe('encoding', () => {
  it('degradado de cercanía: rojo ← gris → verde', () => {
    expect(closenessColor(null)).toBe(NEUTRAL_EDGE)
    expect(closenessColor(0)).toBe(NEUTRAL_EDGE)
    expect(closenessColor(5)).toBe(POSITIVE_EDGE)
    expect(closenessColor(-5)).toBe(NEGATIVE_EDGE)
    expect(closenessColor(2)).not.toBe(closenessColor(4))
  })
  it('lerpColor mezcla y recorta t', () => {
    expect(lerpColor('#000000', '#ffffff', 0.5)).toBe('#808080')
    expect(lerpColor('#000000', '#ffffff', 3)).toBe('#ffffff')
  })
  it('el grosor crece con la intensidad en ambos sentidos', () => {
    expect(closenessWidth(-4)).toBe(closenessWidth(4))
    expect(closenessWidth(5)).toBeGreaterThan(closenessWidth(1))
    expect(closenessWidth(null)).toBe(1)
  })
  it('los tipos especiales tienen color propio', () => {
    expect(tieColor('lio', 5)).not.toBe(tieColor('amistad', 5))
    expect(tieColor('ex_pareja', 5)).toBe(POSITIVE_EDGE)
  })
  it('tamaño de nodo', () => {
    expect(nodeSize('fixed', 30, false)).toBe(nodeSize('fixed', 0, false))
    expect(nodeSize('degree', 30, false)).toBeGreaterThan(nodeSize('degree', 1, false))
    expect(nodeSize('degree', 0, true)).toBeGreaterThan(nodeSize('degree', 100, false))
  })
  it('iniciales', () => {
    expect(initials('José María Delgado')).toBe('JM')
    expect(initials('nachete')).toBe('N')
  })
})

const all: ViewFilters = {
  hiddenCircleIds: new Set(),
  hiddenPersonIds: new Set(),
  tieTypes: new Set(TIE_TYPES),
  minCloseness: -5,
  sizeMode: 'degree',
  collapsedCircleIds: new Set(),
  showFamilyLinks: false,
}

const snap = applyOps(emptySnapshot(), [
  { op: 'upsert', table: 'persons', row: person('me', { isMe: true, name: 'Yo' }) },
  { op: 'upsert', table: 'persons', row: person('a') },
  { op: 'upsert', table: 'persons', row: person('b') },
  { op: 'upsert', table: 'persons', row: person('c') },
  { op: 'upsert', table: 'circles', row: circle('fam', { color: '#00aa00' }) },
  { op: 'upsert', table: 'circles', row: circle('mat', { parentId: 'fam', color: '#0000aa' }) },
  { op: 'upsert', table: 'circles', row: circle('uni', { color: '#aa0000' }) },
  { op: 'upsert', table: 'memberships', row: membership('a', 'mat', true) },
  { op: 'upsert', table: 'memberships', row: membership('a', 'fam') },
  { op: 'upsert', table: 'memberships', row: membership('b', 'uni', true) },
  { op: 'upsert', table: 'memberships', row: membership('me', 'uni', true) },
  { op: 'upsert', table: 'ties', row: tie('t1', 'me', 'a', { closeness: 5 }) },
  { op: 'upsert', table: 'ties', row: tie('t2', 'me', 'b', { closeness: -2 }) },
  { op: 'upsert', table: 'ties', row: tie('t3', 'me', 'b', { type: 'lio', closeness: null }) },
  { op: 'upsert', table: 'ties', row: tie('t4', 'a', 'c', { closeness: 1 }) },
  {
    op: 'upsert',
    table: 'layout',
    row: { id: 'l', view: NETWORK_VIEW, personId: 'a', x: 10, y: 20, pinned: false },
  },
])

describe('graph-model', () => {
  it('circleWithDescendants incluye subcírculos', () => {
    expect(circleWithDescendants(snap.circles, 'fam')).toEqual(new Set(['fam', 'mat']))
  })

  it('construye nodos con color del círculo principal y "yo" destacado; admite varios vínculos por par', () => {
    const g = buildNetworkGraph(snap, all)
    expect(g.order).toBe(4)
    expect(g.size).toBe(4)
    expect(g.getNodeAttribute('a', 'color')).toBe('#0000aa')
    expect(g.getNodeAttribute('me', 'color')).toBe(ME_COLOR)
    expect(g.getNodeAttribute('c', 'color')).toBe(NO_CIRCLE_COLOR)
    expect(g.getNodeAttributes('a')).toEqual(expect.objectContaining({ x: 10, y: 20, degree: 2 }))
    expect(g.getEdgeAttribute('t3', 'curved')).toBe(true)
  })

  it('ocultar un círculo oculta a quien no tiene otro círculo visible; "yo" nunca se oculta', () => {
    const f = { ...all, hiddenCircleIds: circleWithDescendants(snap.circles, 'uni') }
    expect(visiblePersonIds(snap, f)).toEqual(new Set(['me', 'a', 'c']))
    const onlyMat = { ...all, hiddenCircleIds: new Set(['mat']) }
    expect(visiblePersonIds(snap, onlyMat).has('a')).toBe(true)
  })

  it('las personas ocultas a mano desaparecen con sus vínculos', () => {
    const g = buildNetworkGraph(snap, { ...all, hiddenPersonIds: new Set(['b', 'me']) })
    expect(g.hasNode('b')).toBe(false)
    expect(g.hasNode('me')).toBe(true)
    expect(g.size).toBe(2)
  })

  it('filtra por tipo y cercanía mínima (los sin valorar se mantienen)', () => {
    const g = buildNetworkGraph(snap, { ...all, minCloseness: 0, tieTypes: new Set(['amistad', 'lio']) })
    expect(g.edges().sort()).toEqual(['t1', 't3', 't4'])
  })

  it('quien no tiene posición recibe una estable', () => {
    const a = buildNetworkGraph(snap, all).getNodeAttributes('c')
    const b = buildNetworkGraph(snap, all).getNodeAttributes('c')
    expect([a.x, a.y]).toEqual([b.x, b.y])
    expect(Number.isFinite(a.x)).toBe(true)
  })
})

describe('genealogía en la red', () => {
  it('añade los hechos genealógicos como líneas finas, sin tocar los grados', () => {
    const withFamily = applyOps(snap, [
      { op: 'upsert', table: 'familyLinks', row: { id: 'f1', kind: 'parent', a: 'a', b: 'c', status: null } },
      {
        op: 'upsert',
        table: 'familyLinks',
        row: { id: 'f2', kind: 'sibling', a: 'b', b: 'hidden', status: null },
      },
    ])
    const g = buildNetworkGraph(withFamily, { ...all, showFamilyLinks: true })
    expect(g.getEdgeAttributes('fam:f1')).toEqual(expect.objectContaining({ family: true, tieId: '' }))
    expect(g.hasEdge('fam:f2')).toBe(false)
    expect(g.getNodeAttribute('a', 'degree')).toBe(2)
    expect(buildNetworkGraph(withFamily, all).hasEdge('fam:f1')).toBe(false)
  })
})

describe('colapsar círculos', () => {
  it('sustituye a los miembros (con subcírculos) por un nodo y agrupa sus vínculos con el exterior', () => {
    const g = buildNetworkGraph(snap, { ...all, collapsedCircleIds: new Set(['fam']) })
    const node = circleNodeId('fam')
    expect(g.hasNode('a')).toBe(false)
    expect(g.getNodeAttributes(node)).toEqual(
      expect.objectContaining({ kind: 'circle', memberCount: 1, label: 'Círculo fam (1)', x: 10, y: 20 }),
    )
    // me–a (5) → me–fam; a–c (1) → fam–c
    expect(g.edges(node).length).toBe(2)
    const [toMe] = g.edges(node, 'me')
    expect(toMe && g.getEdgeAttributes(toMe)).toEqual(
      expect.objectContaining({ aggregated: 1, closeness: 5 }),
    )
  })

  it('"yo" nunca se colapsa y los vínculos entre miembros desaparecen', () => {
    const g = buildNetworkGraph(snap, { ...all, collapsedCircleIds: new Set(['uni']) })
    expect(g.hasNode('me')).toBe(true)
    expect(g.hasNode('b')).toBe(false)
    const agg = g.edges(circleNodeId('uni'), 'me')
    expect(agg).toHaveLength(1)
    const [edge] = agg
    // me–b tenía dos vínculos: cercanía -2 y un lío sin valorar → media de los valorados
    expect(edge && g.getEdgeAttributes(edge)).toEqual(
      expect.objectContaining({ aggregated: 2, closeness: -2 }),
    )
  })

  it('si el padre y el hijo están colapsados, manda el padre', () => {
    const g = buildNetworkGraph(snap, { ...all, collapsedCircleIds: new Set(['fam', 'mat']) })
    expect(g.hasNode(circleNodeId('fam'))).toBe(true)
    expect(g.hasNode(circleNodeId('mat'))).toBe(false)
  })

  it('un círculo vacío o sin miembros visibles no crea nodo', () => {
    const g = buildNetworkGraph(snap, { ...all, collapsedCircleIds: new Set(['nope']) })
    expect(g.order).toBe(4)
  })
})
