/**
 * Preload Script for DevWorkspace Automator
 * 
 * Safely bridges Electron Main process and Renderer UI
 * with contextIsolation: true and nodeIntegration: false.
 */

import { contextBridge, ipcRenderer } from "electron";

// Expose safe API to the renderer under window.devWorkspaceElectron
contextBridge.exposeInMainWorld("devWorkspaceElectron", {
  getApiUrl: () => ipcRenderer.invoke("app:get-api-url"),
  getVersion: () => ipcRenderer.invoke("app:get-version"),
  getStoragePath: () => ipcRenderer.invoke("app:get-storage-path"),
  getPlatform: () => process.platform,
  ping: () => ipcRenderer.invoke("app:ping"),
});

// Also inject active API URL dynamically if retrieved at startup
ipcRenderer.invoke("app:get-api-url").then((url: string) => {
  if (url && typeof window !== "undefined") {
    window.__DEVWORKSPACE_API_URL__ = url;
  }
}).catch(() => {});
