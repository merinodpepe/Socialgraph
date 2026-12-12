/** Qué es una persona de otra: parentesco de sangre o político, calculado desde los hechos. */
import { ancestors, type Genealogy, VIRTUAL_PREFIX } from './genealogy'
import { bloodTerm, inlawWord, politico } from './terms'

export interface Kinship {
  /** "prima hermana", "tío segundo", "suegra", "cuñado"… */
  term: string
  kind: 'self' | 'blood' | 'inlaw'
  /** Generaciones hasta el antepasado común desde cada lado (solo en sangre). */
  up: number
  down: number
}

interface Blood {
  up: number
  down: number
  half: boolean
}

function blood(g: Genealogy, from: string, to: string): Blood | null {
  const a = ancestors(g, from)
  const b = ancestors(g, to)
  let best: { up: number; down: number; via: string } | null = null
  for (const [id, up] of a) {
    const down = b.get(id)
    if (down === undefined) continue
    if (
      !best ||
      up + down < best.up + best.down ||
      (up + down === best.up + best.down && Math.max(up, down) < Math.max(best.up, best.down))
    ) {
      best = { up, down, via: id }
    }
  }
  if (!best) return null
  let half = false
  if (best.up === 1 && best.down === 1) {
    const pa = g.parents.get(from) ?? []
    const pb = g.parents.get(to) ?? []
    const sharedVirtual = pa.some((p) => p.startsWith(VIRTUAL_PREFIX) && pb.includes(p))
    const ra = new Set(g.realParents.get(from) ?? [])
    const rb = new Set(g.realParents.get(to) ?? [])
    const shared = [...ra].filter((p) => rb.has(p)).length
    half = !sharedVirtual && shared === 1 && (ra.size === 2 || rb.size === 2)
  }
  return { up: best.up, down: best.down, half }
}

const distance = (b: Blood) => b.up + b.down

/** Qué es `to` para `from`. null si no hay relación familiar conocida. */
export function relationship(g: Genealogy, from: string, to: string): Kinship | null {
  if (from === to) return { term: 'tú', kind: 'self', up: 0, down: 0 }
  const gender = g.gender.get(to) ?? 'x'

  const b = blood(g, from, to)
  if (b) return { term: bloodTerm(b.up, b.down, gender, b.half), kind: 'blood', up: b.up, down: b.down }

  const direct = (g.partners.get(from) ?? []).find((p) => p.id === to)
  if (direct) return { term: inlawWord.partner(direct.married, gender), kind: 'inlaw', up: 0, down: 0 }

  const candidates: Array<{ term: string; cost: number }> = []

  // A través de mi pareja: sus padres son mis suegros, sus hermanos mis cuñados…
  for (const p of g.partners.get(from) ?? []) {
    const r = blood(g, p.id, to)
    if (!r) continue
    const term =
      r.up === 1 && r.down === 0
        ? inlawWord.suegro(gender)
        : r.up === 0 && r.down === 1
          ? inlawWord.hijastro(gender)
          : r.up === 1 && r.down === 1
            ? inlawWord.cunado(gender)
            : politico(bloodTerm(r.up, r.down, gender, r.half), gender)
    candidates.push({ term, cost: distance(r) + 1 })
  }

  // A través de su pareja: la pareja de mi hermano es mi cuñado, la de mi hijo mi yerno/nuera…
  for (const q of g.partners.get(to) ?? []) {
    const r = blood(g, from, q.id)
    if (!r) continue
    const term =
      r.up === 1 && r.down === 1
        ? inlawWord.cunado(gender)
        : r.up === 0 && r.down === 1
          ? inlawWord.yerno(gender)
          : r.up === 1 && r.down === 0
            ? inlawWord.padrastro(gender)
            : politico(bloodTerm(r.up, r.down, gender, r.half), gender)
    candidates.push({ term, cost: distance(r) + 1 })
  }

  // Consuegros: los padres de la pareja de mi hijo.
  for (const child of g.children.get(from) ?? []) {
    for (const partner of g.partners.get(child) ?? []) {
      if ((g.realParents.get(partner.id) ?? []).includes(to)) {
        candidates.push({ term: inlawWord.consuegro(gender), cost: 3 })
      }
    }
  }

  const best = candidates.sort((x, y) => x.cost - y.cost)[0]
  return best ? { term: best.term, kind: 'inlaw', up: 0, down: 0 } : null
}

/** "tu prima hermana" (si es respecto a ti) o "prima hermana de Ana". */
export function describeKinship(k: Kinship, relativeTo: { isMe: boolean; name: string }): string {
  if (k.kind === 'self') return relativeTo.isMe ? 'Eres tú' : `Es ${relativeTo.name}`
  return relativeTo.isMe ? `Tu ${k.term}` : `${capitalizeFirst(k.term)} de ${relativeTo.name}`
}

function capitalizeFirst(s: string): string {
  return s.charAt(0).toLocaleUpperCase('es') + s.slice(1)
}
