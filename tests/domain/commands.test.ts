import {
  addToCircle,
  type Ctx,
  createCircle,
  createCircleWith,
  createPerson,
  createTie,
  DomainError,
  deleteCircle,
  deletePerson,
  deleteTie,
  linkParent,
  linkPartners,
  linkSiblings,
  moveNodes,
  removeFromCircle,
  setPrimaryCircle,
  unlinkFamily,
  updateCircle,
  updatePerson,
  updateTie,
} from '@domain/commands'
import { Repo } from '@main/db/repo'
import { applyOps } from '@shared/ops'
import { type Command, emptySnapshot, type Snapshot } from '@shared/schema'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { sorted } from '../fixtures'

let repo: Repo
let memory: Snapshot
let counter: number
const ctx: Ctx = { now: () => '2026-09-26T12:00:00.000Z', newId: () => `id${++counter}` }

/** Aplica en la base de datos y en memoria, y comprueba que siguen iguales. */
function run(command: Command): void {
  memory = applyOps(memory, repo.apply(command).ops)
  expect(sorted(memory)).toEqual(sorted(repo.snapshot()))
}

/**
 * Ejecuta el comando, lo deshace (todo vuelve a estar como antes) y lo rehace
 * (todo vuelve a quedar como tras ejecutarlo). Al terminar, el comando queda aplicado.
 */
function runAndUndo(command: Command): void {
  const before = sorted(repo.snapshot())
  run(command)
  const after = sorted(repo.snapshot())
  memory = applyOps(memory, repo.undo()?.ops ?? [])
  expect(sorted(repo.snapshot())).toEqual(before)
  expect(sorted(memory)).toEqual(before)
  memory = applyOps(memory, repo.redo()?.ops ?? [])
  expect(sorted(repo.snapshot())).toEqual(after)
  expect(sorted(memory)).toEqual(after)
}

beforeEach(() => {
  repo = new Repo(':memory:')
  memory = emptySnapshot()
  counter = 0
})

afterEach(() => repo.close())

function setup() {
  const fam = createCircle(memory, { name: 'Familia', color: '#2ecc71' }, ctx)
  run(fam.command)
  const uni = createCircle(memory, { name: 'Uni', color: '#3498db' }, ctx)
  run(uni.command)
  const ana = createPerson({ name: 'Ana', circleIds: [fam.circleId, uni.circleId] }, ctx)
  run(ana.command)
  const bea = createPerson(
    { name: 'Bea', circleIds: [uni.circleId], position: { view: 'red', x: 1, y: 2 } },
    ctx,
  )
  run(bea.command)
  const t = createTie(
    memory,
    { a: ana.personId, b: bea.personId, type: 'amistad', closeness: 4, contextCircleId: uni.circleId },
    ctx,
  )
  run(t.command)
  return { fam: fam.circleId, uni: uni.circleId, ana: ana.personId, bea: bea.personId, tie: t.tieId }
}

