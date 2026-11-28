const { contextBridge, ipcRenderer } = require('electron')
// Only installed in the local workbench. Remote platform views have no preload.
contextBridge.exposeInMainWorld('creatorDesktop', Object.freeze({
  prepare: videos => ipcRenderer.invoke('distribution:prepare', videos),
  list: () => ipcRenderer.invoke('distribution:list'),
  show: (id, bounds) => ipcRenderer.invoke('distribution:show', { id, bounds }),
  hide: () => ipcRenderer.invoke('distribution:hide'),
  takeover: id => ipcRenderer.invoke('distribution:takeover', id),
  reload: id => ipcRenderer.invoke('distribution:reload', id),
  retry: id => ipcRenderer.invoke('distribution:retry', id),
  close: () => ipcRenderer.invoke('distribution:close'),
  onChange: callback => {
    const listener = (_event, tasks) => callback(tasks)
    ipcRenderer.on('distribution:changed', listener)
    return () => ipcRenderer.removeListener('distribution:changed', listener)
  },
}))
