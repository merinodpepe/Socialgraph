import { type Api, IPC, type MenuAction } from '@shared/ipc'
import { contextBridge, type IpcRendererEvent, ipcRenderer } from 'electron'

const api: Api = {
  onMenuAction(callback) {
    const listener = (_event: IpcRendererEvent, action: MenuAction) => callback(action)
    ipcRenderer.on(IPC.menuAction, listener)
    return () => ipcRenderer.removeListener(IPC.menuAction, listener)
  },
  load: () => ipcRenderer.invoke(IPC.load),
  apply: (command) => ipcRenderer.invoke(IPC.apply, command),
  undo: () => ipcRenderer.invoke(IPC.undo),
  redo: () => ipcRenderer.invoke(IPC.redo),
  replaceAll: (snapshot) => ipcRenderer.invoke(IPC.replaceAll, snapshot),
  getViewState: (key) => ipcRenderer.invoke(IPC.getViewState, key),
  setViewState: (key, value) => ipcRenderer.invoke(IPC.setViewState, key, value),
  openJson: () => ipcRenderer.invoke(IPC.openJson),
  saveJson: (content, defaultName) => ipcRenderer.invoke(IPC.saveJson, content, defaultName),
  pickPhoto: (personId) => ipcRenderer.invoke(IPC.pickPhoto, personId),
  photoFromBytes: (personId, bytes) => ipcRenderer.invoke(IPC.photoFromBytes, personId, bytes),
  saveFile: (bytes, defaultName, filter) => ipcRenderer.invoke(IPC.saveFile, bytes, defaultName, filter),
}

contextBridge.exposeInMainWorld('api', api)
