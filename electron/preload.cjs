const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('euphoriaDesktop', {
  isDesktop: true,
  platform: process.platform,
  selectDirectory: () => ipcRenderer.invoke('euphoria:select-directory'),
  saveTrackToFolder: (payload) => ipcRenderer.invoke('euphoria:save-track', payload),
  openMusicFolder: () => ipcRenderer.invoke('euphoria:open-music-folder'),
  getAppInfo: () => ipcRenderer.invoke('euphoria:get-app-info'),
});
