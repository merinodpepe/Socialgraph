/** Términos de parentesco en español según generaciones y género. */
import type { Gender } from '@shared/schema'

type Forms = readonly [masc: string, fem: string, neutral: string]

const W = {
  padre: ['padre', 'madre', 'padre/madre'],
  hijo: ['hijo', 'hija', 'hijo/a'],
  abuelo: ['abuelo', 'abuela', 'abuelo/a'],
  nieto: ['nieto', 'nieta', 'nieto/a'],
  bisabuelo: ['bisabuelo', 'bisabuela', 'bisabuelo/a'],
  bisnieto: ['bisnieto', 'bisnieta', 'bisnieto/a'],
  tatarabuelo: ['tatarabuelo', 'tatarabuela', 'tatarabuelo/a'],
  tataranieto: ['tataranieto', 'tataranieta', 'tataranieto/a'],
  hermano: ['hermano', 'hermana', 'hermano/a'],
  tio: ['tío', 'tía', 'tío/a'],
  sobrino: ['sobrino', 'sobrina', 'sobrino/a'],
  primo: ['primo', 'prima', 'primo/a'],
  cunado: ['cuñado', 'cuñada', 'cuñado/a'],
  suegro: ['suegro', 'suegra', 'suegro/a'],
  yerno: ['yerno', 'nuera', 'yerno/nuera'],
  consuegro: ['consuegro', 'consuegra', 'consuegro/a'],
  padrastro: ['padrastro', 'madrastra', 'padrastro/madrastra'],
  hijastro: ['hijastro', 'hijastra', 'hijastro/a'],
  esposo: ['marido', 'mujer', 'cónyuge'],
  segundo: ['segundo', 'segunda', 'segundo/a'],
  tercero: ['tercero', 'tercera', 'tercero/a'],
  cuarto: ['cuarto', 'cuarta', 'cuarto/a'],
  quinto: ['quinto', 'quinta', 'quinto/a'],
  hermanoCarnal: ['hermano', 'hermana', 'hermano/a'],
  politico: ['político', 'política', 'político/a'],
  medio: ['medio hermano', 'media hermana', 'medio hermano/a'],
} as const satisfies Record<string, Forms>

export function form(word: Forms, gender: Gender): string {
  return word[gender === 'm' ? 0 : gender === 'f' ? 1 : 2]
}

const ORDINALS = [W.segundo, W.tercero, W.cuarto, W.quinto] as const

/** "segundo", "tercera"… para grado ≥ 2; vacío para 1 (carnal). */
function ordinal(degree: number, gender: Gender): string {
  if (degree <= 1) return ''
  const word = ORDINALS[degree - 2]
  return word ? form(word, gender) : `de grado ${degree}`
}

const join = (...parts: string[]) => parts.filter(Boolean).join(' ')

/** Antepasado directo a `n` generaciones. */
function ancestorTerm(n: number, g: Gender): string {
  const words = [W.padre, W.abuelo, W.bisabuelo, W.tatarabuelo]
  const word = words[n - 1]
  return word ? form(word, g) : `antepasado (${n} generaciones)`
}

/** Descendiente directo a `n` generaciones. */
function descendantTerm(n: number, g: Gender): string {
  const words = [W.hijo, W.nieto, W.bisnieto, W.tataranieto]
  const word = words[n - 1]
  return word ? form(word, g) : `descendiente (${n} generaciones)`
}

/**
 * Qué es B para A, sabiendo que desde A hay `up` generaciones hasta el antepasado común y
 * desde B hay `down`. `gender` es el de B.
 */
export function bloodTerm(up: number, down: number, gender: Gender, half = false): string {
  if (up === 0 && down === 0) return 'tú'
  if (down === 0) return ancestorTerm(up, gender)
  if (up === 0) return descendantTerm(down, gender)
  if (up === 1 && down === 1) return half ? form(W.medio, gender) : form(W.hermano, gender)
  if (up === down) {
    const degree = up - 1
    return degree === 1
      ? join(form(W.primo, gender), form(W.hermanoCarnal, gender))
      : join(form(W.primo, gender), ordinal(degree, gender))
  }
  if (up > down) {
    // B es de una generación más antigua que A: tío, tío abuelo, tío bisabuelo… (segundo, tercero…)
    const extra = up - down
    const suffix =
      extra === 1
        ? ''
        : extra === 2
          ? form(W.abuelo, gender)
          : extra === 3
            ? form(W.bisabuelo, gender)
            : `(${extra} generaciones)`
    return join(form(W.tio, gender), suffix, ordinal(down, gender))
  }
  const extra = down - up
  const suffix =
    extra === 1
      ? ''
      : extra === 2
        ? form(W.nieto, gender)
        : extra === 3
          ? form(W.bisnieto, gender)
          : `(${extra} generaciones)`
  return join(form(W.sobrino, gender), suffix, ordinal(up, gender))
}

export function politico(term: string, gender: Gender): string {
  return `${term} ${form(W.politico, gender)}`
}

export const inlawWord = {
  partner: (married: boolean, g: Gender) => (married ? form(W.esposo, g) : 'pareja'),
  suegro: (g: Gender) => form(W.suegro, g),
  yerno: (g: Gender) => form(W.yerno, g),
  cunado: (g: Gender) => form(W.cunado, g),
  consuegro: (g: Gender) => form(W.consuegro, g),
  padrastro: (g: Gender) => form(W.padrastro, g),
  hijastro: (g: Gender) => form(W.hijastro, g),
}
