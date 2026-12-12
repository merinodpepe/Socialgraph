/** Qué le falta a una ficha para estar completa (se muestra como indicador en el inspector). */
import type { Person, Snapshot } from '@shared/schema'

export interface Completeness {
  /** 0..1 */
  ratio: number
  missing: string[]
}

export function profileCompleteness(person: Person, snapshot: Snapshot): Completeness {
  const checks: Array<[boolean, string]> = [
    [person.photoPath !== null, 'foto'],
    [person.gender !== 'x', 'género'],
    [person.birthday !== null, 'cumpleaños'],
    [snapshot.memberships.some((m) => m.personId === person.id), 'círculo'],
    [!!person.phone || !!person.email || Object.keys(person.socials).length > 0, 'contacto'],
    [person.notes.trim().length > 0, 'notas'],
  ]
  const missing = checks.filter(([ok]) => !ok).map(([, label]) => label)
  return { ratio: (checks.length - missing.length) / checks.length, missing }
}
