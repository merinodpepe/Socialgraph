import * as Menu from '@radix-ui/react-dropdown-menu'
import { openSearch } from '@renderer/features/actions/actions'
import { AnalysisView } from '@renderer/features/analysis/AnalysisView'
import { Birthdays } from '@renderer/features/circles/Birthdays'
import { CirclesPanel } from '@renderer/features/circles/CirclesPanel'
import { FamilyTreeView } from '@renderer/features/family-tree/FamilyTreeView'
import { exportJson, startImport } from '@renderer/features/import/importExport'
import { Inspector } from '@renderer/features/inspector/Inspector'
import { Legend } from '@renderer/features/network2d/Legend'
import { Network2D } from '@renderer/features/network2d/Network2D'
import { NetworkToolbar } from '@renderer/features/network2d/NetworkToolbar'
import { Network3D } from '@renderer/features/network3d/Network3D'
import { cn } from '@renderer/lib/cn'
import { useData } from '@renderer/store/data'
import { exportImage } from '@renderer/store/exporter'
import { type ThemePreference, useTheme } from '@renderer/store/theme'
import { useViewStore } from '@renderer/store/view'
import { Button } from '@renderer/ui/Button'
import { EmptyState } from '@renderer/ui/EmptyState'
import { VIEWS, type ViewId } from '@shared/ipc'
import {
  BarChart3,
  Box,
  Download,
  FileUp,
  GitFork,
  type LucideIcon,
  Monitor,
  Moon,
  Network,
  Presentation,
  Redo2,
  Search,
  Sun,
  Undo2,
  X,
} from 'lucide-react'

const VIEW_ICONS: Record<ViewId, LucideIcon> = {
  red: Network,
  '3d': Box,
  arbol: GitFork,
  analisis: BarChart3,
}

const THEME_CYCLE: Record<ThemePreference, { next: ThemePreference; icon: LucideIcon; label: string }> = {
  system: { next: 'light', icon: Monitor, label: 'Tema: como el sistema' },
  light: { next: 'dark', icon: Sun, label: 'Tema: claro' },
  dark: { next: 'system', icon: Moon, label: 'Tema: oscuro' },
}

const MENU_ITEM = 'rounded px-2 py-1.5 outline-none data-[highlighted]:bg-surface-2'

