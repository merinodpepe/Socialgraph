import type { RingGuide } from '@domain/layouts'
import { create } from 'zustand'

export type LayoutAction =
  | 'rings'
  | 'circles'
  | 'organic-start'
  | 'organic-stop'
  | 'organic-burst'
  | 'scatter'
  | 'noverlap'
  | 'unpin'
  | 'fit'

export interface Physics {
  /** Cuánto se repelen los nodos. */
  repulsion: number
  /** Cuánto tira todo hacia el centro. */
  gravity: number
  /** Cuánto influye la cercanía del vínculo en lo que se atraen dos personas (0 = nada). */
  attraction: number
}

export const DEFAULT_PHYSICS: Physics = { repulsion: 10, gravity: 1, attraction: 1 }
export const BURST_MS = 3000

interface LayoutState {
  request: { seq: number; action: LayoutAction } | null
  organicRunning: boolean
  physics: Physics
  /** Guías de los anillos mientras el layout de anillos siga aplicado. */
  ringGuides: RingGuide[] | null
  run: (action: LayoutAction) => void
  setRingGuides: (guides: RingGuide[] | null) => void
  setOrganicRunning: (running: boolean) => void
  setPhysics: (patch: Partial<Physics>) => void
}

let seq = 0

/** La barra pide acciones de layout; la vista Red (que tiene el grafo) las ejecuta. */
export const useLayout = create<LayoutState>()((set, get) => ({
  request: null,
  organicRunning: false,
  physics: DEFAULT_PHYSICS,
  ringGuides: null,
  // Cualquier otra reorganización deja de ser "anillos": las guías se quitan.
  run: (action) =>
    set({ request: { seq: ++seq, action }, ringGuides: action === 'fit' ? get().ringGuides : null }),
  setRingGuides: (ringGuides) => set({ ringGuides }),
  setOrganicRunning: (organicRunning) => set({ organicRunning }),
  setPhysics: (patch) => set({ physics: { ...get().physics, ...patch } }),
}))
