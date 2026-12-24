// The official SDK bridge (it carries camera frames to the SDK in the main process)
// plus three small questions the window may ask.
require('@smartspectra/node-sdk/preload');
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('safari', {
  settings: () => ipcRenderer.invoke('safari:settings'),
  consent: (given) => ipcRenderer.invoke('safari:consent', given === true),
  key: () => ipcRenderer.invoke('safari:key'),
});