describe('comandos', () => {
  it('createPerson crea la persona, sus círculos (el primero principal) y su posición', () => {
    const { ana, bea, fam } = setup()
    expect(memory.memberships.filter((m) => m.personId === ana)).toEqual([
      expect.objectContaining({ circleId: fam, isPrimary: true }),
      expect.objectContaining({ isPrimary: false }),
    ])
    expect(memory.layout).toEqual([expect.objectContaining({ personId: bea, x: 1, y: 2, view: 'red' })])
    expect(() => createPerson({ name: '   ' }, ctx)).toThrow(DomainError)
  })

  it('updatePerson cambia campos y la fecha de actualización', () => {
    const { ana } = setup()
    const prev = memory.persons.find((p) => p.id === ana)
    if (!prev) throw new Error('falta Ana')
    runAndUndo(updatePerson(prev, { name: 'Ana María', gender: 'f' }, ctx))
    expect(memory.persons.find((p) => p.id === ana)?.name).toBe('Ana María')
  })

  it('deletePerson borra también sus vínculos, círculos, genealogía y posiciones, y se puede deshacer', () => {
    const { ana, bea } = setup()
    const papa = createPerson({ name: 'Papá' }, ctx)
    run(papa.command)
    run(linkParent(memory, papa.personId, bea, ctx))
    runAndUndo(deletePerson(memory, bea))
    expect(memory.persons.map((p) => p.name).sort()).toEqual(['Ana', 'Papá'])
    expect(memory.ties).toEqual([])
    expect(memory.familyLinks).toEqual([])
    expect(memory.layout).toEqual([])
    expect(memory.memberships.every((m) => m.personId === ana)).toBe(true)
  })

  it('los nombres de círculo no se repiten (sin distinguir mayúsculas)', () => {
    setup()
    expect(() => createCircle(memory, { name: 'familia', color: '#000000' }, ctx)).toThrow(DomainError)
  })

  it('updateCircle impide bucles en la jerarquía', () => {
    const { fam, uni } = setup()
    const f = memory.circles.find((c) => c.id === fam)
    const u = memory.circles.find((c) => c.id === uni)
    if (!f || !u) throw new Error('faltan círculos')
    run(updateCircle(memory, u, { parentId: fam }))
    expect(() => updateCircle(memory, f, { parentId: uni })).toThrow(DomainError)
    expect(() => updateCircle(memory, f, { parentId: fam })).toThrow(DomainError)
  })

  it('deleteCircle sube los subcírculos, quita pertenencias, promueve otro principal y limpia contextos', () => {
    const { fam, uni, ana, tie } = setup()
    const sub = createCircle(memory, { name: 'Materna', color: '#111111', parentId: fam }, ctx)
    run(sub.command)
    runAndUndo(deleteCircle(memory, fam))
    expect(memory.circles.find((c) => c.id === sub.circleId)?.parentId).toBeNull()
    expect(memory.memberships.filter((m) => m.personId === ana)).toEqual([
      expect.objectContaining({ circleId: uni, isPrimary: true }),
    ])
    run(deleteCircle(memory, uni))
    expect(memory.ties.find((t) => t.id === tie)?.contextCircleId).toBeNull()
  })

  it('addToCircle / removeFromCircle / setPrimaryCircle', () => {
    const { fam, uni, bea } = setup()
    runAndUndo(addToCircle(memory, bea, fam))
    expect(() => addToCircle(memory, bea, fam)).toThrow(DomainError)
    runAndUndo(setPrimaryCircle(memory, bea, fam))
    expect(
      memory.memberships.filter((m) => m.personId === bea && m.isPrimary).map((m) => m.circleId),
    ).toEqual([fam])
    runAndUndo(removeFromCircle(memory, bea, fam))
    expect(memory.memberships.filter((m) => m.personId === bea)).toEqual([
      expect.objectContaining({ circleId: uni, isPrimary: true }),
    ])
  })

  it('createTie / updateTie / deleteTie', () => {
    const { ana, bea, tie } = setup()
    expect(() => createTie(memory, { a: ana, b: ana, type: 'amistad', closeness: 1 }, ctx)).toThrow(
      DomainError,
    )
    const prev = memory.ties.find((t) => t.id === tie)
    if (!prev) throw new Error('falta el vínculo')
    runAndUndo(updateTie(prev, { closeness: -3, type: 'conocido' }))
    const lio = createTie(memory, { a: ana, b: bea, type: 'lio', closeness: null }, ctx)
    runAndUndo(lio.command)
    expect(memory.ties).toHaveLength(2)
    runAndUndo(deleteTie(memory, tie))
  })

  it('linkParent valida: sin bucles, máximo dos padres, sin duplicados', () => {
    const { ana, bea } = setup()
    const abuela = createPerson({ name: 'Abuela' }, ctx)
    run(abuela.command)
    const otro = createPerson({ name: 'Otro' }, ctx)
    run(otro.command)
    runAndUndo(linkParent(memory, abuela.personId, ana, ctx))
    run(linkParent(memory, ana, bea, ctx))
    expect(() => linkParent(memory, bea, abuela.personId, ctx)).toThrow(/bucle/)
    expect(() => linkParent(memory, abuela.personId, ana, ctx)).toThrow(/ya es/)
    run(linkParent(memory, otro.personId, bea, ctx))
    expect(() => linkParent(memory, abuela.personId, bea, ctx)).toThrow(/2 padres/)
    expect(() => linkParent(memory, ana, ana, ctx)).toThrow(DomainError)
  })

  it('linkPartners crea o actualiza la pareja y unlinkFamily la quita', () => {
    const { ana, bea } = setup()
    run(linkPartners(memory, ana, bea, 'pareja', ctx))
    run(linkPartners(memory, bea, ana, 'casados', ctx))
    expect(memory.familyLinks).toEqual([expect.objectContaining({ kind: 'partner', status: 'casados' })])
    const link = memory.familyLinks[0]
    if (!link) throw new Error('falta la pareja')
    runAndUndo(unlinkFamily(memory, link.id))
  })

  it('moveNodes guarda posiciones y conserva si estaban fijadas', () => {
    const { ana, bea } = setup()
    run(moveNodes(memory, 'red', [{ personId: bea, x: 5, y: 5, pinned: true }]))
    runAndUndo(
      moveNodes(memory, 'red', [
        { personId: ana, x: 0, y: 0 },
        { personId: bea, x: 9, y: 9 },
      ]),
    )
    run(moveNodes(memory, 'red', [{ personId: bea, x: 9, y: 9 }]))
    expect(memory.layout.find((l) => l.personId === bea)).toEqual(
      expect.objectContaining({ x: 9, y: 9, pinned: true }),
    )
  })

  it('linkSiblings: sin duplicados ni hermanos que sean antepasados', () => {
    const { ana, bea } = setup()
    runAndUndo(linkSiblings(memory, ana, bea, ctx))
    expect(() => linkSiblings(memory, bea, ana, ctx)).toThrow(/ya son hermanos/)
    const hija = createPerson({ name: 'Hija' }, ctx)
    run(hija.command)
    run(linkParent(memory, ana, hija.personId, ctx))
    expect(() => linkSiblings(memory, ana, hija.personId, ctx)).toThrow(/antepasado/)
  })

  it('createCircleWith crea el círculo con sus miembros en un solo paso', () => {
    const { ana, bea } = setup()
    const { command, circleId } = createCircleWith(
      memory,
      { name: 'Pádel', color: '#123456' },
      [ana, bea],
      ctx,
    )
    runAndUndo(command)
    expect(
      memory.memberships
        .filter((m) => m.circleId === circleId)
        .map((m) => m.personId)
        .sort(),
    ).toEqual([ana, bea].sort())
    // Ana ya tenía principal; Bea también: ninguno cambia su círculo principal.
    expect(memory.memberships.filter((m) => m.circleId === circleId && m.isPrimary)).toHaveLength(0)
  })
})
