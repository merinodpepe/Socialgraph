/** Acciones globales (menú nativo y atajos), válidas desde cualquier vista. */
import { deletePerson, deleteTie } from '@domain/commands'
import { useData } from '@renderer/store/data'
import { useSelection } from '@renderer/store/selection'
import { toast } from '@renderer/store/toasts'
import { useViewStore } from '@renderer/store/view'

export function isEditingText(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  )
}

/** Aviso con botón para deshacer lo último. */
export function undoableToast(message: string): void {
  toast(message, { action: { label: 'Deshacer', run: () => void useData.getState().undo() } })
}

/** Borra la persona o el vínculo seleccionado (con deshacer). "Yo" no se puede borrar. */
export async function deleteSelection(): Promise<void> {
  const { selection, select } = useSelection.getState()
  if (!selection) return
  const { snapshot, run } = useData.getState()
  const person = selection.kind === 'person' ? snapshot.persons.find((p) => p.id === selection.id) : null
  if (person?.isMe) {
    toast('No puedes borrarte a ti mismo.', { tone: 'error' })
    return
  }
  const command =
    selection.kind === 'person' ? deletePerson(snapshot, selection.id) : deleteTie(snapshot, selection.id)
  if (await run(command)) {
    select(null)
    undoableToast(`${command.label}.`)
  }
}

export function openSearch(): void {
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }))
}

export function togglePresentation(): void {
  const { presentation, setPresentation, setActiveView } = useViewStore.getState()
  if (!presentation && useData.getState().snapshot.persons.length === 0) return
  setActiveView('red')
  setPresentation(!presentation)
}
