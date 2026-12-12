import { buildFamilyTree, familyOf } from '@domain/family-tree'
import { applyOps } from '@shared/ops'
import { emptySnapshot, type Op } from '@shared/schema'
import { describe, expect, it } from 'vitest'
import { person } from '../fixtures'

const ids = ['abuelo', 'abuela', 'mama', 'papa', 'yo', 'hermana', 'tia', 'tiaAbuela', 'amigo', 'novia']
const ops: Op[] = ids.map((id) => ({ op: 'upsert', table: 'persons', row: person(id) }))
const add = (
  id: string,
  kind: 'parent' | 'partner' | 'sibling',
  a: string,
  b: string,
  status: 'casados' | 'pareja' | 'ex' | null = null,
) => ops.push({ op: 'upsert', table: 'familyLinks', row: { id, kind, a, b, status } })
add('1', 'partner', 'abuelo', 'abuela', 'casados')
add('2', 'parent', 'abuelo', 'mama')
add('3', 'parent', 'abuela', 'mama')
add('4', 'parent', 'abuelo', 'tia')
add('5', 'parent', 'abuela', 'tia')
add('6', 'partner', 'mama', 'papa', 'casados')
add('7', 'parent', 'mama', 'yo')
add('8', 'parent', 'papa', 'yo')
add('9', 'sibling', 'yo', 'hermana')
add('10', 'sibling', 'abuela', 'tiaAbuela')
add('11', 'partner', 'yo', 'novia', 'ex')
const snap = applyOps(emptySnapshot(), ops)

describe('árbol familiar', () => {
  it('incluye a toda la familia conectada y excluye amigos y ex parejas', () => {
    const fam = familyOf(snap, 'yo')
    expect(fam.has('tiaAbuela')).toBe(true)
    expect(fam.has('amigo')).toBe(false)
    expect(fam.has('novia')).toBe(false)
  })

  it('agrupa hijos por sus padres y los hermanos heredan los padres conocidos', () => {
    const tree = buildFamilyTree(snap, 'yo')
    const byKey = new Map(tree.unions.map((u) => [u.partners.join('+'), u.children]))
    expect(byKey.get('abuela+abuelo')).toEqual(['mama', 'tia'])
    expect(byKey.get('mama+papa')).toEqual(['hermana', 'yo'])
  })

  it('hermanos sin padres conocidos cuelgan de una unión sin padres', () => {
    const tree = buildFamilyTree(snap, 'yo')
    expect(tree.unions.find((u) => u.partners.length === 0)?.children).toEqual(['abuela', 'tiaAbuela'])
  })

  it('quien no tiene familia registrada solo se tiene a sí mismo', () => {
    expect(buildFamilyTree(snap, 'amigo')).toEqual({ persons: ['amigo'], unions: [] })
  })
})
