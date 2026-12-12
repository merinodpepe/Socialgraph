import { textKey } from '@domain/legacy-import/analyze'
import * as RadixDialog from '@radix-ui/react-dialog'
import { cn } from '@renderer/lib/cn'
import { useData } from '@renderer/store/data'
import { useSelection } from '@renderer/store/selection'
import { useViewStore } from '@renderer/store/view'
import { CircleDot, Search, UserRound } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

const MAX_RESULTS = 12

type Result = { kind: 'person' | 'circle'; id: string; label: string; hint: string; color: string }

/** Buscador global (Ctrl+K): personas y círculos, sin distinguir tildes ni mayúsculas. */
export function SearchPalette() {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const snapshot = useData((s) => s.snapshot)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen(true)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const results = useMemo<Result[]>(() => {
    const q = textKey(query)
    if (!q) return []
    const circleById = new Map(snapshot.circles.map((c) => [c.id, c]))
    const primaryOf = new Map(
      snapshot.memberships.filter((m) => m.isPrimary).map((m) => [m.personId, m.circleId]),
    )
    const persons: Result[] = snapshot.persons
      .filter((p) => textKey(p.name).includes(q))
      .map((p) => {
        const c = circleById.get(primaryOf.get(p.id) ?? '')
        return {
          kind: 'person',
          id: p.id,
          label: p.name,
          hint: c?.name ?? 'Sin círculo',
          color: c?.color ?? '#9aa3b2',
        }
      })
    const circles: Result[] = snapshot.circles
      .filter((c) => textKey(c.name).includes(q))
      .map((c) => ({ kind: 'circle', id: c.id, label: c.name, hint: 'Círculo', color: c.color }))
    const starts = (r: Result) => (textKey(r.label).startsWith(q) ? 0 : 1)
    return [...persons, ...circles].sort((a, b) => starts(a) - starts(b)).slice(0, MAX_RESULTS)
  }, [query, snapshot])

  const choose = (r: Result | undefined) => {
    if (!r) return
    useViewStore.getState().setActiveView('red')
    if (r.kind === 'person') useSelection.getState().focusPerson(r.id)
    else useSelection.getState().focusCircle(r.id)
    setOpen(false)
    setQuery('')
  }

  return (
    <RadixDialog.Root open={open} onOpenChange={setOpen}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
        <RadixDialog.Content className="fixed top-[15vh] left-1/2 z-50 w-[min(92vw,520px)] -translate-x-1/2 overflow-hidden rounded-xl border border-border bg-surface text-fg shadow-2xl">
          <RadixDialog.Title className="sr-only">Buscar</RadixDialog.Title>
          <div className="flex items-center gap-2 border-border border-b px-4">
            <Search className="size-4 text-muted" aria-hidden />
            <input
              aria-label="Buscar personas o círculos"
              placeholder="Buscar personas o círculos…"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setActive(0)
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') setActive((a) => Math.min(a + 1, results.length - 1))
                else if (e.key === 'ArrowUp') setActive((a) => Math.max(a - 1, 0))
                else if (e.key === 'Enter') choose(results[active])
                else return
                e.preventDefault()
              }}
              className="h-12 flex-1 bg-transparent outline-none"
            />
          </div>
          {results.length > 0 && (
            <ul className="max-h-80 overflow-y-auto p-1" aria-label="Resultados">
              {results.map((r, i) => {
                const Icon = r.kind === 'person' ? UserRound : CircleDot
                return (
                  <li key={`${r.kind}:${r.id}`}>
                    <button
                      type="button"
                      aria-current={i === active}
                      onMouseEnter={() => setActive(i)}
                      onClick={() => choose(r)}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm',
                        i === active && 'bg-surface-2',
                      )}
                    >
                      <Icon className="size-4" style={{ color: r.color }} aria-hidden />
                      <span className="flex-1">{r.label}</span>
                      <span className="text-muted text-xs">{r.hint}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
          {query && results.length === 0 && (
            <p className="px-4 py-6 text-center text-muted text-sm">Nada encontrado.</p>
          )}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  )
}
