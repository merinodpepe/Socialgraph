/** Utilidades de cumpleaños. Las fechas son 'AAAA-MM-DD' (sin hora, sin zona horaria). */
import type { Person } from '@shared/schema'

interface Ymd {
  y: number
  m: number
  d: number
}

export function parseYmd(value: string): Ymd | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const date = new Date(Date.UTC(y, m - 1, d))
  return date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? { y, m, d } : null
}

export function todayYmd(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0
const dayNumber = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d) / 86_400_000

/** El cumpleaños de un año concreto (el 29 de febrero se celebra el 28 en años no bisiestos). */
function birthdayIn(year: number, b: Ymd): number {
  const d = b.m === 2 && b.d === 29 && !isLeap(year) ? 28 : b.d
  return dayNumber(year, b.m, d)
}

export function age(birthday: string, today: string): number | null {
  const b = parseYmd(birthday)
  const t = parseYmd(today)
  if (!b || !t) return null
  const turned = dayNumber(t.y, t.m, t.d) >= birthdayIn(t.y, b)
  return t.y - b.y - (turned ? 0 : 1)
}

/** Días hasta el próximo cumpleaños (0 = hoy). */
export function daysUntilBirthday(birthday: string, today: string): number | null {
  const b = parseYmd(birthday)
  const t = parseYmd(today)
  if (!b || !t) return null
  const now = dayNumber(t.y, t.m, t.d)
  const thisYear = birthdayIn(t.y, b)
  return thisYear >= now ? thisYear - now : birthdayIn(t.y + 1, b) - now
}

export interface UpcomingBirthday {
  person: Person
  inDays: number
  /** Años que cumple (si se conoce el año de nacimiento). */
  turns: number | null
}

export function upcomingBirthdays(
  persons: readonly Person[],
  today: string,
  withinDays: number,
): UpcomingBirthday[] {
  const result: UpcomingBirthday[] = []
  for (const person of persons) {
    if (!person.birthday) continue
    const inDays = daysUntilBirthday(person.birthday, today)
    if (inDays === null || inDays > withinDays) continue
    const current = age(person.birthday, today)
    result.push({ person, inDays, turns: current === null ? null : inDays === 0 ? current : current + 1 })
  }
  return result.sort((a, b) => a.inDays - b.inDays || a.person.name.localeCompare(b.person.name, 'es'))
}

export function describeInDays(days: number): string {
  if (days === 0) return 'hoy'
  if (days === 1) return 'mañana'
  return `en ${days} días`
}
