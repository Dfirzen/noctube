const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  // Video Analysis
  analyzeUrl: (url) => ipcRenderer.invoke('backend:analyze-url', url),

  // Media Download
  downloadMedia: (options) => ipcRenderer.invoke('backend:download-media', options),

  // Cancel Download
  cancelDownload: () => ipcRenderer.invoke('backend:cancel-download'),

  // Native Dialogs & System
  selectDirectory: (defaultPath) => ipcRenderer.invoke('dialog:select-directory', defaultPath),
  selectCookieFile: (defaultPath) => ipcRenderer.invoke('dialog:select-cookie-file', defaultPath),
  fileExists: (filePath) => ipcRenderer.invoke('fs:file-exists', filePath),
  getDefaultDownloadDir: () => ipcRenderer.invoke('app:get-default-download-dir'),
  getAppVersion: () => ipcRenderer.invoke('app:get-version'),
  getCapabilities: () => ipcRenderer.invoke('backend:get-capabilities'),
  openFolder: (folderPath) => ipcRenderer.invoke('shell:open-folder', folderPath),
  openFile: (filePath) => ipcRenderer.invoke('shell:open-file', filePath),
  openExternal: (url) => ipcRenderer.invoke('shell:open-external', url),

  // Atualização do próprio app (GitHub Releases)
  checkForUpdate: () => ipcRenderer.invoke('update:check-auto'),
  checkForUpdateNow: () => ipcRenderer.invoke('update:check-now'),
  dismissUpdate: (tag) => ipcRenderer.invoke('update:dismiss', tag),
  downloadUpdate: () => ipcRenderer.invoke('update:download'),
  onUpdateProgress: (callback) => {
    const subscription = (event, data) => callback(data);
    ipcRenderer.on('update:progress', subscription);
    return () => {
      ipcRenderer.removeListener('update:progress', subscription);
    };
  },

  // Progress Event Stream Listener
  onProgress: (callback) => {
    const subscription = (event, data) => callback(data);
    ipcRenderer.on('download:progress', subscription);
    // Return unsubscribe function
    return () => {
      ipcRenderer.removeListener('download:progress', subscription);
    };
  }
});
