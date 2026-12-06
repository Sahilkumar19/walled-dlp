import { contextBridge, ipcRenderer } from 'electron';
contextBridge.exposeInMainWorld('walled', {
  command: (action: string) => ipcRenderer.invoke('walled:dashboard', action)
});
