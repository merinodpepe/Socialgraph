import { create } from 'zustand'
import { toast, toastError } from './toasts'
import { useViewStore } from './view'

export type ImageFormat = 'png' | 'svg'

interface ExporterState {
  /** Lo registra la vista Red mientras está abierta (es la que sabe dibujar la imagen). */
  exportImage: ((format: ImageFormat) => Promise<string | null>) | null
  register: (fn: ExporterState['exportImage']) => void
}

export const useExporter = create<ExporterState>()((set) => ({
  exportImage: null,
  register: (exportImage) => set({ exportImage }),
}))

export async function exportImage(format: ImageFormat): Promise<void> {
  const fn = useExporter.getState().exportImage
  if (!fn) {
    useViewStore.getState().setActiveView('red')
    toast('La imagen se exporta desde la vista Red: ya la tienes abierta, vuelve a pulsar exportar.')
    return
  }
  try {
    const path = await fn(format)
    if (path) toast(`Imagen guardada en ${path}`)
  } catch (error) {
    toastError(error)
  }
}
