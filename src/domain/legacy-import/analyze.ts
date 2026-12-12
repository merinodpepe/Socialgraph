/**
 * Analiza el JSON de la alfa y propone cómo convertirlo al modelo nuevo. No decide nada
 * irreversible: todo lo que propone (tipo de cada etiqueta, jerarquía de círculos,
 * dirección de padre/madre) se puede cambiar en el asistente antes de importar.
 */
import type { Gender, TieType } from '@shared/schema'
import { normalizeHex, paletteColor } from '../palette'
import type { LegacyFile } from './parse'

export type Classification =
  | { kind: 'tie'; type: TieType }
  | { kind: 'parent' }
  | { kind: 'partner'; status: 'pareja' | 'casados' }
  | { kind: 'sibling' }

export interface PlanPerson {
  key: string
  name: string
  isMe: boolean
  circleKeys: string[]
  primaryCircleKey: string | null
  x: number | null
  y: number | null
}

export interface PlanCircle {
  key: string
  name: string
  color: string
  memberKeys: string[]
  /** Variantes de escritura que se han unido (solo si había más de una). */
  mergedFrom: string[]
  /** Círculos que contienen a todos sus miembros y alguno más: candidatos a ser su círculo padre. */
  parentOptions: string[]
  suggestedParent: string | null
}

export interface PlanEdge {
  index: number
  source: string
  target: string
  label: string
  labelKey: string
  closeness: number | null
  special: 'lio' | 'sexo' | null
}

export interface LabelRule {
  key: string
  label: string
  count: number
  example: string
  suggestion: Classification
  /** true si ninguna regla reconoció la etiqueta y se usó la opción por defecto. */
  unrecognized: boolean
}

export interface ImportPlan {
  persons: PlanPerson[]
  circles: PlanCircle[]
  edges: PlanEdge[]
  labelRules: LabelRule[]
  warnings: string[]
}

export interface ParentChoice {
  edgeIndex: number
  parentKey: string
  childKey: string
  label: string
  /** Motivo por el que conviene revisar esta fila (o null si parece correcta). */
  note: string | null
}

const ME_GROUP = 'yo'
const CLOSENESS_LIMIT = 5

/** Clave para comparar textos: minúsculas, sin tildes, espacios normalizados. */
export function textKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

function capitalize(value: string): string {
  return value.charAt(0).toLocaleUpperCase('es') + value.slice(1)
}

function splitGroups(group: string | undefined): string[] {
  return (group ?? '')
    .split(',')
    .map((g) => g.trim())
    .filter(Boolean)
}

function mostCommon<T>(values: readonly T[]): T | undefined {
  const counts = new Map<T, number>()
  let best: T | undefined
  let bestCount = 0
  for (const v of values) {
    const c = (counts.get(v) ?? 0) + 1
    counts.set(v, c)
    if (c > bestCount) {
      best = v
      bestCount = c
    }
  }
  return best
}

// ── Clasificación de etiquetas ──────────────────────────────────────────────

const RULES: ReadonlyArray<readonly [RegExp, Classification]> = [
  [/^(padre|madre|hijo|hija)(\/(hijo|hija))?$/, { kind: 'parent' }],
  [/^matrimonio$/, { kind: 'partner', status: 'casados' }],
  [/^pareja$/, { kind: 'partner', status: 'pareja' }],
  [/^(exes|ex-?pareja)$/, { kind: 'tie', type: 'ex_pareja' }],
  [/^herman[oa]s?$/, { kind: 'sibling' }],
  [/(^|\W)(ex-?)?lio$/, { kind: 'tie', type: 'lio' }],
  [/^sexo$/, { kind: 'tie', type: 'sexo' }],
  [/(ex-?amig|ex-?hablar|mala relacion|tensio)/, { kind: 'tie', type: 'conocido' }],
  [
    /(famil|herman|prim[oa]|sobrin|\bti[oa]s?\b|abuel|cunad|suegr|matern|patern|niet[oa])/,
    { kind: 'tie', type: 'familiar' },
  ],
  [/(amig|bestie|infancia)/, { kind: 'tie', type: 'amistad' }],
  [/(conoc|concid|neutro)/, { kind: 'tie', type: 'conocido' }],
]

export function classifyLabel(
  labelKey: string,
  circleKeys: ReadonlySet<string>,
): { suggestion: Classification; unrecognized: boolean } {
  if (!labelKey) return { suggestion: { kind: 'tie', type: 'conocido' }, unrecognized: false }
  for (const [re, suggestion] of RULES) if (re.test(labelKey)) return { suggestion, unrecognized: false }
  // Una etiqueta que es el nombre de un grupo ("Uni", "Salle") indica dónde os conocisteis.
  if (circleKeys.has(labelKey)) return { suggestion: { kind: 'tie', type: 'amistad' }, unrecognized: false }
  return { suggestion: { kind: 'tie', type: 'conocido' }, unrecognized: true }
}

// ── Análisis ────────────────────────────────────────────────────────────────

