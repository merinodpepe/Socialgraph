import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  analyzeLegacy,
  classifyLabel,
  type ImportPlan,
  inferGenders,
  proposeParents,
  textKey,
} from '@domain/legacy-import/analyze'
import { buildSnapshot, defaultDecisions } from '@domain/legacy-import/build'
import { ImportFormatError, type LegacyFile, parseImportFile } from '@domain/legacy-import/parse'
import { Repo } from '@main/db/repo'
import { EXPORT_FORMAT, EXPORT_VERSION, emptySnapshot } from '@shared/schema'
import { describe, expect, it } from 'vitest'
import { sorted } from '../fixtures'

const realText = readFileSync(join(__dirname, '../fixtures/legacy-mis-amistades.json'), 'utf-8')

function legacy(text: string): LegacyFile {
  const parsed = parseImportFile(text)
  if (parsed.kind !== 'legacy') throw new Error('se esperaba el formato antiguo')
  return parsed.file
}

let n = 0
const ctx = { now: () => '2026-09-26T12:00:00.000Z', newId: () => `id${++n}` }

function importAll(plan: ImportPlan) {
  const rules = defaultDecisions(plan, []).rules
  return buildSnapshot(plan, defaultDecisions(plan, proposeParents(plan, rules)), ctx)
}

describe('parseImportFile', () => {
  it('rechaza JSON inválido, formatos desconocidos, ids duplicados y aristas rotas', () => {
    expect(() => parseImportFile('{no')).toThrow(ImportFormatError)
    expect(() => parseImportFile('{"foo":1}')).toThrow(/formato/)
    expect(() => parseImportFile('{"nodes":[{"id":1},{"id":"1"}]}')).toThrow(/mismo id/)
    expect(() => parseImportFile('{"nodes":[{"id":1}],"edges":[{"source":1,"target":2}]}')).toThrow(
      /no existen/,
    )
  })

  it('acepta from/to, ids numéricos y extremos como objetos', () => {
    const file = legacy(
      '{"nodes":[{"id":1},{"id":2}],"edges":[{"from":1,"to":{"id":2},"_specialType":"lio"}]}',
    )
    expect(file.edges[0]).toEqual({ source: '1', target: '2', label: '', weight: null, specialType: 'lio' })
  })

  it('reconoce el formato propio de exportación', () => {
    const text = JSON.stringify({
      format: EXPORT_FORMAT,
      version: EXPORT_VERSION,
      exportedAt: 'x',
      data: emptySnapshot(),
    })
    expect(parseImportFile(text)).toEqual({ kind: 'native', snapshot: emptySnapshot() })
  })
})

describe('classifyLabel', () => {
  const circles = new Set(['uni', 'salle'])
  const kind = (label: string) => classifyLabel(textKey(label), circles).suggestion
  it.each([
    ['padre', { kind: 'parent' }],
    ['Madre/Hija', { kind: 'parent' }],
    ['hijo', { kind: 'parent' }],
    ['matrimonio', { kind: 'partner', status: 'casados' }],
    ['Pareja', { kind: 'partner', status: 'pareja' }],
    ['Exes', { kind: 'tie', type: 'ex_pareja' }],
    ['Lío', { kind: 'tie', type: 'lio' }],
    ['Ex-lio', { kind: 'tie', type: 'lio' }],
    ['Sexo', { kind: 'tie', type: 'sexo' }],
    ['mala relación', { kind: 'tie', type: 'conocido' }],
    ['Ex-amigos', { kind: 'tie', type: 'conocido' }],
    ['primo 2do', { kind: 'tie', type: 'familiar' }],
    ['Tía', { kind: 'tie', type: 'familiar' }],
    ['tío abuelo 2do', { kind: 'tie', type: 'familiar' }],
    ['Pareja prima', { kind: 'tie', type: 'familiar' }],
    ['Hermanas', { kind: 'sibling' }],
    ['hermano', { kind: 'sibling' }],
    ['Amigos cercanos', { kind: 'tie', type: 'amistad' }],
    ['Besties', { kind: 'tie', type: 'amistad' }],
    ['Concidos', { kind: 'tie', type: 'conocido' }],
    ['conocido+', { kind: 'tie', type: 'conocido' }],
    ['Uni', { kind: 'tie', type: 'amistad' }],
    ['', { kind: 'tie', type: 'conocido' }],
  ])('%s', (label, expected) => {
    expect(kind(label)).toEqual(expected)
  })

  it('marca como no reconocidas las etiquetas raras', () => {
    expect(classifyLabel('zzz', circles)).toEqual({
      suggestion: { kind: 'tie', type: 'conocido' },
      unrecognized: true,
    })
    expect(classifyLabel('tensio unilateral', circles).unrecognized).toBe(false)
  })
})

