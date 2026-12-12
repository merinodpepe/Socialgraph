import { cn } from '@renderer/lib/cn'
import { type ReactNode, useEffect, useState } from 'react'

/** Campo de texto que guarda al salir o con Enter (Esc descarta). */
export function TextField({
  label,
  value,
  onCommit,
  className,
  placeholder,
  type = 'text',
}: {
  label: string
  value: string
  onCommit: (v: string) => void
  className?: string
  placeholder?: string
  type?: 'text' | 'email' | 'tel' | 'date'
}) {
  const [draft, setDraft] = useState(value)
  useEffect(() => setDraft(value), [value])
  const commit = () => {
    if (draft !== value) onCommit(draft)
  }
  return (
    <input
      aria-label={label}
      type={type}
      value={draft}
      placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') {
          setDraft(value)
          e.currentTarget.blur()
        }
      }}
      className={cn(
        'min-w-0 rounded-md border border-transparent bg-transparent px-2 placeholder:text-muted/60 hover:border-border focus:border-border focus:bg-surface-2 focus:outline-none',
        className,
      )}
    />
  )
}

export function Section({
  title,
  action,
  children,
}: {
  title: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <h3 className="font-medium text-muted text-xs uppercase tracking-wide">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  )
}

/** Fila etiqueta: valor, compacta. */
export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[88px_1fr] items-center gap-2 text-sm">
      <span className="text-muted">{label}</span>
      {children}
    </div>
  )
}
