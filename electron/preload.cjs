"use strict";

const { contextBridge, ipcRenderer } = require("electron");

// Keep the renderer on a narrow, validated bridge. Do not expose Node.js,
// ipcRenderer, filesystem access, or arbitrary IPC channel names to the page.
contextBridge.exposeInMainWorld(
  "hydraDesktop",
  Object.freeze({
    runtime: "electron",
    getVersion: () => ipcRenderer.invoke("hydra:get-version"),
    openExternal: (url) => ipcRenderer.invoke("hydra:open-external", url)
  })
);
