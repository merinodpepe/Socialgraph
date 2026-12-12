import {
  circleStats,
  closestPath,
  communities,
  dataQuality,
  essentialPeople,
  keyPeople,
} from '@domain/analysis'
import { buildNetworkGraph, type ViewFilters } from '@domain/graph-model'
import { buildGenealogy } from '@domain/kinship/genealogy'
import { circlesLayout, ringsLayout } from '@domain/layouts'
import { TIE_TYPES } from '@shared/schema'
import { describe, expect, it } from 'vitest'
import { syntheticNetwork } from './synthetic'

const net = syntheticNetwork(5000, 20000, 50)
const filters: ViewFilters = {
  hiddenCircleIds: new Set(),
  hiddenPersonIds: new Set(),
  collapsedCircleIds: new Set(),
  tieTypes: new Set(TIE_TYPES),
  minCloseness: -5,
  sizeMode: 'degree',
  showFamilyLinks: false,
}

function time<T>(fn: () => T): { result: T; ms: number } {
  const start = performance.now()
  const result = fn()
  return { result, ms: performance.now() - start }
}

describe('rendimiento con 5.000 personas y 20.000 vínculos', () => {
  const report: Record<string, number> = {}
  const measure = <T>(name: string, fn: () => T, budgetMs: number): T => {
    const { result, ms } = time(fn)
    report[name] = Math.round(ms)
    expect(ms, `${name}: ${Math.round(ms)} ms (máx. ${budgetMs})`).toBeLessThan(budgetMs)
    return result
  }

  it('construir el grafo visible', () => {
    const g = measure('buildNetworkGraph', () => buildNetworkGraph(net, filters), 1500)
    expect(g.order).toBe(5001)
  })

  it('layouts deterministas', () => {
    const g = buildNetworkGraph(net, filters)
    const order = new Map(net.circles.map((c) => [c.id, c.sort]))
    measure('ringsLayout', () => ringsLayout(g, order), 1500)
    measure('circlesLayout', () => circlesLayout(g, order), 1500)
  })

  it('análisis', () => {
    measure('keyPeople', () => keyPeople(net), 3000)
    measure('communities', () => communities(net), 5000)
    measure('essentialPeople', () => essentialPeople(net), 1500)
    measure('circleStats', () => circleStats(net), 3000)
    measure('dataQuality', () => dataQuality(net), 3000)
    measure('closestPath', () => closestPath(net, 'me', 'p4999'), 1500)
    measure('buildGenealogy', () => buildGenealogy(net), 500)
    console.log('Tiempos (ms):', JSON.stringify(report))
  }, 60000)
})
