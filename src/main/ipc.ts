import { readFile, writeFile } from 'node:fs/promises'
import { type ChangeResult, IPC } from '@shared/ipc'
import { CommandSchema, SnapshotSchema } from '@shared/schema'
import { type BrowserWindow, dialog, ipcMain } from 'electron'
import { z } from 'zod'
import { preImportBackup } from './backups'
import type { AppliedChange, Repo } from './db/repo'
import { savePhoto } from './photos'

const JSON_FILTERS = [{ name: 'JSON', extensions: ['json'] }]

export function registerIpc(
  repo: Repo,
  dirs: { backups: string; photos: string },
  getWindow: () => BrowserWindow | null,
): void {
  const withHistory = (change: AppliedChange | null): ChangeResult | null =>
    change && { ...change, history: repo.history() }

  ipcMain.handle(IPC.load, () => ({ snapshot: repo.snapshot(), history: repo.history() }))

  ipcMain.handle(IPC.apply, (_e, raw: unknown) => withHistory(repo.apply(CommandSchema.parse(raw))))
  ipcMain.handle(IPC.undo, () => withHistory(repo.undo()))
  ipcMain.handle(IPC.redo, () => withHistory(repo.redo()))

  ipcMain.handle(IPC.replaceAll, (_e, raw: unknown) => {
    const snapshot = SnapshotSchema.parse(raw)
    preImportBackup(repo.db, dirs.backups)
    repo.replaceAll(snapshot)
    return { history: repo.history() }
  })

  ipcMain.handle(IPC.getViewState, (_e, key: unknown) => repo.getViewState(z.string().parse(key)))
  ipcMain.handle(IPC.setViewState, (_e, key: unknown, value: unknown) =>
    repo.setViewState(z.string().parse(key), value),
  )

  ipcMain.handle(IPC.openJson, async () => {
    const win = getWindow()
    const options = { properties: ['openFile' as const], filters: JSON_FILTERS }
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    const path = result.filePaths[0]
    if (result.canceled || !path) return null
    return { path, content: await readFile(path, 'utf-8') }
  })

  ipcMain.handle(IPC.pickPhoto, async (_e, rawId: unknown) => {
    const personId = z.string().min(1).parse(rawId)
    const win = getWindow()
    const options = {
      properties: ['openFile' as const],
      filters: [{ name: 'Imágenes', extensions: ['jpg', 'jpeg', 'png'] }],
    }
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    const path = result.filePaths[0]
    if (result.canceled || !path) return null
    return savePhoto(dirs.photos, personId, await readFile(path))
  })

  ipcMain.handle(IPC.photoFromBytes, (_e, rawId: unknown, rawBytes: unknown) =>
    savePhoto(dirs.photos, z.string().min(1).parse(rawId), z.instanceof(Uint8Array).parse(rawBytes)),
  )

  ipcMain.handle(IPC.saveFile, async (_e, rawBytes: unknown, rawName: unknown, rawFilter: unknown) => {
    const bytes = z.instanceof(Uint8Array).parse(rawBytes)
    const defaultPath = z.string().parse(rawName)
    const filter = z.object({ name: z.string(), extensions: z.array(z.string()) }).parse(rawFilter)
    const win = getWindow()
    const options = { defaultPath, filters: [filter] }
    const result = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options)
    if (result.canceled || !result.filePath) return null
    await writeFile(result.filePath, bytes)
    return result.filePath
  })

  ipcMain.handle(IPC.saveJson, async (_e, rawContent: unknown, rawName: unknown) => {
    const content = z.string().parse(rawContent)
    const defaultPath = z.string().parse(rawName)
    const win = getWindow()
    const options = { defaultPath, filters: JSON_FILTERS }
    const result = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options)
    if (result.canceled || !result.filePath) return null
    await writeFile(result.filePath, content, 'utf-8')
    return result.filePath
  })
}
