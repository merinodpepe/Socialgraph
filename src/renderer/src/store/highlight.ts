import { create } from 'zustand'
import { useSelection } from './selection'
import { useViewStore } from './view'

export interface Highlight {
  label: string
  personIds: string[]
  /** Si es un camino, sus personas en orden: se resaltan también los vínculos entre ellas. */
  path?: string[]
}

interface HighlightState {
  highlight: Highlight | null
  clear: () => void
}

export const useHighlight = create<HighlightState>()((set) => ({
  highlight: null,
  clear: () => set({ highlight: null }),
}))

/** Resalta un resultado del análisis en la vista Red (y la abre). */
export function showInNetwork(highlight: Highlight): void {
  useSelection.getState().select(null)
  useHighlight.setState({ highlight })
  useViewStore.getState().setActiveView('red')
}
