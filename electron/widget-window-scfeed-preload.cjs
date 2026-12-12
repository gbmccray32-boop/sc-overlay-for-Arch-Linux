"use strict";

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("archverseNativeWidget", {
  ready: () => ipcRenderer.send("widget-window:ready"),
  active: (on) => ipcRenderer.send("widget-window:active", on === true),
  openUrl: (url) => ipcRenderer.send("widget-window:open-url", String(url || "")),
  pickTone: () => ipcRenderer.invoke("scfeed:pick-tone"),
  clearTone: () => ipcRenderer.invoke("scfeed:clear-tone"),
  menuState: () => ipcRenderer.invoke("widget-window:menu-state"),
  updateAppearance: (patch) => ipcRenderer.invoke("widget-window:update-appearance", patch),
  menuAction: (action) => ipcRenderer.invoke("widget-window:menu-action", String(action || "")),
  resize: (phase, x, y) => ipcRenderer.send("widget-window:resize", {
    phase: String(phase || ""),
    x: Number(x),
    y: Number(y),
  }),
  onMenuState: (callback) => ipcRenderer.on("widget-window:menu-state", (_event, state) => callback(state)),
  drag: (phase, x, y) => ipcRenderer.send("widget-window:drag", {
    phase: String(phase || ""),
    x: Number(x),
    y: Number(y),
  }),
  onState: (callback) => ipcRenderer.on("widget-window-preview:state", (_event, state) => callback(state)),
});
