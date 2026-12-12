import type { SQLInputValue, SQLOutputValue } from 'node:sqlite'
import {
  CircleSchema,
  FamilyLinkSchema,
  LayoutPosSchema,
  MembershipSchema,
  PersonSchema,
  type Row,
  type TableName,
  TieSchema,
} from '@shared/schema'
import type { z } from 'zod'

/** value: se guarda tal cual · bool: 0/1 · json: texto JSON */
type ColumnKind = 'value' | 'bool' | 'json'

interface TableSpec<T extends TableName> {
  sql: string
  columns: ReadonlyArray<readonly [keyof Row<T> & string, string, ColumnKind]>
  schema: z.ZodType<Row<T>>
}

type Specs = { [T in TableName]: TableSpec<T> }

/** Correspondencia entre las filas TypeScript (camelCase) y las columnas SQL (snake_case). */
export const TABLES: Specs = {
  persons: {
    sql: 'persons',
    schema: PersonSchema,
    columns: [
      ['id', 'id', 'value'],
      ['name', 'name', 'value'],
      ['nickname', 'nickname', 'value'],
      ['gender', 'gender', 'value'],
      ['isMe', 'is_me', 'bool'],
      ['photoPath', 'photo_path', 'value'],
      ['birthday', 'birthday', 'value'],
      ['notes', 'notes', 'value'],
      ['phone', 'phone', 'value'],
      ['email', 'email', 'value'],
      ['socials', 'socials', 'json'],
      ['tags', 'tags', 'json'],
      ['createdAt', 'created_at', 'value'],
      ['updatedAt', 'updated_at', 'value'],
    ],
  },
  circles: {
    sql: 'circles',
    schema: CircleSchema,
    columns: [
      ['id', 'id', 'value'],
      ['name', 'name', 'value'],
      ['color', 'color', 'value'],
      ['parentId', 'parent_id', 'value'],
      ['sort', 'sort', 'value'],
    ],
  },
  memberships: {
    sql: 'memberships',
    schema: MembershipSchema,
    columns: [
      ['id', 'id', 'value'],
      ['personId', 'person_id', 'value'],
      ['circleId', 'circle_id', 'value'],
      ['isPrimary', 'is_primary', 'bool'],
    ],
  },
  familyLinks: {
    sql: 'family_links',
    schema: FamilyLinkSchema,
    columns: [
      ['id', 'id', 'value'],
      ['kind', 'kind', 'value'],
      ['a', 'a', 'value'],
      ['b', 'b', 'value'],
      ['status', 'status', 'value'],
    ],
  },
  ties: {
    sql: 'ties',
    schema: TieSchema,
    columns: [
      ['id', 'id', 'value'],
      ['a', 'a', 'value'],
      ['b', 'b', 'value'],
      ['type', 'type', 'value'],
      ['closeness', 'closeness', 'value'],
      ['label', 'label', 'value'],
      ['contextCircleId', 'context_circle_id', 'value'],
      ['sinceYear', 'since_year', 'value'],
      ['notes', 'notes', 'value'],
    ],
  },
  layout: {
    sql: 'layout',
    schema: LayoutPosSchema,
    columns: [
      ['id', 'id', 'value'],
      ['view', 'view', 'value'],
      ['personId', 'person_id', 'value'],
      ['x', 'x', 'value'],
      ['y', 'y', 'value'],
      ['pinned', 'pinned', 'bool'],
    ],
  },
}

/**
 * Orden seguro para insertar (los padres antes que los hijos). Para borrar se recorre al revés.
 * Las claves foráneas se comprueban al final de cada transacción, pero así también es legible.
 */
export const INSERT_ORDER = ['persons', 'circles', 'memberships', 'familyLinks', 'ties', 'layout'] as const

export function encodeRow<T extends TableName>(table: T, row: Row<T>): SQLInputValue[] {
  return TABLES[table].columns.map(([key, , kind]) => {
    const value: unknown = row[key]
    if (kind === 'bool') return value ? 1 : 0
    if (kind === 'json') return JSON.stringify(value)
    if (value === null || typeof value === 'string' || typeof value === 'number') return value
    throw new Error(`Valor no guardable en ${table}.${key}`)
  })
}

export function decodeRow<T extends TableName>(table: T, raw: Record<string, SQLOutputValue>): Row<T> {
  const spec = TABLES[table]
  const obj: Record<string, unknown> = {}
  for (const [key, col, kind] of spec.columns) {
    const value = raw[col]
    obj[key] = kind === 'bool' ? value === 1 : kind === 'json' ? JSON.parse(String(value)) : value
  }
  return spec.schema.parse(obj)
}
