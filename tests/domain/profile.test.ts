import { profileCompleteness } from '@domain/completeness'
import { age, daysUntilBirthday, describeInDays, parseYmd, upcomingBirthdays } from '@domain/dates'
import { parseInline, parseMarkdown } from '@domain/markdown'
import { applyOps } from '@shared/ops'
import { emptySnapshot } from '@shared/schema'
import { describe, expect, it } from 'vitest'
import { circle, membership, person } from '../fixtures'

describe('fechas y cumpleaños', () => {
  it('valida fechas reales', () => {
    expect(parseYmd('2024-02-29')).toEqual({ y: 2024, m: 2, d: 29 })
    expect(parseYmd('2023-02-29')).toBeNull()
    expect(parseYmd('2023-13-01')).toBeNull()
    expect(parseYmd('23-1-1')).toBeNull()
  })

  it('edad: cumple el día exacto, no antes', () => {
    expect(age('2000-09-26', '2026-09-25')).toBe(25)
    expect(age('2000-09-26', '2026-09-26')).toBe(26)
    expect(age('nope', '2026-09-26')).toBeNull()
  })

  it('días hasta el próximo cumpleaños, cruzando el año', () => {
    expect(daysUntilBirthday('1990-09-26', '2026-09-26')).toBe(0)
    expect(daysUntilBirthday('1990-09-27', '2026-09-26')).toBe(1)
    expect(daysUntilBirthday('1990-01-01', '2026-12-31')).toBe(1)
    expect(daysUntilBirthday('1990-09-25', '2026-09-26')).toBe(364)
  })

  it('29 de febrero: se celebra el 28 en años no bisiestos', () => {
    expect(daysUntilBirthday('2004-02-29', '2027-02-28')).toBe(0)
    expect(age('2004-02-29', '2027-02-28')).toBe(23)
    expect(daysUntilBirthday('2004-02-29', '2028-02-28')).toBe(1)
  })

  it('próximos cumpleaños ordenados, con los años que cumple', () => {
    const list = upcomingBirthdays(
      [
        person('a', { name: 'Ana', birthday: '1990-10-01' }),
        person('b', { name: 'Bea', birthday: '1995-09-26' }),
        person('c', { name: 'Carlos', birthday: '1980-12-25' }),
        person('d', { name: 'Dani' }),
      ],
      '2026-09-26',
      30,
    )
    expect(list.map((u) => [u.person.name, u.inDays, u.turns])).toEqual([
      ['Bea', 0, 31],
      ['Ana', 5, 36],
    ])
    expect(describeInDays(0)).toBe('hoy')
    expect(describeInDays(1)).toBe('mañana')
    expect(describeInDays(5)).toBe('en 5 días')
  })
})

describe('ficha completa', () => {
  it('cuenta lo que falta', () => {
    const empty = profileCompleteness(person('a'), emptySnapshot())
    expect(empty.ratio).toBe(0)
    expect(empty.missing).toEqual(['foto', 'género', 'cumpleaños', 'círculo', 'contacto', 'notas'])
    const snap = applyOps(emptySnapshot(), [
      { op: 'upsert', table: 'circles', row: circle('c') },
      { op: 'upsert', table: 'memberships', row: membership('a', 'c') },
    ])
    const full = profileCompleteness(
      person('a', { photoPath: 'a.jpg', gender: 'f', birthday: '2000-01-01', email: 'a@b.c', notes: 'hola' }),
      snap,
    )
    expect(full).toEqual({ ratio: 1, missing: [] })
  })
})

describe('markdown de las notas', () => {
  it('negrita, cursiva y enlaces', () => {
    expect(parseInline('**hola** *tú* [web](https://ej.com)')).toEqual([
      { kind: 'strong', text: 'hola' },
      { kind: 'text', text: ' ' },
      { kind: 'em', text: 'tú' },
      { kind: 'text', text: ' ' },
      { kind: 'link', text: 'web', href: 'https://ej.com' },
    ])
  })
  it('listas y párrafos', () => {
    const text = (l: { parts: { text: string }[] }) => l.parts.map((p) => p.text).join('')
    const blocks = parseMarkdown('a\nb\n\n- uno\n- dos\nc').map((b) =>
      b.kind === 'ul' ? ['ul', b.items.map(text)] : ['p', b.lines.map(text)],
    )
    expect(blocks).toEqual([
      ['p', ['a', 'b']],
      ['ul', ['uno', 'dos']],
      ['p', ['c']],
    ])
    const ids = parseMarkdown('a\n\n- x').flatMap((b) => [
      b.id,
      ...(b.kind === 'ul' ? b.items : b.lines).map((l) => l.id),
    ])
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('el HTML queda como texto y los enlaces javascript: no son enlaces', () => {
    expect(parseInline('<img src=x onerror=alert(1)>')).toEqual([
      { kind: 'text', text: '<img src=x onerror=alert(1)>' },
    ])
    expect(parseInline('[x](javascript:alert(1))').some((i) => i.kind === 'link')).toBe(false)
  })
})
