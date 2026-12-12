/** Paleta para círculos nuevos o sin color (la misma de la alfa). */
export const CIRCLE_PALETTE = [
  '#ff6b6b',
  '#4ecdc4',
  '#ffe66d',
  '#a78bfa',
  '#34d399',
  '#fb923c',
  '#60a5fa',
  '#f472b6',
  '#22d3ee',
  '#a3e635',
  '#f97316',
  '#c084fc',
  '#2dd4bf',
  '#fda4af',
  '#818cf8',
  '#fbbf24',
  '#6ee7b7',
  '#e879f9',
  '#38bdf8',
  '#fde68a',
] as const

export function paletteColor(index: number): string {
  return CIRCLE_PALETTE[index % CIRCLE_PALETTE.length] ?? CIRCLE_PALETTE[0]
}

/** Normaliza a #rrggbb en minúsculas; null si no es un color válido. */
export function normalizeHex(value: string | undefined | null): string | null {
  if (!value) return null
  const v = value.trim().toLowerCase()
  if (/^#[0-9a-f]{6}$/.test(v)) return v
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(v)
  return short ? `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}` : null
}
