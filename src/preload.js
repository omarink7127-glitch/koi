const { contextBridge, ipcRenderer } = require('electron');
const on = (ch, fn) => ipcRenderer.on(ch, (_, v) => fn(v));
contextBridge.exposeInMainWorld('api', {
  get: () => ipcRenderer.invoke('cfg:get'), set: p => ipcRenderer.send('cfg:set', p), quit: () => ipcRenderer.send('quit'),
  status: () => ipcRenderer.invoke('status'), audioStatus: s => ipcRenderer.send('audio-status', s),
  onCfg: fn => on('cfg', fn), onInput: fn => on('input', fn), onPause: fn => on('pause', fn), onStatus: fn => on('status', fn)
});
