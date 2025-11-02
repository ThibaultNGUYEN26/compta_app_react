// electron/preload.js (CommonJS)
// Preload scripts are executed as CommonJS by default.
const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('api', {
	readSettings: async () => ipcRenderer.invoke('settings:read'),
	writeSettings: async (data) => ipcRenderer.invoke('settings:write', data),
	getSettingsPath: async () => ipcRenderer.invoke('settings:path'),
	chooseDirectory: async () => ipcRenderer.invoke('dialog:choose-dir'),
	openPath: async (p) => ipcRenderer.invoke('shell:open-path', p),
	addExcelRow: async (payload) => ipcRenderer.invoke('excel:add-row', payload),
	changeLocation: async (newDir) => ipcRenderer.invoke('location:change', newDir),
})
