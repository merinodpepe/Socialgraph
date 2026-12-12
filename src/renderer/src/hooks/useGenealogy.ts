import { buildGenealogy, type Genealogy } from '@domain/kinship/genealogy'
import { useData } from '@renderer/store/data'
import { useMemo } from 'react'

/** Genealogía calculada, solo se recalcula cuando cambian las personas o los vínculos familiares. */
export function useGenealogy(): Genealogy {
  const persons = useData((s) => s.snapshot.persons)
  const familyLinks = useData((s) => s.snapshot.familyLinks)
  return useMemo(
    () => buildGenealogy({ persons, familyLinks, circles: [], memberships: [], ties: [], layout: [] }),
    [persons, familyLinks],
  )
}
