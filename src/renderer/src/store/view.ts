import type { ViewId } from '@shared/ipc'
import { create } from 'zustand'

interface ViewState {
  activeView: ViewId
  /** Modo presentación: sin paneles, tema claro y aristas curvas (para enseñar o exportar). */
  presentation: boolean
  setActiveView: (view: ViewId) => void
  setPresentation: (on: boolean) => void
}

export const useViewStore = create<ViewState>()((set) => ({
  activeView: 'red',
  presentation: false,
  setActiveView: (activeView) => set({ activeView }),
  setPresentation: (presentation) => set({ presentation }),
}))
