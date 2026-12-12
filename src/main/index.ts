import { join } from 'node:path'
import { app, BrowserWindow, Menu, shell } from 'electron'
import { dailyBackup } from './backups'
import { Repo } from './db/repo'
import { registerIpc } from './ipc'
import { buildMenu } from './menu'
import { handlePhotoProtocol, registerPhotoScheme } from './photos'

// Los tests E2E usan un directorio de datos aislado para no tocar los datos reales.
const userDataOverride = process.env.SOCIAL_GRAPH_USER_DATA
if (userDataOverride) app.setPath('userData', userDataOverride)

registerPhotoScheme()

let mainWindow: BrowserWindow | null = null

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    show: false,
    title: 'Social Graph',
    backgroundColor: '#0f1115',
    icon: join(__dirname, '../../resources/icon.png'),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  mainWindow.once('ready-to-show', () => mainWindow?.show())
  mainWindow.on('closed', () => {
    mainWindow = null
  })

  // Los enlaces externos se abren en el navegador, nunca dentro de la app.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url)
    return { action: 'deny' }
  })

  const devUrl = process.env.ELECTRON_RENDERER_URL
  if (!app.isPackaged && devUrl) void mainWindow.loadURL(devUrl)
  else void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
}

app.whenReady().then(() => {
  const dataDir = app.getPath('userData')
  const repo = new Repo(join(dataDir, 'social-graph.db'))
  const backupsDir = join(dataDir, 'backups')
  const photosDir = join(dataDir, 'photos')
  dailyBackup(repo.db, backupsDir)
  handlePhotoProtocol(photosDir)
  registerIpc(repo, { backups: backupsDir, photos: photosDir }, () => mainWindow)
  app.on('will-quit', () => repo.close())

  Menu.setApplicationMenu(buildMenu(() => mainWindow))
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
