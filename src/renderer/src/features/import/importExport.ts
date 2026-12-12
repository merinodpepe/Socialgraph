/** Acciones de Archivo → Importar / Exportar. */
import { analyzeLegacy, type ImportPlan } from '@domain/legacy-import/analyze'
import { parseImportFile } from '@domain/legacy-import/parse'
import { useData } from '@renderer/store/data'
import { toast, toastError } from '@renderer/store/toasts'
import { EXPORT_FORMAT, EXPORT_VERSION, type ExportFile, type Snapshot } from '@shared/schema'
import { create } from 'zustand'

type Pending =
  | { kind: 'legacy'; plan: ImportPlan; fileName: string }
  | { kind: 'native'; snapshot: Snapshot; fileName: string }

interface ImportState {
  pending: Pending | null
  close: () => void
}

/** Importación en curso (el asistente o la confirmación se muestran mientras haya una). */
export const useImport = create<ImportState>()((set) => ({
  pending: null,
  close: () => set({ pending: null }),
}))

export async function startImport(): Promise<void> {
  try {
    const file = await window.api.openJson()
    if (!file) return
    const fileName = file.path.split(/[\\/]/).pop() ?? file.path
    const parsed = parseImportFile(file.content)
    useImport.setState({
      pending:
        parsed.kind === 'native'
          ? { kind: 'native', snapshot: parsed.snapshot, fileName }
          : { kind: 'legacy', plan: analyzeLegacy(parsed.file), fileName },
    })
  } catch (error) {
    toastError(error)
  }
}

export async function exportJson(): Promise<void> {
  try {
    const file: ExportFile = {
      format: EXPORT_FORMAT,
      version: EXPORT_VERSION,
      exportedAt: new Date().toISOString(),
      data: useData.getState().snapshot,
    }
    const name = `social-graph-${file.exportedAt.slice(0, 10)}.json`
    const path = await window.api.saveJson(JSON.stringify(file, null, 2), name)
    if (path) toast(`Exportado en ${path}`)
  } catch (error) {
    toastError(error)
  }
}
