import { type Inline, parseMarkdown } from '@domain/markdown'

function InlineText({ parts }: { parts: Inline[] }) {
  return parts.map((part, i) => {
    // Las partes de una línea nunca se reordenan: su posición es una clave estable.
    const key = `${part.kind}-${i}-${part.text}`
    switch (part.kind) {
      case 'strong':
        return <strong key={key}>{part.text}</strong>
      case 'em':
        return <em key={key}>{part.text}</em>
      case 'link':
        return (
          <a
            key={key}
            href={part.href}
            target="_blank"
            rel="noreferrer"
            className="text-accent underline"
            onClick={(e) => e.stopPropagation()}
          >
            {part.text}
          </a>
        )
      default:
        return <span key={key}>{part.text}</span>
    }
  })
}

/** Pinta el markdown de las notas con elementos React (nunca con HTML crudo). */
export function Markdown({ source }: { source: string }) {
  return parseMarkdown(source).map((block) =>
    block.kind === 'ul' ? (
      <ul key={block.id} className="my-1 list-disc pl-5">
        {block.items.map((item) => (
          <li key={item.id}>
            <InlineText parts={item.parts} />
          </li>
        ))}
      </ul>
    ) : (
      <p key={block.id} className="my-1">
        {block.lines.map((line) => (
          <span key={line.id} className="block">
            <InlineText parts={line.parts} />
          </span>
        ))}
      </p>
    ),
  )
}
