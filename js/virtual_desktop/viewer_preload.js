"use strict";

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("desktopViewer", {
  state: () => ipcRenderer.invoke("next-viewer:state"),
  onState(callback) {
    ipcRenderer.on("next-viewer:state", (_event, state) => callback(state));
  },
  capture: (revision, displayed) => ipcRenderer.invoke("next-viewer:capture", revision, displayed),
  files: (revision, action, name, size) => ipcRenderer.invoke("next-viewer:files", revision, action, name, size),
  onProgress(callback) {
    ipcRenderer.on("next-viewer:progress", (_event, done, total) => callback(done, total));
  },
  input: (revision, input) => ipcRenderer.invoke("next-viewer:input", revision, input),
  command: (revision, action, width, height) => ipcRenderer.invoke("next-viewer:command", revision, action, width, height)
});
