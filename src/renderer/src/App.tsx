import { useEffect } from 'react'
import { deleteSelection, isEditingText, openSearch, togglePresentation } from './features/actions/actions'
import { ImportDialogs } from './features/import/ImportDialogs'
import { exportJson, startImport } from './features/import/importExport'
import { SearchPalette } from './features/search/SearchPalette'
import { Workspace } from './features/workspace/Workspace'
import { useData } from './store/data'
import { exportImage } from './store/exporter'
import { initNetworkPersistence } from './store/network'
import { initTheme, useTheme } from './store/theme'
import { useViewStore } from './store/view'
import { Toaster } from './ui/Toaster'

export function App() {
  const setActiveView = useViewStore((s) => s.setActiveView)
  const { load, undo, redo } = useData.getState()

  useEffect(() => {
    void load()
    void initNetworkPersistence()
    void initTheme()
  }, [load])

  useEffect(
    () =>
      window.api.onMenuAction((action) => {
        switch (action.type) {
          case 'view':
            setActiveView(action.view)
            break
          case 'undo':
            void undo()
            break
          case 'redo':
            void redo()
            break
          case 'import':
            void startImport()
            break
          case 'export':
            void exportJson()
            break
          case 'search':
            openSearch()
            break
          case 'delete':
            void deleteSelection()
            break
          case 'presentation':
            togglePresentation()
            break
          case 'export-png':
          case 'export-svg':
            void exportImage(action.type === 'export-png' ? 'png' : 'svg')
            break
        }
      }),
    [setActiveView, undo, redo],
  )

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.key === 'Delete' || e.key === 'Backspace') && !isEditingText(e.target)) {
        void deleteSelection()
        return
      }
      if (!(e.ctrlKey || e.metaKey) || isEditingText(e.target)) return
      const key = e.key.toLowerCase()
      if (key === 'z' && !e.shiftKey) {
        e.preventDefault()
        void undo()
      } else if ((key === 'z' && e.shiftKey) || key === 'y') {
        e.preventDefault()
        void redo()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [undo, redo])

  // Modo presentación: tema claro forzado mientras dure; Esc para salir.
  const presentation = useViewStore((s) => s.presentation)
  useEffect(() => {
    useTheme.getState().force(presentation ? 'light' : null)
    if (!presentation) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') useViewStore.getState().setPresentation(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [presentation])

  return (
    <>
      <Workspace />
      <ImportDialogs />
      <SearchPalette />
      <Toaster />
    </>
  )
}
