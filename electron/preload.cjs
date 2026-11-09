const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('soundboard', {
  setHotkeys(bindings) {
    return ipcRenderer.invoke('hotkeys:set', bindings)
  },
  onHotkey(callback) {
    const listener = (_event, hotkey) => callback(hotkey)
    ipcRenderer.on('hotkey', listener)
    return () => ipcRenderer.removeListener('hotkey', listener)
  },
})
