import { HISTORY_LIMIT, Repo } from '@main/db/repo'
import { applyOps } from '@shared/ops'
import { type Command, emptySnapshot } from '@shared/schema'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { circle, membership, person, sorted, tie } from '../fixtures'

let repo: Repo

beforeEach(() => {
  repo = new Repo(':memory:')
})

afterEach(() => {
  repo.close()
})

const seed: Command = {
  label: 'Crear datos',
  ops: [
    { op: 'upsert', table: 'persons', row: person('a', { isMe: true }) },
    { op: 'upsert', table: 'persons', row: person('b') },
    { op: 'upsert', table: 'circles', row: circle('c') },
    { op: 'upsert', table: 'memberships', row: membership('b', 'c', true) },
    { op: 'upsert', table: 'ties', row: tie('t', 'a', 'b', { closeness: -2.5, contextCircleId: 'c' }) },
  ],
}

describe('Repo', () => {
  it('empieza vacío', () => {
    expect(repo.snapshot()).toEqual(emptySnapshot())
    expect(repo.history()).toEqual({ undoLabel: null, redoLabel: null })
  })

  it('guarda y lee todos los tipos de columna (bool, json, null, real)', () => {
    repo.apply({
      label: 'x',
      ops: [
        {
          op: 'upsert',
          table: 'persons',
          row: person('p', { isMe: true, tags: ['uni', 'bici'], socials: { ig: '@p' }, nickname: null }),
        },
      ],
    })
    expect(repo.snapshot().persons[0]).toEqual(
      person('p', { isMe: true, tags: ['uni', 'bici'], socials: { ig: '@p' } }),
    )
  })

  it('aplica un comando y su resultado coincide con applyOps en memoria', () => {
    const change = repo.apply(seed)
    expect(sorted(repo.snapshot())).toEqual(sorted(applyOps(emptySnapshot(), change.ops)))
    expect(repo.history().undoLabel).toBe('Crear datos')
  })

  it('deshacer y rehacer dejan la base de datos exactamente como estaba', () => {
    repo.apply(seed)
    const afterSeed = sorted(repo.snapshot())

    repo.apply({
      label: 'Editar',
      ops: [
        { op: 'upsert', table: 'persons', row: person('b', { name: 'Bea' }) },
        { op: 'delete', table: 'ties', id: 't' },
        { op: 'delete', table: 'memberships', id: 'b:c' },
        { op: 'upsert', table: 'persons', row: person('d') },
      ],
    })
    const afterEdit = sorted(repo.snapshot())

    const undone = repo.undo()
    expect(undone?.label).toBe('Editar')
    expect(sorted(repo.snapshot())).toEqual(afterSeed)
    expect(repo.history()).toEqual({ undoLabel: 'Crear datos', redoLabel: 'Editar' })

    repo.redo()
    expect(sorted(repo.snapshot())).toEqual(afterEdit)

    repo.undo()
    repo.undo()
    expect(repo.snapshot()).toEqual(emptySnapshot())
    expect(repo.undo()).toBeNull()
  })

  it('las operaciones devueltas por deshacer sincronizan la foto en memoria', () => {
    let memory = applyOps(emptySnapshot(), repo.apply(seed).ops)
    const edit = repo.apply({ label: 'Borrar b', ops: [{ op: 'delete', table: 'ties', id: 't' }] })
    memory = applyOps(memory, edit.ops)
    const undo = repo.undo()
    memory = applyOps(memory, undo?.ops ?? [])
    expect(sorted(memory)).toEqual(sorted(repo.snapshot()))
  })

  it('un comando nuevo borra lo que se podía rehacer', () => {
    repo.apply(seed)
    repo.undo()
    repo.apply({ label: 'Otro', ops: [{ op: 'upsert', table: 'persons', row: person('z') }] })
    expect(repo.history().redoLabel).toBeNull()
    expect(repo.redo()).toBeNull()
  })

  it('un comando con una operación inválida no aplica nada (atómico)', () => {
    repo.apply(seed)
    const before = sorted(repo.snapshot())
    expect(() =>
      repo.apply({
        label: 'Roto',
        ops: [
          { op: 'upsert', table: 'persons', row: person('nuevo') },
          { op: 'upsert', table: 'ties', row: tie('t2', 'a', 'no-existe') },
        ],
      }),
    ).toThrow()
    expect(sorted(repo.snapshot())).toEqual(before)
    expect(repo.history().undoLabel).toBe('Crear datos')
  })

  it('no deja borrar una persona que todavía tiene vínculos', () => {
    repo.apply(seed)
    expect(() => repo.apply({ label: 'x', ops: [{ op: 'delete', table: 'persons', id: 'b' }] })).toThrow()
  })

  it('el orden de las operaciones dentro de un comando da igual (claves foráneas diferidas)', () => {
    repo.apply({
      label: 'Al revés',
      ops: [
        { op: 'upsert', table: 'ties', row: tie('t', 'x', 'y') },
        { op: 'upsert', table: 'persons', row: person('x') },
        { op: 'upsert', table: 'persons', row: person('y') },
      ],
    })
    expect(repo.snapshot().ties).toHaveLength(1)
  })

  it('solo puede haber un "yo" y un círculo principal por persona', () => {
    repo.apply(seed)
    expect(() =>
      repo.apply({ label: 'x', ops: [{ op: 'upsert', table: 'persons', row: person('b', { isMe: true }) }] }),
    ).toThrow()
    expect(() =>
      repo.apply({
        label: 'x',
        ops: [
          { op: 'upsert', table: 'circles', row: circle('c2') },
          { op: 'upsert', table: 'memberships', row: membership('b', 'c2', true) },
        ],
      }),
    ).toThrow()
  })

  it('los nombres de círculo son únicos sin distinguir mayúsculas', () => {
    repo.apply({ label: 'x', ops: [{ op: 'upsert', table: 'circles', row: circle('c1', { name: 'Cole' }) }] })
    expect(() =>
      repo.apply({
        label: 'x',
        ops: [{ op: 'upsert', table: 'circles', row: circle('c2', { name: 'cole' }) }],
      }),
    ).toThrow()
  })

  it(`limita el historial a ${HISTORY_LIMIT} pasos`, () => {
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) {
      repo.apply({ label: `p${i}`, ops: [{ op: 'upsert', table: 'persons', row: person(`p${i}`) }] })
    }
    let undos = 0
    while (repo.undo()) undos++
    expect(undos).toBe(HISTORY_LIMIT)
    expect(repo.snapshot().persons).toHaveLength(5)
  })

  it('replaceAll sustituye todo y vacía el historial', () => {
    repo.apply(seed)
    const next = applyOps(emptySnapshot(), [
      { op: 'upsert', table: 'persons', row: person('n1') },
      { op: 'upsert', table: 'circles', row: circle('k1') },
      { op: 'upsert', table: 'circles', row: circle('k2', { parentId: 'k1' }) },
    ])
    repo.replaceAll(next)
    expect(sorted(repo.snapshot())).toEqual(sorted(next))
    expect(repo.history()).toEqual({ undoLabel: null, redoLabel: null })
  })

  it('replaceAll con datos incoherentes no borra nada', () => {
    repo.apply(seed)
    const before = sorted(repo.snapshot())
    const broken = applyOps(emptySnapshot(), [{ op: 'upsert', table: 'ties', row: tie('t', 'a', 'b') }])
    expect(() => repo.replaceAll(broken)).toThrow()
    expect(sorted(repo.snapshot())).toEqual(before)
  })

  it('guarda y lee preferencias de vista sin tocar el historial', () => {
    expect(repo.getViewState('red')).toBeNull()
    repo.setViewState('red', { hidden: ['a'], min: -2 })
    repo.setViewState('red', { hidden: ['b'], min: 0 })
    expect(repo.getViewState('red')).toEqual({ hidden: ['b'], min: 0 })
    expect(repo.history()).toEqual({ undoLabel: null, redoLabel: null })
  })

  it('migra una base de datos v1 a la última versión conservando la genealogía', async () => {
    const { mkdtempSync, rmSync } = await import('node:fs')
    const { tmpdir } = await import('node:os')
    const { join } = await import('node:path')
    const { DatabaseSync } = await import('node:sqlite')
    const { MIGRATIONS } = await import('@main/db/migrations')
    const dir = mkdtempSync(join(tmpdir(), 'sg-mig-'))
    const path = join(dir, 'v1.db')
    const old = new DatabaseSync(path)
    old.exec(MIGRATIONS[0] ?? '')
    old.exec('PRAGMA user_version = 1')
    old.exec(
      `INSERT INTO persons (id, name, gender, created_at, updated_at) VALUES ('a','A','x','t','t'), ('b','B','x','t','t')`,
    )
    old.exec(`INSERT INTO family_links (id, kind, a, b) VALUES ('f1', 'parent', 'a', 'b')`)
    old.close()
    const migrated = new Repo(path)
    expect(migrated.snapshot().familyLinks).toEqual([
      { id: 'f1', kind: 'parent', a: 'a', b: 'b', status: null },
    ])
    migrated.apply({
      label: 'hermanos',
      ops: [
        {
          op: 'upsert',
          table: 'familyLinks',
          row: { id: 'f2', kind: 'sibling', a: 'a', b: 'b', status: null },
        },
      ],
    })
    expect(migrated.snapshot().familyLinks).toHaveLength(2)
    migrated.close()
    rmSync(dir, { recursive: true, force: true })
  })
})
