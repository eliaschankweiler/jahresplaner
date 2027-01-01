'use strict';

const { contextBridge, ipcRenderer } = require('electron');

// Kleine Brücke für die Update-Prüfung. Die App-Seite hat keinen direkten Node-Zugriff.
contextBridge.exposeInMainWorld('jahresplaner', {
  checkUpdate: () => ipcRenderer.invoke('update:check'),
  openDownload: (url) => ipcRenderer.invoke('update:open', url)
});
