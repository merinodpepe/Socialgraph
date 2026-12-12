import { textKey } from '@domain/legacy-import/analyze'
import { cn } from '@renderer/lib/cn'
import { useData } from '@renderer/store/data'
import { Dialog } from '@renderer/ui/Dialog'
import { UserPlus } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

export type PickResult = { kind: 'existing'; id: string } | { kind: 'new'; name: string }

interface PersonPickerProps {
  title: string
  /** Personas que no se pueden elegir (p. ej. uno mismo). */
  exclude: ReadonlySet<string>
  onPick: (result: PickResult) => void
  onClose: () => void
}

/** Elegir a alguien que ya existe o crearlo con el nombre escrito. */
export function PersonPicker({ title, exclude, onPick, onClose }: PersonPickerProps) {
  const persons = useData((s) => s.snapshot.persons)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const id = setTimeout(() => inputRef.current?.focus(), 0)
    return () => clearTimeout(id)
  }, [])

  const options = useMemo<PickResult[]>(() => {
    const q = textKey(query)
    const matches = persons
      .filter((p) => !exclude.has(p.id) && (!q || textKey(p.name).includes(q)))
      .sort((a, b) => a.name.localeCompare(b.name, 'es'))
      .slice(0, 8)
      .map((p): PickResult => ({ kind: 'existing', id: p.id }))
    const exact = persons.some((p) => textKey(p.name) === q)
    return query.trim() && !exact ? [...matches, { kind: 'new', name: query.trim() }] : matches
  }, [persons, query, exclude])

  const nameOf = new Map(persons.map((p) => [p.id, p.name]))

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title={title}>
      <div className="flex flex-col gap-2 p-4">
        <input
          ref={inputRef}
          aria-label="Buscar o escribir un nombre"
          placeholder="Busca a alguien o escribe un nombre nuevo…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') setActive((a) => Math.min(a + 1, options.length - 1))
            else if (e.key === 'ArrowUp') setActive((a) => Math.max(a - 1, 0))
            else if (e.key === 'Enter') {
              const o = options[active]
              if (o) onPick(o)
            } else return
            e.preventDefault()
          }}
          className="h-10 rounded-md border border-border bg-surface-2 px-3 text-fg focus:outline-2 focus:outline-accent"
        />
        <ul className="flex max-h-72 flex-col overflow-y-auto" aria-label="Opciones">
          {options.map((o, i) => (
            <li key={o.kind === 'existing' ? o.id : `new:${o.name}`}>
              <button
                type="button"
                aria-current={i === active}
                onMouseEnter={() => setActive(i)}
                onClick={() => onPick(o)}
                className={cn(
                  'flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm',
                  i === active && 'bg-surface-2',
                )}
              >
                {o.kind === 'existing' ? (
                  nameOf.get(o.id)
                ) : (
                  <>
                    <UserPlus className="size-4 text-accent" /> Crear «{o.name}»
                  </>
                )}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Dialog>
  )
}
