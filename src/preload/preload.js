const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('pauleteAPI', {
  notes: {
    list: () => ipcRenderer.invoke('notes:list'),
    get: (id) => ipcRenderer.invoke('notes:get', id),
    create: (payload) => ipcRenderer.invoke('notes:create', payload),
    update: (id, title, content) => ipcRenderer.invoke('notes:update', { id, title, content }),
    rename: (id, title) => ipcRenderer.invoke('notes:rename', { id, title }),
    delete: (id) => ipcRenderer.invoke('notes:delete', id),
    importTxt: () => ipcRenderer.invoke('notes:importTxt'),
    saveToFile: (id) => ipcRenderer.invoke('notes:saveToFile', id),
  },
  settings: {
    getAll: () => ipcRenderer.invoke('settings:getAll'),
    set: (key, value) => ipcRenderer.invoke('settings:set', { key, value }),
  },
  app: {
    openDataFolder: () => ipcRenderer.invoke('app:openDataFolder'),
    getVersion: () => ipcRenderer.invoke('app:getVersion'),
  },
  customization: {
    pickFont: () => ipcRenderer.invoke('customization:pickFont'),
    resetFont: () => ipcRenderer.invoke('customization:resetFont'),
    pickBackground: () => ipcRenderer.invoke('customization:pickBackground'),
    resetBackground: () => ipcRenderer.invoke('customization:resetBackground'),
    pickCustomSound: () => ipcRenderer.invoke('customization:pickCustomSound'),
    resolveUrl: (kind, fileName) => ipcRenderer.invoke('customization:resolveUrl', { kind, fileName }),
  },
});