describe('proposeParents', () => {
  const plan = analyzeLegacy(
    legacy(
      JSON.stringify({
        nodes: ['abuelo', 'abuela', 'marta', 'rocio', 'mama', 'dora', 'nachete'].map((id) => ({
          id,
          label: id,
        })),
        edges: [
          { source: 'dora', target: 'marta', label: 'madre' },
          { source: 'abuelo', target: 'marta', label: 'padre' },
          { source: 'abuela', target: 'marta', label: 'madre' },
          { source: 'abuelo', target: 'rocio', label: 'padre' },
          { source: 'abuelo', target: 'mama', label: 'padre' },
          { source: 'nachete', target: 'rocio', label: 'hijo' },
        ],
      }),
    ),
  )
  const choices = proposeParents(plan, defaultDecisions(plan, []).rules)
  const pairs = choices.map((c) => `${c.parentKey}>${c.childKey}`)

  it('por defecto el origen es el padre, salvo "hijo"/"hija"', () => {
    expect(pairs).toContain('abuelo>marta')
    expect(pairs).toContain('rocio>nachete')
  })

  it('invierte la arista del supuesto padre con menos hijos cuando alguien tendría tres padres', () => {
    expect(pairs).toContain('marta>dora')
    expect(choices.find((c) => c.childKey === 'dora')?.note).toMatch(/invertida/)
    expect(choices.filter((c) => c.note)).toHaveLength(1)
  })

  it('buildSnapshot rechaza con un mensaje claro unos padres que formen un bucle', () => {
    const loop = [
      { edgeIndex: 0, parentKey: 'mama', childKey: 'nachete', label: 'madre', note: null },
      { edgeIndex: 1, parentKey: 'nachete', childKey: 'mama', label: 'madre', note: null },
    ]
    expect(() => buildSnapshot(plan, defaultDecisions(plan, loop), ctx)).toThrow(/bucle/)
  })

  it('deduce el género de padre/madre/hijo/hija', () => {
    const g = inferGenders(choices)
    expect(g.get('abuelo')).toBe('m')
    expect(g.get('abuela')).toBe('f')
    expect(g.get('marta')).toBe('f')
    expect(g.get('nachete')).toBe('m')
    expect(g.has('dora')).toBe(false)
  })
})

