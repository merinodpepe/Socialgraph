import type { HistoryInfo } from '@shared/ipc'
import { applyOps } from '@shared/ops'
import { type Command, emptySnapshot, type Snapshot } from '@shared/schema'
import { create } from 'zustand'
import { toast, toastError } from './toasts'

interface DataState {
  snapshot: Snapshot
  history: HistoryInfo
  status: 'loading' | 'ready' | 'error'
  load: () => Promise<void>
  /** Ejecuta un comando. Devuelve false si falló (el error ya se ha mostrado). */
  run: (command: Command) => Promise<boolean>
  undo: () => Promise<void>
  redo: () => Promise<void>
  replaceAll: (snapshot: Snapshot) => Promise<void>
}

const NO_HISTORY: HistoryInfo = { undoLabel: null, redoLabel: null }

/**
 * Foto en memoria de la base de datos. Solo cambia con lo que devuelve el proceso main,
 * así nunca se desincroniza de lo guardado.
 */
export const useData = create<DataState>()((set, get) => ({
  snapshot: emptySnapshot(),
  history: NO_HISTORY,
  status: 'loading',

  load: async () => {
    try {
      const { snapshot, history } = await window.api.load()
      set({ snapshot, history, status: 'ready' })
    } catch (error) {
      set({ status: 'error' })
      toastError(error)
    }
  },

  run: async (command) => {
    try {
      const result = await window.api.apply(command)
      set({ snapshot: applyOps(get().snapshot, result.ops), history: result.history })
      return true
    } catch (error) {
      toastError(error)
      return false
    }
  },

  undo: async () => {
    const result = await window.api.undo()
    if (!result) return
    set({ snapshot: applyOps(get().snapshot, result.ops), history: result.history })
    toast(`Deshecho: ${result.label}`)
  },

  redo: async () => {
    const result = await window.api.redo()
    if (!result) return
    set({ snapshot: applyOps(get().snapshot, result.ops), history: result.history })
    toast(`Rehecho: ${result.label}`)
  },

  replaceAll: async (snapshot) => {
    const { history } = await window.api.replaceAll(snapshot)
    set({ snapshot, history, status: 'ready' })
  },
}))
