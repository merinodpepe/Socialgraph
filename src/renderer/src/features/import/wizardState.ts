/** Estado puro del asistente de importación (sin React), para poder probarlo aislado. */
import {
  type Classification,
  type ImportPlan,
  type ParentChoice,
  type PlanCircle,
  proposeParents,
} from '@domain/legacy-import/analyze'
import type { SelectOption } from '@renderer/ui/Select'
import { TIE_TYPE_LABELS, TIE_TYPES } from '@shared/schema'

export const CLASSIFICATION_OPTIONS: SelectOption[] = [
  ...TIE_TYPES.map((t) => ({ value: `tie:${t}`, label: TIE_TYPE_LABELS[t] })),
  { value: 'parent', label: 'Padre / madre (árbol familiar)' },
  { value: 'partner:pareja', label: 'Pareja (árbol familiar)' },
  { value: 'partner:casados', label: 'Matrimonio (árbol familiar)' },
  { value: 'sibling', label: 'Hermanos (árbol familiar)' },
]

export function classificationValue(c: Classification): string {
  if (c.kind === 'tie') return `tie:${c.type}`
  if (c.kind === 'partner') return `partner:${c.status}`
  return c.kind
}

export function parseClassification(value: string): Classification {
  if (value === 'parent') return { kind: 'parent' }
  if (value === 'sibling') return { kind: 'sibling' }
  if (value === 'partner:pareja' || value === 'partner:casados') {
    return { kind: 'partner', status: value === 'partner:pareja' ? 'pareja' : 'casados' }
  }
  const type = TIE_TYPES.find((t) => `tie:${t}` === value)
  if (!type) throw new Error(`Clasificación desconocida: ${value}`)
  return { kind: 'tie', type }
}

export type ParentOverride = 'flip' | 'exclude'

export interface ResolvedParent extends ParentChoice {
  excluded: boolean
  flipped: boolean
}

/**
 * Propuesta de padres según las reglas actuales, con las correcciones del usuario encima.
 * Las correcciones van por índice de arista, así sobreviven a cambios en las reglas.
 */
export function resolveParents(
  plan: ImportPlan,
  rules: ReadonlyMap<string, Classification>,
  overrides: ReadonlyMap<number, ParentOverride>,
): ResolvedParent[] {
  return proposeParents(plan, rules).map((c) => {
    const o = overrides.get(c.edgeIndex)
    const flipped = o === 'flip'
    return {
      ...c,
      parentKey: flipped ? c.childKey : c.parentKey,
      childKey: flipped ? c.parentKey : c.childKey,
      excluded: o === 'exclude',
      flipped,
    }
  })
}

/** Círculos en orden de árbol (cada padre seguido de sus hijos) con su profundidad. */
export function circleTree(
  circles: readonly PlanCircle[],
  parents: ReadonlyMap<string, string | null>,
): Array<{ circle: PlanCircle; depth: number }> {
  const children = new Map<string | null, PlanCircle[]>()
  const keys = new Set(circles.map((c) => c.key))
  for (const c of circles) {
    const p = parents.get(c.key) ?? null
    const parent = p && keys.has(p) ? p : null
    children.set(parent, [...(children.get(parent) ?? []), c])
  }
  const out: Array<{ circle: PlanCircle; depth: number }> = []
  const seen = new Set<string>()
  const walk = (parent: string | null, depth: number) => {
    const list = [...(children.get(parent) ?? [])].sort((a, b) => a.name.localeCompare(b.name, 'es'))
    for (const c of list) {
      if (seen.has(c.key)) continue
      seen.add(c.key)
      out.push({ circle: c, depth })
      walk(c.key, depth + 1)
    }
  }
  walk(null, 0)
  return out
}