describe('importación de mis_amistades.json (datos reales)', () => {
  const file = legacy(realText)
  const plan = analyzeLegacy(file)
  const { snapshot, report } = importAll(plan)

  it('conserva a todas las personas y marca a una sola como "yo"', () => {
    expect(snapshot.persons).toHaveLength(96)
    expect(snapshot.persons.filter((p) => p.isMe).map((p) => p.name)).toEqual(['Pepe'])
  })

  it('cada arista antigua se convierte en exactamente un vínculo', () => {
    expect(snapshot.ties).toHaveLength(file.edges.length)
    expect(report.ties).toBe(532)
  })

  it('une los grupos que solo cambian en mayúsculas y no crea "Yo" ni grupos vacíos', () => {
    const names = snapshot.circles.map((c) => textKey(c.name))
    expect(new Set(names).size).toBe(names.length)
    expect(names).not.toContain('yo')
    expect(names).not.toContain('')
    expect(plan.warnings.some((w) => /Grupos unidos: .*cole.*Cole|Grupos unidos: .*Cole.*cole/.test(w))).toBe(
      true,
    )
  })

  it('el círculo principal respeta el color que tenía cada persona', () => {
    const primaryName = (person: string) => {
      const p = snapshot.persons.find((x) => x.name === person)
      const m = snapshot.memberships.find((x) => x.personId === p?.id && x.isPrimary)
      return snapshot.circles.find((c) => c.id === m?.circleId)?.name
    }
    expect(primaryName('Rocio tia')).toBe('Materna')
    expect(primaryName('Dani tio')).toBe('Paterna')
    expect(primaryName('Clara Font')).toBe('Uni')
  })

  it('propone Materna y Paterna dentro de Familia', () => {
    const byName = new Map(snapshot.circles.map((c) => [c.name, c]))
    expect(byName.get('Materna')?.parentId).toBe(byName.get('Familia')?.id)
    expect(byName.get('Paterna')?.parentId).toBe(byName.get('Familia')?.id)
  })

  it('orienta a Dora y Vega como hijas de Marta (la alfa lo tenía al revés)', () => {
    const id = (name: string) => snapshot.persons.find((p) => p.name === name)?.id
    const isParent = (parent: string, child: string) =>
      snapshot.familyLinks.some((f) => f.kind === 'parent' && f.a === id(parent) && f.b === id(child))
    expect(isParent('Marta tia', 'Dora')).toBe(true)
    expect(isParent('Marta tia', 'Vega')).toBe(true)
    expect(isParent('José María Delgado', 'Mama')).toBe(true)
    expect(isParent('Mercedes Sánchez', 'Marta tia')).toBe(true)
    expect(isParent('Rocio tia', 'nachete')).toBe(true)
  })

  it('los hermanos se importan como hecho genealógico (sin duplicados)', () => {
    const id = (name: string) => snapshot.persons.find((p) => p.name === name)?.id
    const siblings = (x: string, y: string) =>
      snapshot.familyLinks.some(
        (f) => f.kind === 'sibling' && [f.a, f.b].includes(id(x) ?? '') && [f.a, f.b].includes(id(y) ?? ''),
      )
    expect(siblings('Pepe', 'Daniela')).toBe(true)
    expect(report.siblingLinks).toBeGreaterThan(5)
    const pairs = snapshot.familyLinks
      .filter((f) => f.kind === 'sibling')
      .map((f) => [f.a, f.b].sort().join('|'))
    expect(new Set(pairs).size).toBe(pairs.length)
  })

  it('nadie queda con más de dos padres', () => {
    const counts = new Map<string, number>()
    for (const f of snapshot.familyLinks.filter((f) => f.kind === 'parent')) {
      counts.set(f.b, (counts.get(f.b) ?? 0) + 1)
    }
    expect(Math.max(...counts.values())).toBeLessThanOrEqual(2)
  })

  it('conserva las posiciones de la vista Red', () => {
    const withPos = file.nodes.filter((nd) => Number.isFinite(nd.x) && Number.isFinite(nd.y)).length
    expect(snapshot.layout).toHaveLength(withPos)
  })

  it('los líos y el sexo se importan como tales aunque el par tenga otro vínculo', () => {
    // 3 marcados como especiales + 1 con la etiqueta "Ex-lio".
    expect(snapshot.ties.filter((t) => t.type === 'lio')).toHaveLength(4)
    expect(snapshot.ties.filter((t) => t.type === 'sexo')).toHaveLength(2)
  })

  it('el resultado se guarda en la base de datos sin violar ninguna restricción', () => {
    const repo = new Repo(':memory:')
    repo.replaceAll(snapshot)
    expect(sorted(repo.snapshot())).toEqual(sorted(snapshot))
    repo.close()
  })

  it('las aristas de padre descartadas en el asistente siguen siendo un vínculo familiar', () => {
    const rules = defaultDecisions(plan, []).rules
    const decisions = { ...defaultDecisions(plan, proposeParents(plan, rules)), parents: [] }
    const result = buildSnapshot(plan, decisions, ctx)
    expect(result.snapshot.familyLinks.filter((f) => f.kind === 'parent')).toHaveLength(0)
    expect(result.snapshot.ties).toHaveLength(532)
  })
})
