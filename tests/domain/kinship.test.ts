import { buildGenealogy } from '@domain/kinship/genealogy'
import { describeKinship, relationship } from '@domain/kinship/kinship'
import { bloodTerm } from '@domain/kinship/terms'
import { applyOps } from '@shared/ops'
import { emptySnapshot, type Gender, type Op } from '@shared/schema'
import { describe, expect, it } from 'vitest'
import { person } from '../fixtures'

/**
 * La familia de relaciones_new.md (ramas Delgado-Sánchez, Elena, Cáceres y Aymerich),
 * más algunos casos para parentescos políticos y medio hermanos.
 */
const people: Array<[string, Gender]> = [
  ['BisabueloD', 'm'],
  ['BisabuelaCharo', 'f'],
  ['JoseMaria', 'm'],
  ['Mercedes', 'f'],
  ['Elena', 'f'],
  ['HermanaJM', 'f'],
  ['Mama', 'f'],
  ['Papa', 'm'],
  ['Rocio', 'f'],
  ['Marta', 'f'],
  ['TioPolitico', 'm'],
  ['Pepe', 'm'],
  ['Daniela', 'f'],
  ['Nachete', 'm'],
  ['Lucia', 'f'],
  ['Medio', 'm'],
  ['OtraMadre', 'f'],
  ['Isa', 'f'],
  ['Edu', 'm'],
  ['Javi', 'm'],
  ['Jordi', 'm'],
  ['Laura', 'f'],
  ['Astrid', 'f'],
  ['Candela', 'f'],
  ['Nico', 'm'],
  ['PrimoCaceres', 'm'],
  ['NietoCaceres', 'm'],
  ['Charo', 'f'],
  ['Joan', 'm'],
  ['JoanHijo', 'm'],
  ['JoanJr', 'm'],
  ['Novia', 'f'],
  ['MadreNovia', 'f'],
  ['HermanoNovia', 'm'],
  ['NovioDani', 'm'],
  ['Extraño', 'x'],
]
const parent = (a: string, b: string) => ['parent', a, b, null] as const
const couple = (a: string, b: string, status: 'casados' | 'pareja' | 'ex' = 'casados') =>
  ['partner', a, b, status] as const
const siblings = (a: string, b: string) => ['sibling', a, b, null] as const

const links = [
  siblings('BisabueloD', 'BisabuelaCharo'), // sus hijos (José María y Charo) son primos hermanos
  parent('BisabueloD', 'JoseMaria'),
  parent('BisabueloD', 'HermanaJM'),
  parent('BisabuelaCharo', 'Charo'),
  couple('JoseMaria', 'Mercedes'),
  siblings('Mercedes', 'Elena'),
  parent('JoseMaria', 'Mama'),
  parent('Mercedes', 'Mama'),
  parent('JoseMaria', 'Rocio'),
  parent('Mercedes', 'Rocio'),
  parent('JoseMaria', 'Marta'),
  parent('Mercedes', 'Marta'),
  couple('Mama', 'Papa'),
  parent('Mama', 'Pepe'),
  parent('Papa', 'Pepe'),
  parent('Mama', 'Daniela'),
  parent('Papa', 'Daniela'),
  parent('Papa', 'Medio'),
  parent('OtraMadre', 'Medio'),
  parent('Rocio', 'Nachete'),
  couple('Rocio', 'TioPolitico'),
  parent('Marta', 'Lucia'),
  parent('Elena', 'Isa'),
  parent('Elena', 'Edu'),
  parent('Elena', 'Javi'),
  couple('Isa', 'Jordi', 'pareja'),
  parent('Isa', 'Astrid'),
  parent('Jordi', 'Astrid'),
  couple('Edu', 'Laura'),
  parent('Edu', 'Candela'),
  parent('Laura', 'Candela'),
  parent('Javi', 'Nico'),
  parent('HermanaJM', 'PrimoCaceres'),
  parent('PrimoCaceres', 'NietoCaceres'),
  couple('Charo', 'Joan'),
  parent('Charo', 'JoanHijo'),
  parent('Joan', 'JoanHijo'),
  parent('JoanHijo', 'JoanJr'),
  couple('Pepe', 'Novia', 'pareja'),
  parent('MadreNovia', 'Novia'),
  parent('MadreNovia', 'HermanoNovia'),
  couple('Daniela', 'NovioDani', 'pareja'),
] as const

