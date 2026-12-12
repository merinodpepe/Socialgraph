import { IPC, type MenuAction, VIEWS } from '@shared/ipc'
import { type BrowserWindow, Menu, type MenuItemConstructorOptions } from 'electron'

export function buildMenu(getWindow: () => BrowserWindow | null): Menu {
  const send = (action: MenuAction) => getWindow()?.webContents.send(IPC.menuAction, action)

  const template: MenuItemConstructorOptions[] = [
    {
      label: 'Archivo',
      submenu: [
        { label: 'Importar JSON…', accelerator: 'CmdOrCtrl+O', click: () => send({ type: 'import' }) },
        { label: 'Exportar JSON…', accelerator: 'CmdOrCtrl+Shift+E', click: () => send({ type: 'export' }) },
        { type: 'separator' },
        {
          label: 'Exportar imagen PNG…',
          accelerator: 'CmdOrCtrl+E',
          click: () => send({ type: 'export-png' }),
        },
        {
          label: 'Exportar imagen SVG…',
          accelerator: 'CmdOrCtrl+Alt+E',
          click: () => send({ type: 'export-svg' }),
        },
        { type: 'separator' },
        { role: 'quit', label: 'Salir' },
      ],
    },
    {
      label: 'Editar',
      submenu: [
        // registerAccelerator: false → el atajo se muestra pero lo gestiona la ventana,
        // así Ctrl+Z dentro de un campo de texto deshace el texto y no el grafo.
        {
          label: 'Deshacer',
          accelerator: 'CmdOrCtrl+Z',
          registerAccelerator: false,
          click: () => send({ type: 'undo' }),
        },
        {
          label: 'Rehacer',
          accelerator: 'CmdOrCtrl+Shift+Z',
          registerAccelerator: false,
          click: () => send({ type: 'redo' }),
        },
        { type: 'separator' },
        {
          label: 'Buscar…',
          accelerator: 'CmdOrCtrl+K',
          registerAccelerator: false,
          click: () => send({ type: 'search' }),
        },
        {
          label: 'Borrar selección',
          accelerator: 'Delete',
          registerAccelerator: false,
          click: () => send({ type: 'delete' }),
        },
        { type: 'separator' },
        { role: 'cut', label: 'Cortar' },
        { role: 'copy', label: 'Copiar' },
        { role: 'paste', label: 'Pegar' },
        { role: 'selectAll', label: 'Seleccionar todo' },
      ],
    },
    {
      label: 'Ver',
      submenu: [
        ...VIEWS.map(
          (v): MenuItemConstructorOptions => ({
            label: v.label,
            accelerator: v.accelerator,
            click: () => send({ type: 'view', view: v.id }),
          }),
        ),
        { type: 'separator' },
        {
          label: 'Modo presentación',
          accelerator: 'CmdOrCtrl+P',
          click: () => send({ type: 'presentation' }),
        },
        { role: 'togglefullscreen', label: 'Pantalla completa' },
        { role: 'resetZoom', label: 'Tamaño real' },
        { role: 'zoomIn', label: 'Acercar' },
        { role: 'zoomOut', label: 'Alejar' },
        { type: 'separator' },
        { role: 'reload', label: 'Recargar' },
        { role: 'toggleDevTools', label: 'Herramientas de desarrollo' },
      ],
    },
  ]
  return Menu.buildFromTemplate(template)
}
