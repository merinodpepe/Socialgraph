import { SIZE_MODES, type SizeMode } from '@domain/encoding'
import { circleWithDescendants, type ViewFilters } from '@domain/graph-model'
import { type Circle, CLOSENESS_MAX, CLOSENESS_MIN, TIE_TYPES, type TieType } from '@shared/schema'
import { z } from 'zod'
import { create } from 'zustand'

interface NetworkSettings {
  /** Círculos ocultados explícitamente (sus subcírculos se ocultan con ellos). */
  hiddenCircleIds: ReadonlySet<string>
  hiddenPersonIds: ReadonlySet<string>
  collapsedCircleIds: ReadonlySet<string>
  tieTypes: ReadonlySet<TieType>
  minCloseness: number
  sizeMode: SizeMode
  showLabels: boolean
  /** Cápsulas de color que envuelven a los miembros de cada círculo principal. */
  showHulls: boolean
  /** Líneas finas con los hechos genealógicos (árbol familiar) sobre la red. */
  showFamilyLinks: boolean
}

interface NetworkState extends NetworkSettings {
  toggleCircle: (circleId: string) => void
  togglePerson: (personId: string) => void
  toggleCollapse: (circleId: string) => void
  showAll: () => void
  toggleTieType: (type: TieType) => void
  setMinCloseness: (value: number) => void
  setSizeMode: (mode: SizeMode) => void
  setShowLabels: (show: boolean) => void
  setShowHulls: (show: boolean) => void
  setShowFamilyLinks: (show: boolean) => void
}

const DEFAULTS: NetworkSettings = {
  hiddenCircleIds: new Set(),
  hiddenPersonIds: new Set(),
  collapsedCircleIds: new Set(),
  tieTypes: new Set(TIE_TYPES),
  minCloseness: CLOSENESS_MIN,
  sizeMode: 'degree',
  showLabels: true,
  showHulls: true,
  showFamilyLinks: false,
}

const toggle = <T>(set: ReadonlySet<T>, value: T): Set<T> => {
  const next = new Set(set)
  if (next.has(value)) next.delete(value)
  else next.add(value)
  return next
}

export const useNetwork = create<NetworkState>()((set, get) => ({
  ...DEFAULTS,
  toggleCircle: (id) => set({ hiddenCircleIds: toggle(get().hiddenCircleIds, id) }),
  togglePerson: (id) => set({ hiddenPersonIds: toggle(get().hiddenPersonIds, id) }),
  toggleCollapse: (id) => set({ collapsedCircleIds: toggle(get().collapsedCircleIds, id) }),
  showAll: () => set({ hiddenCircleIds: new Set(), hiddenPersonIds: new Set() }),
  toggleTieType: (type) => set({ tieTypes: toggle(get().tieTypes, type) }),
  setMinCloseness: (minCloseness) => set({ minCloseness }),
  setSizeMode: (sizeMode) => set({ sizeMode }),
  setShowLabels: (showLabels) => set({ showLabels }),
  setShowHulls: (showHulls) => set({ showHulls }),
  setShowFamilyLinks: (showFamilyLinks) => set({ showFamilyLinks }),
}))

/** Filtros efectivos: ocultar un círculo oculta también todo lo que cuelga de él. */
export function effectiveFilters(state: NetworkSettings, circles: readonly Circle[]): ViewFilters {
  const hidden = new Set<string>()
  for (const id of state.hiddenCircleIds) for (const c of circleWithDescendants(circles, id)) hidden.add(c)
  return {
    hiddenCircleIds: hidden,
    hiddenPersonIds: state.hiddenPersonIds,
    collapsedCircleIds: state.collapsedCircleIds,
    tieTypes: state.tieTypes,
    minCloseness: state.minCloseness,
    sizeMode: state.sizeMode,
    showFamilyLinks: state.showFamilyLinks,
  }
}

// ── Persistencia entre sesiones ─────────────────────────────────────────────

export const NETWORK_STATE_KEY = 'network'

const StoredSchema = z.object({
  hiddenCircleIds: z.array(z.string()).catch([]),
  hiddenPersonIds: z.array(z.string()).catch([]),
  collapsedCircleIds: z.array(z.string()).catch([]),
  tieTypes: z.array(z.enum(TIE_TYPES)).catch([...TIE_TYPES]),
  minCloseness: z.number().min(CLOSENESS_MIN).max(CLOSENESS_MAX).catch(CLOSENESS_MIN),
  sizeMode: z.enum(SIZE_MODES.map((m) => m.id)).catch('degree'),
  showLabels: z.boolean().catch(true),
  showHulls: z.boolean().catch(true),
  showFamilyLinks: z.boolean().catch(false),
})

export function serializeSettings(s: NetworkSettings): z.infer<typeof StoredSchema> {
  return {
    hiddenCircleIds: [...s.hiddenCircleIds],
    hiddenPersonIds: [...s.hiddenPersonIds],
    collapsedCircleIds: [...s.collapsedCircleIds],
    tieTypes: [...s.tieTypes],
    minCloseness: s.minCloseness,
    sizeMode: s.sizeMode,
    showLabels: s.showLabels,
    showHulls: s.showHulls,
    showFamilyLinks: s.showFamilyLinks,
  }
}

/** Lee lo guardado; lo que falte o esté mal vuelve a su valor por defecto. */
export function deserializeSettings(raw: unknown): NetworkSettings {
  const parsed = StoredSchema.safeParse(raw)
  if (!parsed.success) return DEFAULTS
  const d = parsed.data
  return {
    hiddenCircleIds: new Set(d.hiddenCircleIds),
    hiddenPersonIds: new Set(d.hiddenPersonIds),
    collapsedCircleIds: new Set(d.collapsedCircleIds),
    tieTypes: new Set(d.tieTypes),
    minCloseness: d.minCloseness,
    sizeMode: d.sizeMode,
    showLabels: d.showLabels,
    showHulls: d.showHulls,
    showFamilyLinks: d.showFamilyLinks,
  }
}

let persistenceStarted = false

/**
 * Carga las preferencias guardadas y, desde entonces, guarda cada cambio al momento
 * (sin esperar: si se cierra la app justo después, el cambio no se pierde).
 */
export async function initNetworkPersistence(): Promise<void> {
  if (persistenceStarted) return
  persistenceStarted = true
  useNetwork.setState(deserializeSettings(await window.api.getViewState(NETWORK_STATE_KEY)))
  useNetwork.subscribe((state) => {
    void window.api.setViewState(NETWORK_STATE_KEY, serializeSettings(state))
  })
}
