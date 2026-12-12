import type { Circle, Membership, Person, Snapshot, Tie } from '@shared/schema'

export function person(id: string, overrides: Partial<Person> = {}): Person {
  return {
    id,
    name: `Persona ${id}`,
    nickname: null,
    gender: 'x',
    isMe: false,
    photoPath: null,
    birthday: null,
    notes: '',
    phone: null,
    email: null,
    socials: {},
    tags: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

export function circle(id: string, overrides: Partial<Circle> = {}): Circle {
  return { id, name: `Círculo ${id}`, color: '#336699', parentId: null, sort: 0, ...overrides }
}

export function membership(personId: string, circleId: string, isPrimary = false): Membership {
  return { id: `${personId}:${circleId}`, personId, circleId, isPrimary }
}

export function tie(id: string, a: string, b: string, overrides: Partial<Tie> = {}): Tie {
  return {
    id,
    a,
    b,
    type: 'amistad',
    closeness: 3,
    label: '',
    contextCircleId: null,
    sinceYear: null,
    notes: '',
    ...overrides,
  }
}

/** Ordena cada tabla por id para comparar fotos sin depender del orden de inserción. */
export function sorted(s: Snapshot): Snapshot {
  const by = <R extends { id: string }>(rows: R[]) => [...rows].sort((x, y) => x.id.localeCompare(y.id))
  return {
    persons: by(s.persons),
    circles: by(s.circles),
    memberships: by(s.memberships),
    familyLinks: by(s.familyLinks),
    ties: by(s.ties),
    layout: by(s.layout),
  }
}
