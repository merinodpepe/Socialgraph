import { create } from 'zustand'

export interface Toast {
  id: number
  message: string
  tone: 'info' | 'error'
  action?: { label: string; run: () => void }
}

interface ToastState {
  toasts: Toast[]
  show: (message: string, options?: { tone?: Toast['tone']; action?: Toast['action'] }) => void
  dismiss: (id: number) => void
}

export const TOAST_MS = 6000
let nextId = 1

export const useToasts = create<ToastState>()((set, get) => ({
  toasts: [],
  show: (message, options = {}) => {
    const id = nextId++
    set({ toasts: [...get().toasts, { id, message, tone: options.tone ?? 'info', action: options.action }] })
    setTimeout(() => get().dismiss(id), TOAST_MS)
  },
  dismiss: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
}))

export const toast = (message: string, options?: Parameters<ToastState['show']>[1]) =>
  useToasts.getState().show(message, options)

export const toastError = (error: unknown) =>
  toast(error instanceof Error ? error.message : String(error), { tone: 'error' })