export function analyzeLegacy(file: LegacyFile): ImportPlan {
  const warnings: string[] = []

  // Quién es "yo": el del grupo "Yo"; si nadie lo tiene, el nodo con id "1" (como hacía la alfa).
  const meNode =
    file.nodes.find((n) => splitGroups(n.group).some((g) => textKey(g) === ME_GROUP)) ??
    file.nodes.find((n) => n.id === '1')

  // Círculos: se unen las variantes de escritura ("cole" y "Cole").
  const spellings = new Map<string, string[]>()
  const members = new Map<string, string[]>()
  let withoutGroup = 0
  for (const node of file.nodes) {
    const groups = splitGroups(node.group).filter((g) => textKey(g) !== ME_GROUP)
    if (groups.length === 0 && node !== meNode) withoutGroup++
    for (const g of groups) {
      const key = textKey(g)
      spellings.set(key, [...(spellings.get(key) ?? []), g])
      const list = members.get(key) ?? []
      if (!list.includes(node.id)) list.push(node.id)
      members.set(key, list)
    }
  }
  if (withoutGroup) warnings.push(`${withoutGroup} personas no tenían ningún grupo.`)

  const legacyColors = new Map(
    Object.entries(file.colors ?? {}).map(([name, color]) => [textKey(name), normalizeHex(color)]),
  )
  const unusedColors = [...legacyColors.keys()].filter((k) => k !== ME_GROUP && !members.has(k)).length
  if (unusedColors) {
    warnings.push(`Se ignoran ${unusedColors} colores guardados de grupos que ya no existen.`)
  }
  if (file.nodes.some((n) => n.attributes?.size !== undefined)) {
    warnings.push(
      'Se ignora el tamaño guardado de cada nodo: ahora el tamaño se calcula (conexiones o importancia).',
    )
  }

  const nodeColor = new Map(file.nodes.map((n) => [n.id, normalizeHex(n.attributes?.color)]))
  const circleKeysSorted = [...members.keys()].sort()
  const nonMe = (ids: readonly string[]) => ids.filter((id) => id !== meNode?.id)

  const circles: PlanCircle[] = circleKeysSorted.map((key) => {
    const variants = spellings.get(key) ?? []
    const uniqueVariants = [...new Set(variants)]
    return {
      key,
      name: capitalize(mostCommon(variants) ?? key),
      color: '',
      memberKeys: members.get(key) ?? [],
      mergedFrom: uniqueVariants.length > 1 ? uniqueVariants : [],
      parentOptions: [],
      suggestedParent: null,
    }
  })
  for (const c of circles) {
    if (c.mergedFrom.length) warnings.push(`Grupos unidos: ${c.mergedFrom.join(' + ')} → ${c.name}`)
  }

  // Jerarquía: A puede estar dentro de B si todos los miembros de A están en B y B tiene alguno más.
  const memberSets = new Map(circles.map((c) => [c.key, new Set(nonMe(c.memberKeys))]))
  for (const c of circles) {
    const mine = memberSets.get(c.key) ?? new Set()
    if (mine.size === 0) continue
    const supersets = circles.filter((other) => {
      const theirs = memberSets.get(other.key) ?? new Set()
      return other.key !== c.key && theirs.size > mine.size && [...mine].every((m) => theirs.has(m))
    })
    supersets.sort((x, y) => (memberSets.get(x.key)?.size ?? 0) - (memberSets.get(y.key)?.size ?? 0))
    c.parentOptions = supersets.map((s) => s.key)
    c.suggestedParent = supersets[0]?.key ?? null
  }

  // Color real de cada círculo: el más frecuente entre sus miembros directos (los que no están en
  // ningún subcírculo). Así "Materna" no hereda el color de "Aymerich", que está dentro. El mapa
  // "colors" antiguo está desfasado y solo se usa si no hay nada mejor.
  const colorsOf = (ids: readonly string[]) =>
    ids.map((id) => nodeColor.get(id)).filter((c): c is string => !!c)
  circles.forEach((c, i) => {
    const inSubcircle = new Set(
      circles.filter((sub) => sub.suggestedParent === c.key).flatMap((sub) => sub.memberKeys),
    )
    const direct = nonMe(c.memberKeys).filter((id) => !inSubcircle.has(id))
    c.color =
      mostCommon(colorsOf(direct)) ??
      mostCommon(colorsOf(nonMe(c.memberKeys))) ??
      legacyColors.get(c.key) ??
      paletteColor(i)
  })

  // Círculo principal: el que tiene el mismo color que la persona (el más concreto); si no, el primero.
  const circleByKey = new Map(circles.map((c) => [c.key, c]))
  const persons: PlanPerson[] = file.nodes.map((node) => {
    const circleKeys = [...new Set(splitGroups(node.group).map(textKey))].filter((k) => k !== ME_GROUP)
    const color = nodeColor.get(node.id)
    const byColor = circleKeys
      .filter((k) => color && circleByKey.get(k)?.color === color)
      .sort((a, b) => (memberSets.get(a)?.size ?? 0) - (memberSets.get(b)?.size ?? 0))
    return {
      key: node.id,
      name: node.label?.trim() || `Sin nombre (${node.id})`,
      isMe: node === meNode,
      circleKeys,
      primaryCircleKey: byColor[0] ?? circleKeys[0] ?? null,
      x: Number.isFinite(node.x) ? (node.x ?? null) : null,
      y: Number.isFinite(node.y) ? (node.y ?? null) : null,
    }
  })

  // Aristas y reglas por etiqueta.
  const circleKeySet = new Set(circleKeysSorted)
  const nameOf = new Map(persons.map((p) => [p.key, p.name]))
  const edges: PlanEdge[] = file.edges.map((e, index) => {
    const special = e.specialType === 'lio' || e.specialType === 'sexo' ? e.specialType : null
    const closeness =
      e.weight === null ? null : Math.max(-CLOSENESS_LIMIT, Math.min(CLOSENESS_LIMIT, e.weight))
    return {
      index,
      source: e.source,
      target: e.target,
      label: e.label,
      labelKey: textKey(e.label),
      closeness,
      special,
    }
  })

  const byLabel = new Map<string, PlanEdge[]>()
  for (const e of edges) byLabel.set(e.labelKey, [...(byLabel.get(e.labelKey) ?? []), e])
  const labelRules: LabelRule[] = [...byLabel.entries()]
    .map(([key, list]) => {
      const first = list[0]
      const { suggestion, unrecognized } = classifyLabel(key, circleKeySet)
      return {
        key,
        label: mostCommon(list.map((e) => e.label)) || '(sin etiqueta)',
        count: list.length,
        example: first ? `${nameOf.get(first.source)} – ${nameOf.get(first.target)}` : '',
        suggestion,
        unrecognized,
      }
    })
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))

  return { persons, circles, edges, labelRules, warnings }
}

