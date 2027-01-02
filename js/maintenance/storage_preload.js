"use strict";
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("nextStorage", {
  request: (action, options) => ipcRenderer.invoke("next-storage:action", action, options),
  onTab: callback => { ipcRenderer.on("next-storage:tab", (_event, tab) => callback(tab)); }
});
