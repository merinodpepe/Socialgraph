/**
 * Modelo de datos. Los esquemas zod son la única fuente: de ellos salen los tipos TypeScript
 * y la validación de todo lo que cruza el IPC o entra desde un archivo.
 */
import { z } from 'zod'

export const GENDERS = ['m', 'f', 'x'] as const
export type Gender = (typeof GENDERS)[number]

export const TIE_TYPES = [
  'amistad',
  'pareja',
  'ex_pareja',
  'lio',
  'sexo',
  'companero',
  'conocido',
  'familiar',
] as const
export type TieType = (typeof TIE_TYPES)[number]

export const TIE_TYPE_LABELS: Record<TieType, string> = {
  amistad: 'Amistad',
  pareja: 'Pareja',
  ex_pareja: 'Ex pareja',
  lio: 'Lío',
  sexo: 'Sexo',
  companero: 'Compañero/a',
  conocido: 'Conocido/a',
  familiar: 'Familiar',
}

export const FAMILY_KINDS = ['parent', 'partner', 'sibling'] as const
export const PARTNER_STATUSES = ['pareja', 'casados', 'ex'] as const

export const CLOSENESS_MIN = -5
export const CLOSENESS_MAX = 5

const id = z.string().min(1)
const hexColor = z.string().regex(/^#[0-9a-f]{6}$/i, 'Color hexadecimal #rrggbb')
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha AAAA-MM-DD')

export const PersonSchema = z.object({
  id,
  name: z.string().trim().min(1),
  nickname: z.string().nullable(),
  gender: z.enum(GENDERS),
  isMe: z.boolean(),
  photoPath: z.string().nullable(),
  birthday: isoDate.nullable(),
  notes: z.string(),
  phone: z.string().nullable(),
  email: z.string().nullable(),
  socials: z.record(z.string(), z.string()),
  tags: z.array(z.string()),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export const CircleSchema = z.object({
  id,
  name: z.string().trim().min(1),
  color: hexColor,
  parentId: id.nullable(),
  sort: z.number().int(),
})

export const MembershipSchema = z.object({
  id,
  personId: id,
  circleId: id,
  isPrimary: z.boolean(),
})

/**
 * Solo hechos genealógicos; el resto de parentescos se calcula.
 * parent: `a` es padre o madre de `b` · partner: pareja · sibling: hermanos (aunque no se sepa quiénes son sus padres).
 */
export const FamilyLinkSchema = z
  .object({
    id,
    kind: z.enum(FAMILY_KINDS),
    a: id,
    b: id,
    status: z.enum(PARTNER_STATUSES).nullable(),
  })
  .refine((l) => l.a !== l.b, 'Un vínculo familiar necesita dos personas distintas')

export const TieSchema = z
  .object({
    id,
    a: id,
    b: id,
    type: z.enum(TIE_TYPES),
    /** Cercanía de -5 (muy mala) a 5 (muy cercana). null = sin valorar. */
    closeness: z.number().min(CLOSENESS_MIN).max(CLOSENESS_MAX).nullable(),
    /** Etiqueta libre ("mejor amiga", "primo 2do"…). Se conserva la del JSON antiguo. */
    label: z.string(),
    contextCircleId: id.nullable(),
    sinceYear: z.number().int().nullable(),
    notes: z.string(),
  })
  .refine((t) => t.a !== t.b, 'Un vínculo necesita dos personas distintas')

export const LayoutPosSchema = z.object({
  id,
  view: z.string().min(1),
  personId: id,
  x: z.number().finite(),
  y: z.number().finite(),
  pinned: z.boolean(),
})

export type Person = z.infer<typeof PersonSchema>
export type Circle = z.infer<typeof CircleSchema>
export type Membership = z.infer<typeof MembershipSchema>
export type FamilyLink = z.infer<typeof FamilyLinkSchema>
export type Tie = z.infer<typeof TieSchema>
export type LayoutPos = z.infer<typeof LayoutPosSchema>

export const SnapshotSchema = z.object({
  persons: z.array(PersonSchema),
  circles: z.array(CircleSchema),
  memberships: z.array(MembershipSchema),
  familyLinks: z.array(FamilyLinkSchema),
  ties: z.array(TieSchema),
  layout: z.array(LayoutPosSchema),
})
export type Snapshot = z.infer<typeof SnapshotSchema>
export type TableName = keyof Snapshot
export type Row<T extends TableName> = Snapshot[T][number]

export const TABLE_NAMES = [
  'persons',
  'circles',
  'memberships',
  'familyLinks',
  'ties',
  'layout',
] as const satisfies readonly TableName[]

export function emptySnapshot(): Snapshot {
  return { persons: [], circles: [], memberships: [], familyLinks: [], ties: [], layout: [] }
}

/** Una operación sobre una fila. Todo cambio en los datos es una lista de estas. */
export const OpSchema = z.union([
  z.object({ op: z.literal('upsert'), table: z.literal('persons'), row: PersonSchema }),
  z.object({ op: z.literal('upsert'), table: z.literal('circles'), row: CircleSchema }),
  z.object({ op: z.literal('upsert'), table: z.literal('memberships'), row: MembershipSchema }),
  z.object({ op: z.literal('upsert'), table: z.literal('familyLinks'), row: FamilyLinkSchema }),
  z.object({ op: z.literal('upsert'), table: z.literal('ties'), row: TieSchema }),
  z.object({ op: z.literal('upsert'), table: z.literal('layout'), row: LayoutPosSchema }),
  z.object({ op: z.literal('delete'), table: z.enum(TABLE_NAMES), id }),
])
export type Op = z.infer<typeof OpSchema>

export const CommandSchema = z.object({
  label: z.string().min(1),
  ops: z.array(OpSchema).min(1),
})
export type Command = z.infer<typeof CommandSchema>

/** Formato de exportación propio (distinto del JSON antiguo de la alfa). */
export const EXPORT_FORMAT = 'social-graph'
export const EXPORT_VERSION = 1

export const ExportFileSchema = z.object({
  format: z.literal(EXPORT_FORMAT),
  version: z.literal(EXPORT_VERSION),
  exportedAt: z.string(),
  data: SnapshotSchema,
})
export type ExportFile = z.infer<typeof ExportFileSchema>
