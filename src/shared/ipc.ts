/** Contrato entre el proceso main y la ventana. Única fuente de verdad para los canales IPC. */
import type { Command, Op, Snapshot } from './schema'

export const VIEWS = [
  { id: 'red', label: 'Red', accelerator: 'CmdOrCtrl+1' },
  { id: '3d', label: '3D', accelerator: 'CmdOrCtrl+2' },
  { id: 'arbol', label: 'Árbol familiar', accelerator: 'CmdOrCtrl+3' },
  { id: 'analisis', label: 'Análisis', accelerator: 'CmdOrCtrl+4' },
] as const

export type ViewId = (typeof VIEWS)[number]['id']

export type MenuAction =
  | { type: 'view'; view: ViewId }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'import' }
  | { type: 'export' }
  | { type: 'export-png' }
  | { type: 'export-svg' }
  | { type: 'search' }
  | { type: 'delete' }
  | { type: 'presentation' }

export interface HistoryInfo {
  undoLabel: string | null
  redoLabel: string | null
}

/** Resultado de cualquier cambio: las operaciones a aplicar a la foto en memoria y el estado del historial. */
export interface ChangeResult {
  label: string
  ops: Op[]
  history: HistoryInfo
}

export interface OpenedFile {
  path: string
  content: string
}

/** Protocolo con el que la ventana carga las fotos guardadas. */
export const PHOTO_SCHEME = 'sg-photo'
/** Nombres de archivo de foto válidos (los genera el proceso main). */
export const PHOTO_FILE_PATTERN = /^[a-zA-Z0-9-]+-\d+\.jpg$/

export function photoUrl(fileName: string): string {
  return `${PHOTO_SCHEME}://p/${encodeURIComponent(fileName)}`
}

export const IPC = {
  menuAction: 'menu:action',
  load: 'db:load',
  apply: 'db:apply',
  undo: 'db:undo',
  redo: 'db:redo',
  replaceAll: 'db:replace-all',
  getViewState: 'view:get',
  setViewState: 'view:set',
  openJson: 'file:open-json',
  saveJson: 'file:save-json',
  saveFile: 'file:save',
  pickPhoto: 'photo:pick',
  photoFromBytes: 'photo:from-bytes',
} as const

export interface Api {
  /** Se suscribe a las acciones del menú nativo. Devuelve la función para desuscribirse. */
  onMenuAction(callback: (action: MenuAction) => void): () => void
  load(): Promise<{ snapshot: Snapshot; history: HistoryInfo }>
  apply(command: Command): Promise<ChangeResult>
  undo(): Promise<ChangeResult | null>
  redo(): Promise<ChangeResult | null>
  /** Sustituye todos los datos. Hace una copia de seguridad antes. */
  replaceAll(snapshot: Snapshot): Promise<{ history: HistoryInfo }>
  /** Preferencias de visualización guardadas (null si no hay). */
  getViewState(key: string): Promise<unknown>
  setViewState(key: string, value: unknown): Promise<void>
  /** Diálogo nativo para elegir un JSON. null si se cancela. */
  openJson(): Promise<OpenedFile | null>
  /** Diálogo nativo para guardar un JSON. Devuelve la ruta o null si se cancela. */
  saveJson(content: string, defaultName: string): Promise<string | null>
  /** Elige una imagen con el diálogo nativo y la guarda como foto. Devuelve el nombre o null. */
  pickPhoto(personId: string): Promise<string | null>
  /** Guarda como foto una imagen soltada sobre la ficha. Devuelve el nombre del archivo. */
  photoFromBytes(personId: string, bytes: Uint8Array): Promise<string>
  /** Diálogo nativo para guardar bytes (imágenes). Devuelve la ruta o null si se cancela. */
  saveFile(
    bytes: Uint8Array,
    defaultName: string,
    filter: { name: string; extensions: string[] },
  ): Promise<string | null>
}
