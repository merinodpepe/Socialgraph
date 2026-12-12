import { analyzeLegacy } from '@domain/legacy-import/analyze'
import { parseImportFile } from '@domain/legacy-import/parse'
import {
  CLASSIFICATION_OPTIONS,
  circleTree,
  classificationValue,
  parseClassification,
  resolveParents,
} from '@renderer/features/import/wizardState'
import { describe, expect, it } from 'vitest'

function plan(json: unknown) {
  const parsed = parseImportFile(JSON.stringify(json))
  if (parsed.kind !== 'legacy') throw new Error('formato')
  return analyzeLegacy(parsed.file)
}

describe('clasificaciones del asistente', () => {
  it('cada opción del desplegable se lee y se vuelve a escribir igual', () => {
    for (const o of CLASSIFICATION_OPTIONS)
      expect(classificationValue(parseClassification(o.value))).toBe(o.value)
  })
  it('rechaza valores desconocidos', () => {
    expect(() => parseClassification('tie:nope')).toThrow()
  })
})

describe('resolveParents', () => {
  const p = plan({
    nodes: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
    edges: [
      { source: 'a', target: 'b', label: 'padre' },
      { source: 'a', target: 'c', label: 'amigos' },
    ],
  })
  const rules = new Map(p.labelRules.map((r) => [r.key, r.suggestion]))

  it('aplica inversiones y descartes por índice de arista', () => {
    expect(resolveParents(p, rules, new Map())).toEqual([
      expect.objectContaining({ parentKey: 'a', childKey: 'b' }),
    ])
    expect(resolveParents(p, rules, new Map([[0, 'flip']]))[0]).toEqual(
      expect.objectContaining({ parentKey: 'b', childKey: 'a', flipped: true, excluded: false }),
    )
    expect(resolveParents(p, rules, new Map([[0, 'exclude']]))[0]?.excluded).toBe(true)
  })

  it('reclasificar una etiqueta como padre/madre añade sus aristas', () => {
    const next = new Map(rules).set('amigos', { kind: 'parent' as const })
    expect(resolveParents(p, next, new Map())).toHaveLength(2)
  })
})

describe('circleTree', () => {
  const p = plan({
    nodes: [
      { id: '1', group: 'Familia, Materna' },
      { id: '2', group: 'Familia, Materna' },
      { id: '3', group: 'Familia' },
      { id: '4', group: 'Uni' },
    ],
  })
  it('ordena cada círculo seguido de sus hijos, con profundidad', () => {
    const parents = new Map(p.circles.map((c) => [c.key, c.suggestedParent]))
    expect(circleTree(p.circles, parents).map((r) => `${r.depth}:${r.circle.name}`)).toEqual([
      '0:Familia',
      '1:Materna',
      '0:Uni',
    ])
  })
})