const ops: Op[] = people.map(([id, gender]) => ({
  op: 'upsert',
  table: 'persons',
  row: person(id, { name: id, gender }),
}))
for (const [i, [kind, a, b, status]] of links.entries()) {
  ops.push({ op: 'upsert', table: 'familyLinks', row: { id: `f${i}`, kind, a, b, status } })
}
const g = buildGenealogy(applyOps(emptySnapshot(), ops))
const rel = (from: string, to: string) => relationship(g, from, to)?.term ?? null

describe('parentescos desde Pepe', () => {
  it.each([
    ['Daniela', 'hermana'],
    ['Medio', 'medio hermano'],
    ['Mama', 'madre'],
    ['Papa', 'padre'],
    ['JoseMaria', 'abuelo'],
    ['Mercedes', 'abuela'],
    ['BisabueloD', 'bisabuelo'],
    ['Rocio', 'tía'],
    ['Nachete', 'primo hermano'],
    ['Lucia', 'prima hermana'],
    ['Elena', 'tía abuela'],
    ['Isa', 'tía segunda'],
    ['Edu', 'tío segundo'],
    ['Astrid', 'prima segunda'],
    ['Candela', 'prima segunda'],
    ['HermanaJM', 'tía abuela'],
    ['PrimoCaceres', 'tío segundo'],
    ['NietoCaceres', 'primo segundo'],
    ['Charo', 'tía abuela segunda'],
    ['JoanHijo', 'tío tercero'],
    ['JoanJr', 'primo tercero'],
    ['TioPolitico', 'tío político'],
    ['Jordi', 'tío segundo político'],
    ['Joan', 'tío abuelo segundo político'],
    ['Novia', 'pareja'],
    ['MadreNovia', 'suegra'],
    ['HermanoNovia', 'cuñado'],
    ['NovioDani', 'cuñado'],
  ])('%s es su %s', (to, term) => {
    expect(rel('Pepe', to)).toBe(term)
  })
})

describe('parentescos desde otras personas', () => {
  it.each([
    ['Mama', 'Charo', 'tía segunda'],
    ['Mama', 'Isa', 'prima hermana'],
    ['Mama', 'Astrid', 'sobrina segunda'],
    ['Mama', 'Pepe', 'hijo'],
    ['Mama', 'Nachete', 'sobrino'],
    ['Mama', 'MadreNovia', 'consuegra'],
    ['Mama', 'Papa', 'marido'],
    ['Papa', 'Mama', 'mujer'],
    ['JoseMaria', 'Pepe', 'nieto'],
    ['JoseMaria', 'Charo', 'prima hermana'],
    ['Astrid', 'Pepe', 'primo segundo'],
    ['Elena', 'Pepe', 'sobrino nieto'],
    ['Nachete', 'Papa', 'tío político'],
    ['Novia', 'Mama', 'suegra'],
    ['Medio', 'Mama', 'madrastra'],
    ['Mama', 'Medio', 'hijastro'],
    ['JoanJr', 'Pepe', 'primo tercero'],
  ])('para %s, %s es %s', (from, to, term) => {
    expect(rel(from, to)).toBe(term)
  })

  it('sin relación familiar conocida → null; uno mismo → "tú"', () => {
    expect(rel('Pepe', 'Extraño')).toBeNull()
    expect(rel('Pepe', 'Pepe')).toBe('tú')
  })

  it('las ex parejas no generan parentesco político', () => {
    const exOps: Op[] = [
      ...ops,
      { op: 'upsert', table: 'persons', row: person('Ex', { name: 'Ex', gender: 'f' }) },
      {
        op: 'upsert',
        table: 'familyLinks',
        row: { id: 'fx', kind: 'partner', a: 'Pepe', b: 'Ex', status: 'ex' },
      },
    ]
    expect(relationship(buildGenealogy(applyOps(emptySnapshot(), exOps)), 'Pepe', 'Ex')).toBeNull()
  })
})

describe('términos', () => {
  it('género neutro cuando no se sabe', () => {
    expect(bloodTerm(2, 2, 'x')).toBe('primo/a hermano/a')
    expect(bloodTerm(3, 2, 'x')).toBe('tío/a segundo/a')
  })
  it('generaciones lejanas no revientan', () => {
    expect(bloodTerm(7, 0, 'm')).toBe('antepasado (7 generaciones)')
    expect(bloodTerm(2, 8, 'f')).toContain('sobrina')
  })
  it('describe respecto a ti o a otra persona', () => {
    const k = relationship(g, 'Pepe', 'Isa')
    if (!k) throw new Error('sin parentesco')
    expect(describeKinship(k, { isMe: true, name: 'Pepe' })).toBe('Tu tía segunda')
    expect(describeKinship(k, { isMe: false, name: 'Pepe' })).toBe('Tía segunda de Pepe')
  })
})