// ── Padres y madres ─────────────────────────────────────────────────────────

/**
 * Propone quién es el padre/madre en cada arista clasificada como "parent".
 * La alfa no guardaba la dirección de forma coherente: por defecto el origen es el padre/madre
 * (salvo "hijo"/"hija", que describen al origen). Si con esa dirección alguien acabaría con más
 * de dos padres, se prueba la dirección contraria y se marca la fila para revisarla.
 */
export function proposeParents(plan: ImportPlan, rules: ReadonlyMap<string, Classification>): ParentChoice[] {
  const choices: ParentChoice[] = []
  for (const e of plan.edges) {
    if (e.special || rules.get(e.labelKey)?.kind !== 'parent') continue
    const sourceIsChild = /^(hijo|hija)$/.test(e.labelKey)
    choices.push({
      edgeIndex: e.index,
      parentKey: sourceIsChild ? e.target : e.source,
      childKey: sourceIsChild ? e.source : e.target,
      label: e.label,
      note: null,
    })
  }

  const parentsOf = (key: string) =>
    new Set(choices.filter((c) => c.childKey === key).map((c) => c.parentKey))
  const childrenOf = (key: string) =>
    new Set(choices.filter((c) => c.parentKey === key).map((c) => c.childKey))

  const overloaded = [...new Set(choices.map((c) => c.childKey))].filter((k) => parentsOf(k).size > 2)
  for (const child of overloaded) {
    // Se invierten primero las aristas cuyo supuesto padre tiene menos hijos: quien es padre de
    // varias personas de forma coherente (José María → Mamá, Rocío, Marta) es más fiable.
    const incoming = choices
      .filter((c) => c.childKey === child)
      .sort((a, b) => childrenOf(a.parentKey).size - childrenOf(b.parentKey).size)
    for (const c of incoming) {
      if (parentsOf(child).size <= 2) break
      if (parentsOf(c.parentKey).size >= 2) continue
      ;[c.parentKey, c.childKey] = [c.childKey, c.parentKey]
      c.note = 'Dirección invertida automáticamente: si no, alguien tendría más de dos padres.'
    }
  }
  for (const c of choices) {
    if (!c.note && parentsOf(c.childKey).size > 2) {
      c.note = 'Esta persona tendría más de dos padres: revisa la dirección o descártala.'
    }
  }
  return choices
}

/** Género deducible de las etiquetas padre/madre/hijo/hija ya orientadas. */
export function inferGenders(choices: readonly ParentChoice[]): Map<string, Gender> {
  const votes = new Map<string, Set<Gender>>()
  const vote = (key: string, g: Gender) => votes.set(key, (votes.get(key) ?? new Set()).add(g))
  for (const c of choices) {
    const [parentWord, childWord] = textKey(c.label).split('/')
    if (parentWord === 'padre') vote(c.parentKey, 'm')
    if (parentWord === 'madre') vote(c.parentKey, 'f')
    // "hijo"/"hija" solos describen al hijo; en "padre/hija" la segunda palabra también.
    const childTerm = parentWord === 'hijo' || parentWord === 'hija' ? parentWord : childWord
    if (childTerm === 'hijo') vote(c.childKey, 'm')
    if (childTerm === 'hija') vote(c.childKey, 'f')
  }
  const result = new Map<string, Gender>()
  for (const [key, set] of votes) {
    const [only] = set
    if (set.size === 1 && only) result.set(key, only)
  }
  return result
}
