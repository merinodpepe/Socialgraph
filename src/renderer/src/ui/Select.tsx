import { cn } from '@renderer/lib/cn'

export interface SelectOption {
  value: string
  label: string
}

interface SelectProps {
  value: string
  options: readonly SelectOption[]
  onChange: (value: string) => void
  label: string
  className?: string
}

/** Select nativo con estilo propio: accesible y con teclado de serie. */
export function Select({ value, options, onChange, label, className }: SelectProps) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={cn(
        'h-8 rounded-md border border-border bg-surface-2 px-2 text-fg text-sm focus:outline-2 focus:outline-accent',
        className,
      )}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  )
}
