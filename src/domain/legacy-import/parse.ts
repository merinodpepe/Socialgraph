/** Lectura tolerante del JSON de la alfa (y detección del formato propio de exportación). */
import { ExportFileSchema, type Snapshot } from '@shared/schema'
import { z } from 'zod'

const legacyId = z.union([z.string(), z.number()]).transform(String)
const endpoint = z.union([legacyId, z.object({ id: legacyId }).transform((o) => o.id)])

const LegacyNodeSchema = z.object({
  id: legacyId,
  label: z.string().optional(),
  group: z.string().optional(),
  x: z.number().optional(),
  y: z.number().optional(),
  attributes: z.object({ color: z.string().optional(), size: z.number().optional() }).optional(),
})

const LegacyEdgeSchema = z
  .object({
    source: endpoint.optional(),
    from: endpoint.optional(),
    target: endpoint.optional(),
    to: endpoint.optional(),
    label: z.string().optional(),
    weight: z.number().nullable().optional(),
    specialType: z.string().optional(),
    _specialType: z.string().optional(),
  })
  .transform((e, ctx) => {
    const source = e.source ?? e.from
    const target = e.target ?? e.to
    if (source === undefined || target === undefined) {
      ctx.addIssue({ code: 'custom', message: 'Arista sin origen o destino' })
      return z.NEVER
    }
    return {
      source,
      target,
      label: e.label?.trim() ?? '',
      weight: e.weight ?? null,
      specialType: e.specialType ?? e._specialType ?? null,
    }
  })

export const LegacyFileSchema = z.object({
  nodes: z.array(LegacyNodeSchema),
  edges: z.array(LegacyEdgeSchema).default([]),
  colors: z.record(z.string(), z.string()).optional(),
})

export type LegacyFile = z.infer<typeof LegacyFileSchema>
export type LegacyNode = LegacyFile['nodes'][number]
export type LegacyEdge = LegacyFile['edges'][number]

export type ParsedImport = { kind: 'native'; snapshot: Snapshot } | { kind: 'legacy'; file: LegacyFile }

export class ImportFormatError extends Error {}

export function parseImportFile(text: string): ParsedImport {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    throw new ImportFormatError('El archivo no es un JSON válido.')
  }
  const native = ExportFileSchema.safeParse(json)
  if (native.success) return { kind: 'native', snapshot: native.data.data }

  const legacy = LegacyFileSchema.safeParse(json)
  if (!legacy.success) {
    const issue = legacy.error.issues[0]
    const where = issue?.path.join('.') || 'raíz'
    throw new ImportFormatError(
      `No reconozco el formato del archivo (${where}: ${issue?.message ?? 'inválido'}).`,
    )
  }
  const ids = new Set(legacy.data.nodes.map((n) => n.id))
  if (ids.size !== legacy.data.nodes.length) throw new ImportFormatError('Hay nodos con el mismo id.')
  const broken = legacy.data.edges.filter((e) => !ids.has(e.source) || !ids.has(e.target))
  if (broken.length) {
    throw new ImportFormatError(`Hay ${broken.length} aristas que apuntan a nodos que no existen.`)
  }
  return { kind: 'legacy', file: legacy.data }
}
