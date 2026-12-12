/**
 * Codificación visual: una sola fuente de verdad para la vista 2D, la 3D y la leyenda.
 * Si algo cambia aquí, cambia en todas partes a la vez.
 */
import { CLOSENESS_MAX, type TieType } from '@shared/schema'

export const NEUTRAL_EDGE = '#8a8f99'
export const POSITIVE_EDGE = '#22c55e'
export const NEGATIVE_EDGE = '#ef4444'
export const NO_CIRCLE_COLOR = '#9aa3b2'
export const ME_COLOR = '#f5b400'
/** Líneas del árbol familiar dibujadas en la red (hechos genealógicos, no vínculos personales). */
export const FAMILY_LINK_COLOR = '#a0a4ad'

/** Tipos con color propio (sustituye al de la cercanía) y línea curva para distinguirlos. */
export const SPECIAL_TIE_STYLE: Partial<Record<TieType, { color: string | null; label: string }>> = {
  lio: { color: '#ff69b4', label: 'Lío' },
  sexo: { color: '#9b30ff', label: 'Sexo' },
  ex_pareja: { color: null, label: 'Ex pareja' },
}

export function lerpColor(from: string, to: string, t: number): string {
  const channel = (hex: string, i: number) => Number.parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16)
  const mix = (i: number) =>
    Math.round(channel(from, i) + (channel(to, i) - channel(from, i)) * Math.min(1, Math.max(0, t)))
      .toString(16)
      .padStart(2, '0')
  return `#${mix(0)}${mix(1)}${mix(2)}`
}

/** Degradado continuo: rojo (-5) → gris (0 o sin valorar) → verde (+5). */
export function closenessColor(closeness: number | null): string {
  if (closeness === null || closeness === 0) return NEUTRAL_EDGE
  const t = (Math.abs(closeness) / CLOSENESS_MAX) ** 0.6
  return lerpColor(NEUTRAL_EDGE, closeness > 0 ? POSITIVE_EDGE : NEGATIVE_EDGE, t)
}

/** Grosor proporcional a lo intensa que es la relación (en un sentido u otro). */
export function closenessWidth(closeness: number | null): number {
  return 1 + Math.abs(closeness ?? 0) * 0.5
}

export function tieColor(type: TieType, closeness: number | null): string {
  return SPECIAL_TIE_STYLE[type]?.color ?? closenessColor(closeness)
}

export function isCurvedTie(type: TieType): boolean {
  return type in SPECIAL_TIE_STYLE
}

export const SIZE_MODES = [
  { id: 'degree', label: 'Nº de vínculos' },
  { id: 'fixed', label: 'Todos iguales' },
] as const
export type SizeMode = (typeof SIZE_MODES)[number]['id']

export const BASE_NODE_SIZE = 6
export const MAX_EXTRA_SIZE = 14
/** "Yo" siempre es el nodo más grande. */
export const ME_NODE_SIZE = BASE_NODE_SIZE + MAX_EXTRA_SIZE + 4

export function nodeSize(mode: SizeMode, degree: number, isMe: boolean): number {
  if (isMe) return ME_NODE_SIZE
  if (mode === 'fixed') return BASE_NODE_SIZE
  return BASE_NODE_SIZE + Math.min(MAX_EXTRA_SIZE, Math.sqrt(degree) * 1.8)
}

/** Iniciales para el avatar cuando no hay foto. */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const letters = words.length > 1 ? [words[0], words[1]] : [words[0]]
  return letters
    .map((w) => w?.charAt(0) ?? '')
    .join('')
    .toLocaleUpperCase('es')
}
