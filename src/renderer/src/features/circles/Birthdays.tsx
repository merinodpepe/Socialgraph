import { describeInDays, todayYmd, upcomingBirthdays } from '@domain/dates'
import { useData } from '@renderer/store/data'
import { useSelection } from '@renderer/store/selection'
import { useViewStore } from '@renderer/store/view'
import { Cake } from 'lucide-react'
import { useMemo } from 'react'

export const BIRTHDAY_WINDOW_DAYS = 30

/** Próximos cumpleaños (30 días) en el lateral. No se muestra si no hay ninguno. */
export function Birthdays() {
  const persons = useData((s) => s.snapshot.persons)
  const upcoming = useMemo(() => upcomingBirthdays(persons, todayYmd(), BIRTHDAY_WINDOW_DAYS), [persons])
  if (upcoming.length === 0) return null
  return (
    <section aria-label="Próximos cumpleaños" className="border-border border-t px-4 py-3">
      <h2 className="mb-2 flex items-center gap-1.5 font-medium text-muted text-xs uppercase tracking-wide">
        <Cake className="size-3.5" /> Próximos cumpleaños
      </h2>
      <ul className="flex flex-col gap-0.5">
        {upcoming.slice(0, 6).map(({ person, inDays, turns }) => (
          <li key={person.id}>
            <button
              type="button"
              className="flex w-full items-center justify-between gap-2 rounded px-1 py-0.5 text-left text-sm hover:bg-surface-2"
              onClick={() => {
                useViewStore.getState().setActiveView('red')
                useSelection.getState().focusPerson(person.id)
              }}
            >
              <span className="truncate">
                {person.name}
                {turns !== null && <span className="text-muted"> · {turns}</span>}
              </span>
              <span className={inDays === 0 ? 'font-semibold text-accent text-xs' : 'text-muted text-xs'}>
                {describeInDays(inDays)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