export function Workspace() {
  const activeView = useViewStore((s) => s.activeView)
  const setActiveView = useViewStore((s) => s.setActiveView)
  const view = VIEWS.find((v) => v.id === activeView) ?? VIEWS[0]
  const snapshot = useData((s) => s.snapshot)
  const history = useData((s) => s.history)
  const undo = useData((s) => s.undo)
  const redo = useData((s) => s.redo)
  const isEmpty = snapshot.persons.length === 0
  const presentation = useViewStore((s) => s.presentation)
  const setPresentation = useViewStore((s) => s.setPresentation)
  const themePreference = useTheme((s) => s.preference)
  const theme = THEME_CYCLE[themePreference]

  if (presentation) {
    return (
      <div className="relative h-screen bg-bg text-fg" data-testid="presentation">
        <main className="absolute inset-0" role="tabpanel" aria-label={view.label}>
          <Network2D />
        </main>
        <Button
          size="sm"
          className="absolute top-3 right-3 z-10 shadow"
          onClick={() => setPresentation(false)}
        >
          <X className="size-3.5" /> Salir de la presentación (Esc)
        </Button>
      </div>
    )
  }

  return (
    <div className="grid h-screen grid-cols-[260px_1fr_340px] grid-rows-[48px_1fr] bg-bg text-fg">
      <header className="col-span-3 flex items-center gap-4 border-border border-b bg-surface px-4">
        <span className="font-semibold tracking-tight">Social Graph</span>
        <div className="flex gap-1" role="tablist" aria-label="Vistas">
          {VIEWS.map((v) => {
            const Icon = VIEW_ICONS[v.id]
            const selected = v.id === activeView
            return (
              <button
                key={v.id}
                type="button"
                role="tab"
                aria-selected={selected}
                title={`${v.label} (${v.accelerator.replace('CmdOrCtrl', 'Ctrl')})`}
                onClick={() => setActiveView(v.id)}
                className={cn(
                  'flex items-center gap-2 rounded-md px-3 py-1.5 text-sm transition-colors',
                  selected ? 'bg-accent text-accent-fg' : 'text-muted hover:bg-surface-2 hover:text-fg',
                )}
              >
                <Icon className="size-4" aria-hidden />
                {v.label}
              </button>
            )
          })}
        </div>
        <div className="ml-auto flex items-center gap-1">
          <Menu.Root>
            <Menu.Trigger asChild>
              <Button variant="ghost" size="sm" disabled={isEmpty}>
                <Download className="size-4" /> Exportar
              </Button>
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Content
                align="end"
                sideOffset={6}
                className="z-50 min-w-60 rounded-lg border border-border bg-surface p-1 text-fg text-sm shadow-xl"
              >
                <Menu.Item className={MENU_ITEM} onSelect={() => void exportImage('png')}>
                  Imagen PNG de la red (alta resolución)
                </Menu.Item>
                <Menu.Item className={MENU_ITEM} onSelect={() => void exportImage('svg')}>
                  Imagen SVG de la red (vectorial)
                </Menu.Item>
                <Menu.Separator className="my-1 h-px bg-border" />
                <Menu.Item className={MENU_ITEM} onSelect={() => void exportJson()}>
                  Copia de todos los datos (JSON)
                </Menu.Item>
              </Menu.Content>
            </Menu.Portal>
          </Menu.Root>
          <Button
            variant="ghost"
            size="sm"
            disabled={isEmpty}
            title="Modo presentación: solo la red, en claro"
            onClick={() => {
              setActiveView('red')
              setPresentation(true)
            }}
          >
            <Presentation className="size-4" /> Presentar
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-label={theme.label}
            title={`${theme.label} (clic para cambiar)`}
            onClick={() => useTheme.getState().setPreference(theme.next)}
          >
            <theme.icon className="size-4" />
          </Button>
          <Button variant="ghost" size="sm" onClick={openSearch}>
            <Search className="size-4" /> Buscar <kbd className="text-muted">Ctrl+K</kbd>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-label="Deshacer"
            title={history.undoLabel ? `Deshacer: ${history.undoLabel} (Ctrl+Z)` : 'Nada que deshacer'}
            disabled={!history.undoLabel}
            onClick={() => void undo()}
          >
            <Undo2 className="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-label="Rehacer"
            title={history.redoLabel ? `Rehacer: ${history.redoLabel} (Ctrl+Shift+Z)` : 'Nada que rehacer'}
            disabled={!history.redoLabel}
            onClick={() => void redo()}
          >
            <Redo2 className="size-4" />
          </Button>
        </div>
      </header>

      <aside
        className="flex flex-col overflow-hidden border-border border-r bg-surface"
        aria-label="Círculos"
      >
        <div className="min-h-0 flex-1">
          <CirclesPanel />
        </div>
        <Birthdays />
      </aside>

      <main className="relative overflow-hidden" role="tabpanel" aria-label={view.label}>
        {isEmpty ? (
          <EmptyState icon={FileUp} title="Todavía no hay nadie">
            Importa tu <code>mis_amistades.json</code> de la versión anterior o una copia exportada.
            <Button variant="primary" className="mt-4" onClick={() => void startImport()}>
              <FileUp className="size-4" /> Importar JSON… (Ctrl+O)
            </Button>
          </EmptyState>
        ) : view.id === 'red' ? (
          <>
            <Network2D />
            <NetworkToolbar />
            <Legend />
          </>
        ) : view.id === '3d' ? (
          <Network3D />
        ) : view.id === 'arbol' ? (
          <FamilyTreeView />
        ) : (
          <AnalysisView />
        )}
      </main>

      <aside className="overflow-hidden border-border border-l bg-surface" aria-label="Inspector">
        <Inspector />
      </aside>
    </div>
  )
}
