import { applyOps } from '@shared/ops'
import { emptySnapshot } from '@shared/schema'
import { describe, expect, it } from 'vitest'
import { person, tie } from '../fixtures'

describe('applyOps', () => {
  it('inserta, actualiza y borra filas', () => {
    let s = applyOps(emptySnapshot(), [
      { op: 'upsert', table: 'persons', row: person('a') },
      { op: 'upsert', table: 'persons', row: person('b') },
    ])
    expect(s.persons.map((p) => p.id)).toEqual(['a', 'b'])

    s = applyOps(s, [{ op: 'upsert', table: 'persons', row: person('a', { name: 'Ana' }) }])
    expect(s.persons.find((p) => p.id === 'a')?.name).toBe('Ana')
    expect(s.persons).toHaveLength(2)

    s = applyOps(s, [{ op: 'delete', table: 'persons', id: 'b' }])
    expect(s.persons.map((p) => p.id)).toEqual(['a'])
  })

  it('no muta la foto original y conserva las tablas no tocadas', () => {
    const base = applyOps(emptySnapshot(), [{ op: 'upsert', table: 'persons', row: person('a') }])
    const next = applyOps(base, [{ op: 'upsert', table: 'ties', row: tie('t', 'a', 'a2') }])
    expect(base.ties).toHaveLength(0)
    expect(next.persons).toBe(base.persons)
    expect(next.ties).toHaveLength(1)
  })

  it('borrar algo que no existe no hace nada', () => {
    const s = applyOps(emptySnapshot(), [{ op: 'delete', table: 'circles', id: 'nope' }])
    expect(s.circles).toEqual([])
  })
})

describe('fotos', () => {
  it('solo acepta nombres generados por la app (nada de rutas)', async () => {
    const { PHOTO_FILE_PATTERN, photoUrl } = await import('@shared/ipc')
    expect(PHOTO_FILE_PATTERN.test('abc-123-1700000000000.jpg')).toBe(true)
    expect(PHOTO_FILE_PATTERN.test('../secreto.jpg')).toBe(false)
    expect(PHOTO_FILE_PATTERN.test('a/b-1.jpg')).toBe(false)
    expect(PHOTO_FILE_PATTERN.test('a-1.png')).toBe(false)
    expect(photoUrl('a-1.jpg')).toBe('sg-photo://p/a-1.jpg')
  })
})
