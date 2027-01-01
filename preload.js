'use strict';

const { contextBridge, ipcRenderer } = require('electron');

// Kleine Brücke für Update-Prüfung und Wetter. Die App-Seite hat keinen direkten Node-Zugriff.
contextBridge.exposeInMainWorld('jahresplaner', {
  checkUpdate: () => ipcRenderer.invoke('update:check'),
  openDownload: (url) => ipcRenderer.invoke('update:open', url),
  searchPlace: (query) => ipcRenderer.invoke('weather:search', query),
  getWeather: (lat, lon) => ipcRenderer.invoke('weather:get', lat, lon)
});
