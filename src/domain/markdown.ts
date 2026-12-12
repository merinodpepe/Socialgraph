/**
 * Markdown mínimo para las notas: negrita, cursiva, listas, enlaces http(s) y párrafos.
 * Devuelve una estructura (no HTML): la vista la pinta con elementos, así que el texto
 * nunca puede inyectar etiquetas.
 */

export type Inline =
  | { kind: 'text'; text: string }
  | { kind: 'strong'; text: string }
  | { kind: 'em'; text: string }
  | { kind: 'link'; text: string; href: string }

/** Una línea de párrafo o un elemento de lista. `id` es estable dentro del documento. */
export interface Line {
  id: string
  parts: Inline[]
}

export type Block = { id: string; kind: 'p'; lines: Line[] } | { id: string; kind: 'ul'; items: Line[] }

const INLINE = /\*\*(.+?)\*\*|\*(?!\s)(.+?)\*|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g

export function parseInline(text: string): Inline[] {
  const out: Inline[] = []
  let last = 0
  for (const m of text.matchAll(INLINE)) {
    const index = m.index ?? 0
    if (index > last) out.push({ kind: 'text', text: text.slice(last, index) })
    if (m[1] !== undefined) out.push({ kind: 'strong', text: m[1] })
    else if (m[2] !== undefined) out.push({ kind: 'em', text: m[2] })
    else if (m[3] !== undefined && m[4] !== undefined) out.push({ kind: 'link', text: m[3], href: m[4] })
    last = index + m[0].length
  }
  if (last < text.length) out.push({ kind: 'text', text: text.slice(last) })
  return out
}

export function parseMarkdown(source: string): Block[] {
  const blocks: Block[] = []
  let list: Line[] = []
  let paragraph: Line[] = []
  const flushList = () => {
    if (list.length) blocks.push({ id: `b${blocks.length}`, kind: 'ul', items: list })
    list = []
  }
  const flushParagraph = () => {
    if (paragraph.length) blocks.push({ id: `b${blocks.length}`, kind: 'p', lines: paragraph })
    paragraph = []
  }
  source.split('\n').forEach((line, n) => {
    const item = /^\s*[-*]\s+(.*)$/.exec(line)
    if (item) {
      flushParagraph()
      list.push({ id: `l${n}`, parts: parseInline(item[1] ?? '') })
    } else if (line.trim() === '') {
      flushList()
      flushParagraph()
    } else {
      flushList()
      paragraph.push({ id: `l${n}`, parts: parseInline(line) })
    }
  })
  flushList()
  flushParagraph()
  return blocks
}
