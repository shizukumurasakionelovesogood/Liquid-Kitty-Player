const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  scanAudio: (dir) => ipcRenderer.invoke('scan-audio', dir),
  probeCover: (file) => ipcRenderer.invoke('probe-cover', file),
  chooseMusicDir: () => ipcRenderer.invoke('choose-music-dir'),
  minimizeWindow: () => ipcRenderer.invoke('minimize-window'),
  maximizeWindow: () => ipcRenderer.invoke('maximize-window'),
  closeWindow: () => ipcRenderer.invoke('close-window')
});

