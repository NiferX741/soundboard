const { app, BrowserWindow, Menu, session, shell, globalShortcut, ipcMain } = require('electron')
const path = require('node:path')

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  let win = null
  const registered = new Set()

  function createWindow() {
    win = new BrowserWindow({
      width: 1100,
      height: 760,
      minWidth: 420,
      minHeight: 520,
      title: 'Soundboard',
      backgroundColor: '#0d0d12',
      icon: path.join(__dirname, '../assets/icon.png'),
      autoHideMenuBar: true,
      webPreferences: {
        preload: path.join(__dirname, 'preload.cjs'),
        contextIsolation: true,
        sandbox: true,
        backgroundThrottling: false,
      },
    })
    win.loadFile(path.join(__dirname, '../dist/index.html'))
    win.webContents.setWindowOpenHandler(({ url }) => {
      if (/^https?:/.test(url)) shell.openExternal(url)
      return { action: 'deny' }
    })
    win.on('closed', () => {
      win = null
    })
  }

  function clearHotkeys() {
    for (const accelerator of registered) globalShortcut.unregister(accelerator)
    registered.clear()
  }

  ipcMain.handle('hotkeys:set', (_event, bindings) => {
    clearHotkeys()
    const failed = []
    if (!Array.isArray(bindings)) return failed
    for (const binding of bindings) {
      const hotkey = typeof binding?.hotkey === 'string' ? binding.hotkey : ''
      const accelerator = typeof binding?.accelerator === 'string' ? binding.accelerator : ''
      if (!hotkey || !accelerator) {
        if (hotkey) failed.push(hotkey)
        continue
      }
      let ok = false
      try {
        ok = globalShortcut.register(accelerator, () => {
          if (win && !win.isDestroyed()) win.webContents.send('hotkey', hotkey)
        })
      } catch {
        ok = false
      }
      if (ok) registered.add(accelerator)
      else failed.push(hotkey)
    }
    return failed
  })

  app.on('second-instance', () => {
    if (!win) return
    if (win.isMinimized()) win.restore()
    win.focus()
  })

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null)
    // Le micro n'est jamais utilisé : l'accès sert uniquement à obtenir le nom des périphériques de sortie audio.
    session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
      callback(permission === 'media')
    })
    createWindow()
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })

  app.on('will-quit', () => {
    globalShortcut.unregisterAll()
  })

  app.on('window-all-closed', () => {
    app.quit()
  })
}
