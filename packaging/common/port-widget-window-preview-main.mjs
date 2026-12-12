import { standaloneWidgets } from "./widget-window-standalone.mjs";

const mustReplace = (source, before, after, label) => {
  const count = source.split(before).length - 1;
  if (count !== 1) throw new Error(`${label}: expected one anchor, found ${count}`);
  return source.replace(before, after);
};

const previewRuntime = `// ARCHVERSE_WIDGET_WINDOW_PREVIEW_RUNTIME
let widgetWindowPreviewIpcReady = false;
let widgetWindowPreviewPointerTimer = null;
let widgetWindowPreviewArrangeToggleAt = 0;
let nativeOnlyFDown = false;
let nativeWidgetFocus = null;
function stopNativeArrangeFocus(reason) {
  nativeWidgetFocus?.stop(reason);
}
const standaloneNativeWidgets = ${JSON.stringify(standaloneWidgets)};
function nativeOnlyWidgetMode() {
  return process.platform === "linux" && process.env.SC_TRACKER_WIDGET_WINDOWS === "native-only";
}
function stopNativeOnlyPointer() {
  nativeOnlyFDown = false;
  stopNativeArrangeFocus("F released or input reset");
  releaseNativeWidgetInput();
}
function releaseNativeWidgetInput() {
  stopWidgetWindowPreviewPointerOperation();
  const dragId = widgetWindowPreview?.drag?.id;
  const resizeId = widgetWindowPreview?.resize?.id;
  if (widgetWindowPreview?.endDrag()) saveResourceOcrOutline(dragId);
  if (widgetWindowPreview?.endResize()) saveResourceOcrOutline(resizeId);
  widgetWindowPreview?.setNativeInputHeld(false);
}
function syncStandaloneNativeWidget(id, on) {
  if (!nativeOnlyWidgetMode()) return false;
  if (!widgetWindowPreview?.enabled()) return true;
  if (!overlayEnabled || !on) {
    widgetWindowPreview.hide(id);
    return true;
  }
  const definition = standaloneNativeWidgets[id];
  if (!widgetWindowPreview.get(id)) {
    const zone = centeredDefaultZone();
    const offset = Object.keys(standaloneNativeWidgets).indexOf(id) * 28;
    widgetWindowPreview.create({
      id, title: definition.title, page: "widget-window-standalone.html",
      bounds: { x: zone.x + 36 + offset, y: zone.y + 48 + offset, width: definition.width, height: definition.height },
    });
  }
  widgetWindowPreview.show(id);
  return true;
}
const resourceOcrOutlineId = "resourceOcrOutline";
let resourceOutlineCapture = null;

function toggleResourceOcrOutline() {
  if (widgetWindowPreview.state(resourceOcrOutlineId)?.requestedVisible) {
    widgetWindowPreview.hide(resourceOcrOutlineId);
    resourceOutlineCapture = null;
    return { message: "OCR outline hidden." };
  }
  const info = getOcrCaptureInfo?.();
  if (!info || ![info.x, info.y, info.width, info.height].every(Number.isFinite)
      || info.width <= 0 || info.height <= 0) {
    return { message: "Enable OCR and return to the game until a captured frame is available." };
  }
  let cfg;
  try { cfg = JSON.parse(fs.readFileSync(path.join(CONFIG_DIR, "config.json"), "utf8")); }
  catch { return { message: "Could not read the saved OCR area." }; }
  const area = cfg.linuxOcrRegions?.resourceSignature || cfg.scanRegion || { x: 0.33, y: 0.26, w: 0.34, h: 0.225 };
  const bounds = {
    x: Math.round(info.x + area.x * info.width), y: Math.round(info.y + area.y * info.height),
    width: Math.round(area.w * info.width), height: Math.round(area.h * info.height),
  };
  resourceOutlineCapture = { x: info.x, y: info.y, width: info.width, height: info.height };
  if (!widgetWindowPreview.get(resourceOcrOutlineId)) {
    widgetWindowPreview.create({ id: resourceOcrOutlineId, page: "widget-window-standalone.html", title: "Resource OCR area", bounds });
  }
  widgetWindowPreview.show(resourceOcrOutlineId);
  widgetWindowPreview.setBounds(resourceOcrOutlineId, bounds);
  return { message: "Outline shown. Press Shift+F6 and hold F to move or resize it." };
}
async function saveResourceOcrOutline(id) {
  if (id !== resourceOcrOutlineId || !resourceOutlineCapture) return { message: "Show the OCR outline first." };
  const bounds = widgetWindowPreview.bounds(id);
  if (!bounds) return { message: "OCR outline is unavailable." };
  const frame = resourceOutlineCapture;
  const current = getOcrCaptureInfo?.();
  if (!current || ["x", "y", "width", "height"].some((key) => current[key] !== frame[key])) {
    console.warn("[widget-window] Resource OCR area not saved: capture display changed; reopen the outline");
    widgetWindowPreview.hide(id);
    resourceOutlineCapture = null;
    return { message: "Capture display changed. Reopen the outline on the game display." };
  }
  const width = Math.min(bounds.width, frame.width);
  const height = Math.min(bounds.height, frame.height);
  const left = Math.max(0, Math.min(frame.width - width, bounds.x - frame.x));
  const top = Math.max(0, Math.min(frame.height - height, bounds.y - frame.y));
  const region = { x: left / frame.width, y: top / frame.height, w: width / frame.width, h: height / frame.height };
  widgetWindowPreview.setBounds(id, { x: frame.x + left, y: frame.y + top, width, height });
  try {
    const response = await fetch("http://127.0.0.1:" + PORT + "/api/config", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scanRegion: region, linuxOcrRegions: { resourceSignature: region } }),
    });
    if (!response.ok) throw new Error("HTTP " + response.status);
    console.log("[widget-window] Resource OCR area saved " + JSON.stringify(region));
    return { message: "Saved OCR crop from the visible outline." };
  } catch (error) {
    console.warn("[widget-window] Resource OCR area save failed: " + String(error));
    return { message: "Could not save the OCR crop." };
  }
}
function refreshNativeOnlyVisibility() {
  syncStandaloneNativeWidget("blueprint", true);
  const states = widgetStatesSnapshot();
  for (const id of Object.keys(standaloneNativeWidgets)) {
    if (id !== "blueprint") syncStandaloneNativeWidget(id, states[id] === true);
  }
  syncNativeLogWindow(logViewVisible);
  syncNativeBindingChartWindow(bindingChartVisible);
  syncNativeScFeedWindow(scFeedVisible);
}
const nativePreviewWidgetIds = ["logView", "bindingChart", "scFeed"];

function nativePreviewOwnsWidget(id) {
  if (!widgetWindowPreview?.enabled()) return false;
  if (nativeOnlyWidgetMode()) return true;
  const groups = readWidgets()?.__groups?.list;
  // Existing tab groups continue to share their Canvas frame during the migration.
  return !Array.isArray(groups) || !groups.some((group) =>
    Array.isArray(group?.members) && group.members.includes(id) &&
    group.members.some((member) => typeof member === "string" && member !== id));
}
function canvasWidgetStatesSnapshot() {
  const state = widgetStatesSnapshot();
  for (const id of nativePreviewWidgetIds) {
    if (nativePreviewOwnsWidget(id)) state[id] = false;
  }
  return state;
}
function nativeWidgetArrangeActive() {
  return widgetWindowPreview?.arrangeMode === true;
}
function stopWidgetWindowPreviewPointerOperation() {
  if (widgetWindowPreviewPointerTimer) clearInterval(widgetWindowPreviewPointerTimer);
  widgetWindowPreviewPointerTimer = null;
}
function startWidgetWindowPreviewDrag(id, point) {
  if (nativeOnlyWidgetMode()) {
    if (!widgetWindowPreview.get(id)?.isFocused()) return;
    try { point = screen.getCursorScreenPoint(); } catch { return; }
  }
  if (!widgetWindowPreview.beginDrag(id, point)) return;
  stopWidgetWindowPreviewPointerOperation();
  widgetWindowPreviewPointerTimer = setInterval(() => {
    try {
      if (nativeOnlyWidgetMode() && !widgetWindowPreview.get(id)?.isFocused()) return;
      const cursor = screen.getCursorScreenPoint();
      if (cursor && Number.isFinite(cursor.x) && Number.isFinite(cursor.y)) {
        widgetWindowPreview.dragTo(id, cursor);
      }
    } catch {}
  }, 16);
  widgetWindowPreviewPointerTimer.unref?.();
}
function endWidgetWindowPreviewDrag(id) {
  stopWidgetWindowPreviewPointerOperation();
  if (nativeOnlyWidgetMode() && widgetWindowPreview.drag?.id === id && widgetWindowPreview.get(id)?.isFocused()) {
    try { widgetWindowPreview.dragTo(id, screen.getCursorScreenPoint()); } catch {}
  }
  if (widgetWindowPreview.endDrag(id)) saveResourceOcrOutline(id);
}
function startWidgetWindowPreviewResize(id, point) {
  if (nativeOnlyWidgetMode()) {
    if (!widgetWindowPreview.get(id)?.isFocused()) return;
    try { point = screen.getCursorScreenPoint(); } catch { return; }
  }
  if (!widgetWindowPreview.beginResize(id, point)) return;
  stopWidgetWindowPreviewPointerOperation();
  widgetWindowPreviewPointerTimer = setInterval(() => {
    try {
      if (nativeOnlyWidgetMode() && !widgetWindowPreview.get(id)?.isFocused()) return;
      const cursor = screen.getCursorScreenPoint();
      if (cursor && Number.isFinite(cursor.x) && Number.isFinite(cursor.y)) {
        widgetWindowPreview.resizeTo(id, cursor);
      }
    } catch {}
  }, 16);
  widgetWindowPreviewPointerTimer.unref?.();
}
function endWidgetWindowPreviewResize(id) {
  stopWidgetWindowPreviewPointerOperation();
  if (nativeOnlyWidgetMode() && widgetWindowPreview.resize?.id === id && widgetWindowPreview.get(id)?.isFocused()) {
    try { widgetWindowPreview.resizeTo(id, screen.getCursorScreenPoint()); } catch {}
  }
  if (widgetWindowPreview.endResize(id)) saveResourceOcrOutline(id);
}
function nativeWidgetAppearanceState(id) {
  const saved = readWidgets()?.[id] || {};
  const clamp = (value, min, max, fallback) => value != null && Number.isFinite(Number(value))
    ? Math.max(min, Math.min(max, Number(value))) : fallback;
  const dim = clamp(saved.dim, 0.05, 1, 1);
  return {
    text: clamp(saved.text, 0.7, 2, 1),
    dim,
    dimText: clamp(saved.dimText, 0.2, 1, 1),
    hoverFull: saved.hoverFull !== false,
  };
}
function updateNativeWidgetAppearance(id, value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return nativeWidgetAppearanceState(id);
  const current = nativeWidgetAppearanceState(id);
  const patch = {};
  if (Object.hasOwn(value, "text") && Number.isFinite(Number(value.text))) {
    patch.text = Math.max(0.7, Math.min(2, Math.round(Number(value.text) * 100) / 100));
  }
  for (const key of ["dim", "dimText"]) {
    if (Object.hasOwn(value, key) && Number.isFinite(Number(value[key]))) {
      patch[key] = Math.max(key === "dim" ? 0.05 : 0.2, Math.min(1, Math.round(Number(value[key]) * 100) / 100));
    }
  }
  if (Object.hasOwn(value, "hoverFull")) patch.hoverFull = value.hoverFull === true;
  if (Object.keys(patch).length) saveWidget(id, patch);
  const next = { ...current, ...patch };
  widgetWindowPreview?.get(id)?.webContents?.send?.("widget-window:menu-state", next);
  return next;
}
function resetNativeWidgetAppearance(id) {
  saveWidget(id, { text: null, dim: null, dimText: null, hoverFull: null });
  widgetWindowPreview?.resetBounds(id);
  const next = { text: 1, dim: 1, dimText: 1, hoverFull: true };
  widgetWindowPreview?.get(id)?.webContents?.send?.("widget-window:menu-state", next);
  return next;
}
function registerWidgetWindowPreviewIpc() {
  if (widgetWindowPreviewIpcReady) return;
  widgetWindowPreviewIpcReady = true;
  const nativeWidgetIdForSender = (event) => {
    for (const id of [...nativePreviewWidgetIds, ...Object.keys(standaloneNativeWidgets), resourceOcrOutlineId]) {
      if (event?.sender === widgetWindowPreview?.get(id)?.webContents) return id;
    }
    return null;
  };
  const ownsSender = (event, id) => nativeWidgetIdForSender(event) === id;
  ipcMain.on("widget-window:fit-card", (event, height) => {
    const id = nativeWidgetIdForSender(event);
    if (!nativeOnlyWidgetMode() || (id !== "blueprint" && id !== "mining") || !Number.isFinite(height)) return;
    const bounds = widgetWindowPreview.bounds(id);
    if (!bounds || widgetWindowPreview.resize?.id === id || widgetWindowPreview.drag?.id === id) return;
    const nextHeight = Math.max(160, Math.min(900, Math.round(height)));
    if (bounds.height !== nextHeight) widgetWindowPreview.setBounds(id, { ...bounds, height: nextHeight });
  });
  ipcMain.on("widget-window:ready", (event) => {
    const id = nativeWidgetIdForSender(event);
    if (id) widgetWindowPreview.sendState(id);
  });
  ipcMain.on("widget-window:typing-requested", (event) => {
    if (ownsSender(event, "logView")) {
      console.log("[widget-window] Log filter typing deferred; focusless native Log remains read-only");
    }
  });
  ipcMain.on("widget-window:typing-ended", (event) => {
    if (ownsSender(event, "logView")) widgetWindowPreview.sendState("logView");
  });
  ipcMain.on("widget-window:summon-cog", (event) => {
    if (!nativeWidgetIdForSender(event)) return;
    try { overlay?.webContents.send("overlay:summon-cog"); } catch {}
  });
  ipcMain.handle("widget-window:menu-state", (event) => {
    const id = nativeWidgetIdForSender(event);
    return id ? nativeWidgetAppearanceState(id) : null;
  });
  ipcMain.handle("widget-window:update-appearance", (event, value) => {
    const id = nativeWidgetIdForSender(event);
    return id ? updateNativeWidgetAppearance(id, value) : null;
  });
  ipcMain.handle("widget-window:menu-action", (event, action) => {
    const id = nativeWidgetIdForSender(event);
    if (!id) return null;
    if (action === "resource-ocr-outline" && nativeOnlyWidgetMode() && id === "mining") return toggleResourceOcrOutline();
    if (action === "save-resource-ocr-outline" && nativeOnlyWidgetMode() && id === "mining") {
      return saveResourceOcrOutline(resourceOcrOutlineId);
    }
    if (action === "hide" && id === "bindingChart") {
      setBindingChartVisible(false);
      return null;
    }
    if (action === "reset") return resetNativeWidgetAppearance(id);
    if (action === "arrange") { setMoveMode(true); return nativeWidgetAppearanceState(id); }
    if (action === "overlay-menu") {
      if (nativeOnlyWidgetMode()) { openSettingsSurface(); return nativeWidgetAppearanceState(id); }
      try { overlay?.webContents.send("overlay:summon-cog"); } catch {}
      return nativeWidgetAppearanceState(id);
    }
    if (action === "settings") { openSettingsSurface(); return nativeWidgetAppearanceState(id); }
    return nativeWidgetAppearanceState(id);
  });
  ipcMain.handle("widget-window:binding-pick-png", async (event) => {
    if (!ownsSender(event, "bindingChart")) return null;
    const result = await dialog.showOpenDialog(overlay ?? undefined, {
      title: "Choose a PNG to show in Infographic Viewer",
      filters: [{ name: "PNG image", extensions: ["png"] }],
      properties: ["openFile"],
    });
    if (result.canceled || !result.filePaths.length) return null;
    const selected = result.filePaths[0];
    await postConfig({ bindingPng: selected });
    return selected;
  });
  ipcMain.on("widget-window:active", (event, on) => {
    if (ownsSender(event, "scFeed")) widgetWindowPreview.setContentActive("scFeed", on === true);
  });
  ipcMain.on("widget-window:open-url", (event, url) => {
    if (ownsSender(event, "scFeed") && typeof url === "string" && /^https:\\/\\//i.test(url)) {
      shell.openExternal(url).catch(() => {});
    }
  });
  ipcMain.on("widget-window:drag", (event, value) => {
    const id = nativeWidgetIdForSender(event);
    if (!id || !value || typeof value !== "object") return;
    if (nativeOnlyWidgetMode() && value.phase !== "end" && !widgetWindowPreview.state(id)?.interactive) return;
    const point = { x: Number(value.x), y: Number(value.y) };
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return;
    if (value.phase === "start") startWidgetWindowPreviewDrag(id, point);
    else if (value.phase === "move" && !nativeOnlyWidgetMode()) widgetWindowPreview.dragTo(id, point);
    else if (value.phase === "end") endWidgetWindowPreviewDrag(id);
  });
  ipcMain.on("widget-window:resize", (event, value) => {
    const id = nativeWidgetIdForSender(event);
    if (!id || !value || typeof value !== "object") return;
    if (nativeOnlyWidgetMode() && value.phase !== "end" && !widgetWindowPreview.state(id)?.interactive) return;
    const point = { x: Number(value.x), y: Number(value.y) };
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return;
    if (value.phase === "start") startWidgetWindowPreviewResize(id, point);
    else if (value.phase === "move" && !nativeOnlyWidgetMode()) widgetWindowPreview.resizeTo(id, point);
    else if (value.phase === "end") endWidgetWindowPreviewResize(id);
  });
}
function ensureNativeLogWindow() {
  if (!widgetWindowPreview?.enabled()) return null;
  const existing = widgetWindowPreview.get("logView");
  if (existing && !existing.isDestroyed?.()) return existing;
  const zone = centeredDefaultZone();
  const win = widgetWindowPreview.create({
    id: "logView", page: "logview.html", title: "Log",
    bounds: { x: zone.x + 40, y: zone.y + 60, width: 520, height: 420 },
  });
  win?.webContents?.once("did-finish-load", () => {
    if (logViewVisible && (!nativeOnlyWidgetMode() || overlayEnabled) && nativePreviewOwnsWidget("logView")) widgetWindowPreview.show("logView");
    widgetWindowPreview.sendState("logView");
    console.log("[widget-window] native Log loaded; Canvas copy disabled; native menus restored; filter typing remains deferred");
  });
  return win;
}
function syncNativeLogWindow(on) {
  if (!nativePreviewOwnsWidget("logView")) {
    widgetWindowPreview?.hide("logView");
    return false;
  }
  if (on && (!nativeOnlyWidgetMode() || overlayEnabled)) {
    ensureNativeLogWindow();
    widgetWindowPreview.show("logView");
  } else {
    widgetWindowPreview.hide("logView");
  }
  return true;
}
function ensureNativeBindingChartWindow() {
  if (!widgetWindowPreview?.enabled()) return null;
  const existing = widgetWindowPreview.get("bindingChart");
  if (existing && !existing.isDestroyed?.()) return existing;
  const zone = centeredDefaultZone();
  const win = widgetWindowPreview.create({
    id: "bindingChart", page: "bindingwidget.html", title: "Infographic Viewer",
    preloadPath: path.join(__dirname, "widget-window-bindingchart-preload.cjs"),
    bounds: { x: zone.x + 600, y: zone.y + 60, width: 620, height: 340 },
  });
  win?.webContents?.once("did-finish-load", () => {
    if (bindingChartVisible && (!nativeOnlyWidgetMode() || overlayEnabled) && nativePreviewOwnsWidget("bindingChart")) widgetWindowPreview.show("bindingChart");
    widgetWindowPreview.sendState("bindingChart");
    console.log("[widget-window] native Infographic Viewer loaded; Canvas copy disabled; reference controls and native menus active");
  });
  return win;
}
function syncNativeBindingChartWindow(on) {
  if (!nativePreviewOwnsWidget("bindingChart")) {
    widgetWindowPreview?.hide("bindingChart");
    return false;
  }
  if (on && (!nativeOnlyWidgetMode() || overlayEnabled)) {
    const win = ensureNativeBindingChartWindow();
    widgetWindowPreview.show("bindingChart");
    try { win?.webContents?.send?.("widget-window:binding-reload"); } catch {}
  } else {
    widgetWindowPreview.hide("bindingChart");
  }
  return true;
}
function syncNativeScFeedWindow(on) {
  if (!nativePreviewOwnsWidget("scFeed")) {
    widgetWindowPreview?.hide("scFeed");
    return false;
  }
  if (!on || (nativeOnlyWidgetMode() && !overlayEnabled)) {
    widgetWindowPreview.hide("scFeed");
    return true;
  }
  let win = widgetWindowPreview.get("scFeed");
  if (!win || win.isDestroyed?.()) {
    const zone = centeredDefaultZone();
    win = widgetWindowPreview.create({
      id: "scFeed", page: "scfeed.html", title: "SC Feed", notifier: true,
      preloadPath: path.join(__dirname, "widget-window-scfeed-preload.cjs"),
      bounds: { x: zone.x + Math.max(24, zone.width - 420), y: zone.y + 80, width: 400, height: 210 },
    });
    win?.webContents?.once("did-finish-load", () => widgetWindowPreview.sendState("scFeed"));
  }
  widgetWindowPreview.show("scFeed");
  return true;
}
let nativeWidgetThemeTimer;
let nativeWidgetThemePending = false;
async function refreshNativeWidgetTheme() {
  if (nativeWidgetThemePending || ![...widgetWindowPreview.windows.values()].some(({ window }) => window.isVisible())) return;
  nativeWidgetThemePending = true;
  try {
    const response = await fetch("http://127.0.0.1:" + PORT + "/api/missions", { signal: AbortSignal.timeout(1500) });
    if (response.ok) widgetWindowPreview.setTheme((await response.json()).prefs?.theme);
  } catch { /* The sidecar can start or restart after the widget windows. */ }
  finally { nativeWidgetThemePending = false; }
}
function createWidgetWindowPreview() {
  if (widgetWindowPreview) return widgetWindowPreview.enabled();
  widgetWindowPreview = new WidgetWindowManager({
    BrowserWindow,
    preloadPath: path.join(__dirname, "widget-window-log-preload.cjs"),
    baseUrl: HUD_URL,
    platform: process.platform,
    env: process.env,
    logger: console,
    layoutPath: path.join(CONFIG_DIR, nativeOnlyWidgetMode() ? "widget-window-native-only.json" : "widget-window-preview.json"),
  });
  if (!widgetWindowPreview.enabled()) return false;
  registerWidgetWindowPreviewIpc();
  nativeWidgetThemeTimer = setInterval(refreshNativeWidgetTheme, 1500);
  nativeWidgetThemeTimer.unref?.();
  if (nativeOnlyWidgetMode()) {
    widgetWindowPreview.onArrangeEscape = stopNativeOnlyPointer;
    const { createNativeWidgetFocus } = require("./native-widget-focus.cjs");
    nativeWidgetFocus = createNativeWidgetFocus({
      manager: widgetWindowPreview,
      pointer: () => {
        try { return screen.getCursorScreenPoint(); } catch { return null; }
      },
      capturePrevious: () => {
        const active = overlayWindows.activeWindowDetails();
        if (!active?.id || overlayWindows.isOwnOverlayWindow(active)) return false;
        overlayWindows.captureActiveWindow();
        return true;
      },
      ownsFocus: (win) => {
        const id = String(win.getMediaSourceId()).match(/^window:(\\d+):/)?.[1];
        return !!id && overlayWindows.activeWindowDetails()?.id === id;
      },
      restorePrevious: () => overlayWindows.restorePreviousWindow(),
      onLost: releaseNativeWidgetInput,
    });
  }
  console.log(nativeOnlyWidgetMode()
    ? "[widget-window] native-only test mode enabled; desktop Canvas disabled"
    : "[widget-window] native-window Preview 10 enabled; Log, Infographic Viewer, and SC Feed migrated; all other widgets remain on the Canvas");
  return true;
}

// What the shell believes about the displays and where it actually put the window. Posted to the`;

const previewHeldF = `  let nativePreviewPoint = null;
  try {
    const p = screen.getCursorScreenPoint();
    if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) nativePreviewPoint = { x: p.x, y: p.y };
  } catch {}
  const previewHit = widgetWindowPreview?.updateHeldPointer(nativePreviewPoint, true);
  if (previewHit) {
    if (fHoverPointerPhase !== "host") {
      overlayWindows.moveHostPointer?.(nativePreviewPoint);
      fHoverPointerPhase = "host";
      fHoverHostHookAuthoritative = false;
      resetFHoverHostHandoff();
      console.log(\`[widget-window] held-F native widget hit id=\${previewHit} at \${nativePreviewPoint.x},\${nativePreviewPoint.y}; focus remains with Star Citizen\`);
    }
    applyFHoverClassification(false, null, "native-widget-preview");
    return;
  }
  if (lastGlobalPointer) {
    const canvas = fullDisplayBounds();`;

export function portWidgetWindowPreviewMain(input) {
  let main = input;
  main = mustReplace(
    main,
    'const { OverlayWindowManager } = require("./window-manager.cjs");',
    'const { OverlayWindowManager } = require("./window-manager.cjs");\nconst { WidgetWindowManager } = require("./widget-window-manager.cjs"); // ARCHVERSE_WIDGET_WINDOW_PREVIEW',
    "widget window manager import",
  );
  main = mustReplace(
    main,
    "let relockTimer = null; // Linux safety: automatically restore click-through after temporary interaction",
    "let relockTimer = null; // Linux safety: automatically restore click-through after temporary interaction\nlet widgetWindowPreview = null; // ARCHVERSE_WIDGET_WINDOW_PREVIEW: opt-in native widget migration",
    "widget preview state",
  );
  main = mustReplace(main, "// What the shell believes about the displays and where it actually put the window. Posted to the", previewRuntime, "widget preview runtime");
  main = mustReplace(
    main,
    "  reportGeometry();\n}\n// ARCHVERSE_WIDGET_WINDOW_PREVIEW_RUNTIME",
    "  reportGeometry();\n  widgetWindowPreview?.sendState(\"logView\");\n  widgetWindowPreview?.sendState(\"bindingChart\");\n}\n// ARCHVERSE_WIDGET_WINDOW_PREVIEW_RUNTIME",
    "display refit preview update",
  );
  main = mustReplace(main, "  if (lastGlobalPointer) {\n    const canvas = fullDisplayBounds();", previewHeldF, "held-F preview classification");
  main = mustReplace(
    main,
    'function applyFHoverClassification(next, target = null, source = "regions") {\n  next = !!(fHoverHeld && !fHoverSuppressedUntilRelease && next);',
    'function applyFHoverClassification(next, target = null, source = "regions") {\n  if (widgetWindowPreview?.heldInteractionId()) { next = false; target = null; }\n  next = !!(fHoverHeld && !fHoverSuppressedUntilRelease && next);',
    "native latch excludes canvas classification",
  );
  main = mustReplace(
    main,
    "    fHoverHeld = false;\n    browserController?.setInteractionKeyHeld(false);",
    "    fHoverHeld = false;\n    widgetWindowPreview?.updateHeldPointer(null, false);\n    browserController?.setInteractionKeyHeld(false);",
    "held-F preview release",
  );
  main = mustReplace(
    main,
    'function sendLogViewVisible(state) { try { overlay?.webContents.send("overlay:logView-visible", state); } catch {} }',
    'function sendLogViewVisible(state) {\n  const on = state?.on === true;\n  if (syncNativeLogWindow(on)) {\n    try { overlay?.webContents.send("overlay:logView-visible", { on: false, nativeWindow: true }); } catch {}\n    return;\n  }\n  try { overlay?.webContents.send("overlay:logView-visible", state); } catch {}\n}',
    "native Log visibility routing",
  );
  main = mustReplace(
    main,
    'function sendBindingChartVisible(state){ try { overlay?.webContents.send("overlay:bindingchart-visible", state); } catch {} }',
    'function sendBindingChartVisible(state){\n  const on = state?.on === true;\n  if (syncNativeBindingChartWindow(on)) {\n    try { overlay?.webContents.send("overlay:bindingchart-visible", { on: false, nativeWindow: true }); } catch {}\n    return;\n  }\n  try { overlay?.webContents.send("overlay:bindingchart-visible", state); } catch {}\n}',
    "native Infographic Viewer visibility routing",
  );
  main = mustReplace(
    main,
    'function sendScFeedVisible(state) { try { overlay?.webContents.send("overlay:scfeed-visible", state); } catch {} }',
    `function sendScFeedVisible(state) {
  if (syncNativeScFeedWindow(state?.on === true)) {
    try { overlay?.webContents.send("overlay:scfeed-visible", { on: false, nativeWindow: true }); } catch {}
    return;
  }
  try { overlay?.webContents.send("overlay:scfeed-visible", state); } catch {}
}`,
    "native SC Feed visibility routing",
  );
  main = mustReplace(
    main,
    'ipcMain.handle("app:widget-states", () => widgetStatesSnapshot());',
    'ipcMain.handle("app:widget-states", () => canvasWidgetStatesSnapshot());',
    "Canvas startup excludes independent native widgets",
  );
  main = mustReplace(
    main,
    'ipcMain.on("overlay:save-widget", (_e, id, layout) => saveWidget(id, layout));',
    `ipcMain.on("overlay:save-widget", (event, id, layout) => {
    saveWidget(id, layout);
    if (id !== "__groups" || event.sender !== overlay?.webContents || !widgetWindowPreview?.enabled()) return;
    sendLogViewVisible({ on: logViewVisible, initial: true });
    sendBindingChartVisible({ on: bindingChartVisible, initial: true });
    sendScFeedVisible({ on: scFeedVisible, initial: true });
  });`,
    "refresh widget ownership after Canvas tab groups change",
  );
  main = mustReplace(
    main,
    'const hudUrl = `${HUD_URL}?v=${Date.now()}${AMD_COMPAT ? "&lite=1" : ""}`;',
    'const hudUrl = `${HUD_URL}?v=${Date.now()}${AMD_COMPAT ? "&lite=1" : ""}${widgetWindowPreview?.enabled() ? "#nativeWidgetPreview=1" : ""}`;',
    "mark Preview Canvas launches, including lazy startup on F",
  );
  main = mustReplace(
    main,
    'function focusLinuxInteractiveWindow(_targetKind) {\n  if (process.platform !== "linux") return;',
    'function focusLinuxInteractiveWindow(_targetKind) {\n  if (process.platform !== "linux" || nativeWidgetArrangeActive()) return;',
    "deferred modal focus cannot interrupt native arrange",
  );
  main = mustReplace(
    main,
    '  const onDown = (source = "uiohook") => {',
    `  const onDown = (source = "uiohook") => {
    if (nativeOnlyWidgetMode()) {
      if (!overlayEnabled || nativeOnlyFDown || (source === "uiohook" && evdevInteractController?.authoritative)) return;
      nativeOnlyFDown = true;
      widgetWindowPreview?.setNativeInputHeld(true);
      if (nativeWidgetArrangeActive()) nativeWidgetFocus?.start();
      console.log("[widget-window] F down; native widget rectangles accept input");
      return;
    }
    if (nativeWidgetArrangeActive()) return;`,
    "F does not arm or recreate the Canvas during native arrange",
  );
  main = mustReplace(
    main,
    "function updateFHoverHit() {",
    "function updateFHoverHit() {\n  if (nativeWidgetArrangeActive()) return;",
    "an existing held F cannot warp or hand off the pointer during arrange",
  );
  main = mustReplace(
    main,
    '      overlay.show();\n      refreshTray();',
    '      if (widgetWindowPreview?.enabled()) overlay.showInactive();\n      else overlay.show();\n      refreshTray();',
    "launching a second preview instance does not focus its Canvas",
  );
  main = mustReplace(
    main,
    "function createOverlay() {",
    "function createOverlay() {\n  if (nativeOnlyWidgetMode()) {\n    refreshNativeOnlyVisibility();\n    return;\n  }",
    "native-only mode never instantiates the Canvas",
  );
  main = mustReplace(
    main,
    "  writeOverlayEnabled(on);",
    "  writeOverlayEnabled(on);\n  if (nativeOnlyWidgetMode()) {\n    if (!on) { stopNativeOnlyPointer(); setMoveMode(false); widgetWindowPreview?.hide(resourceOcrOutlineId); resourceOutlineCapture = null; }\n    refreshNativeOnlyVisibility();\n    configWin?.webContents.send(\"overlay:enabled-changed\", on);\n    refreshTray();\n    return;\n  }",
    "native-only master visibility",
  );
  main = mustReplace(
    main,
    "      fHoverHookPointerSampleAt = Date.now();\n      if (fHoverPointerPhase",
    `      fHoverHookPointerSampleAt = Date.now();
      if (nativeOnlyWidgetMode()) return;
      if (fHoverPointerPhase`,
    "native-only hover uses live host mouse events",
  );
  main = mustReplace(
    main,
    '  const onUp = (source = "uiohook") => {',
    `  const onUp = (source = "uiohook") => {
    if (nativeOnlyWidgetMode()) {
      if (source !== "uiohook" || !evdevInteractController?.authoritative) {
        if (nativeOnlyFDown) console.log("[widget-window] F up; native widget rectangles pass input through");
        stopNativeOnlyPointer();
      }
      return;
    }`,
    "native-only F release revokes mouse input",
  );
  main = mustReplace(
    main,
    '      onStatus: ({ authoritative, displayPath }) => {',
    '      onStatus: ({ authoritative, displayPath }) => {\n        if (nativeOnlyWidgetMode()) stopNativeOnlyPointer();',
    "changing keyboard sources revokes held input",
  );
  for (const [handler, id] of [
    ["sendMiningVisible", "mining"], ["sendEmbeddedMiningVisible", "mining"], ["sendNotepadVisible", "notepad"],
    ["sendTwitchChatVisible", "twitchChat"], ["sendPartyVisible", "party"], ["sendBattagliaVisible", "battaglia"],
    ["sendHaulingVisible", "hauling"], ["sendVerseFinderVisible", "verseFinder"], ["sendChatVisible", "chat"],
    ["sendWebViewVisible", "webView"],
  ]) {
    main = mustReplace(
      main,
      new RegExp("function " + handler + "\\(state\\) ?\\{").exec(main)?.[0] || `missing ${handler} visibility handler`,
      `function ${handler}(state) {\n  if (syncStandaloneNativeWidget("${id}", state?.on === true)) return;\n`,
      `route ${id} to its native-only window`,
    );
  }
  const trayViewer = '      { label: "Infographic Viewer", type: "checkbox", checked: bindingChartVisible, click: toggleBindingChart },';
  const traySettings = '      { label: "Settings…", click: openSettingsSurface },';
  const traySetup = '      { label: "Run setup again…", click: openSetup },';
  const trayQuit = '      { label: "Quit", click: () => {\n          app.isQuitting = true;\n          app.quit();\n        } },';
  main = mustReplace(main, trayQuit + "\n", "", "move Quit to the top of the tray");
  main = mustReplace(main, trayViewer + "\n", "", "move Infographic Viewer out of the long widget list");
  main = mustReplace(main, traySettings + "\n" + traySetup + "\n", "", "move configuration and setup to the top of the tray menu");
  main = mustReplace(
    main,
    "    Menu.buildFromTemplate([\n      {\n        label: \"Show in-game overlay\"",
    `    Menu.buildFromTemplate([
      { label: "Quit ArchVerse", click: () => {
          if (app.isQuitting) return;
          app.isQuitting = true;
          const marker = process.env.SC_TRACKER_QUIT_MARKER;
          if (marker) {
            // Electron can hang after emitting quit, when its JS timers no longer run.
            const watchdog = spawn(process.execPath, ["-e", [
              'const [parent, marker] = process.argv.slice(1);',
              'const { writeFileSync } = require("node:fs");',
              'setTimeout(() => {',
              '  if (process.ppid !== Number(parent)) return;',
              '  writeFileSync(marker, "quit");',
              '  if (process.ppid === Number(parent)) process.kill(Number(parent), "SIGKILL");',
              '}, 2500);',
            ].join("\\n"), String(process.pid), marker], {
              env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
              stdio: "ignore",
            });
            watchdog.on("error", error => console.error("[quit] watchdog failed:", error));
            watchdog.unref();
          }
          app.quit();
        } },
` + trayViewer + '\n      { label: "Configuration…", click: openSettingsSurface },\n      { label: "First-time setup…", click: openSetup },\n      { type: "separator" },\n      {\n        label: "Show in-game overlay"',
    "place frequently used controls first in the tray",
  );
  main = mustReplace(
    main,
    "function applyMouse() {\n  if (!overlay) return;",
    `function applyMouse() {
  if (!overlay) return;
  if (nativeWidgetArrangeActive()) {
    setWindowPassthrough(overlay, true);
    return;
  }`,
    "native arrange keeps the Canvas click-through",
  );
  main = mustReplace(
    main,
    "    focusable: true,\n    // autoplayPolicy:",
    "    focusable: !nativeWidgetArrangeActive(),\n    // autoplayPolicy:",
    "Canvas created during native arrange is focusless",
  );
  main = mustReplace(
    main,
    '  ipcMain.on("overlay:drag-lock", (_e, on) => {',
    '  ipcMain.on("overlay:drag-lock", (_e, on) => {\n    if (nativeWidgetArrangeActive()) return;',
    "native arrange ignores Canvas drag claims",
  );
  main = mustReplace(
    main,
    "  moveMode = on;\n  if (LINUX_HARD_CLICK_THROUGH) {",
    `  moveMode = on;
  if (!moveMode) {
    stopNativeArrangeFocus("arrange ended");
    stopWidgetWindowPreviewPointerOperation();
  }
  widgetWindowPreview?.setArrangeMode(moveMode);
  if (widgetWindowPreview?.enabled()) {
    if (moveMode) setLinuxDragLock(false, "native-arrange");
    if (overlay && !overlay.isDestroyed()) overlay.setFocusable(!moveMode);
    locked = true;
    applyMouse();
    reapplyOverlayInputShape();
    try { overlay?.webContents.send("overlay:move-mode", false); } catch {}
    applyOverlayOpacity();
    refreshTray();
    console.log(\`[widget-window] preview-only arrange mode \${moveMode ? "enabled" : "disabled"}; canvas focus unchanged\`);
    return;
  }
  if (LINUX_HARD_CLICK_THROUGH) {`,
    "arrange preview integration",
  );
  main = mustReplace(
    main,
    "function toggleMove() { setMoveMode(!moveMode); }",
    `function toggleMove() {
  if (widgetWindowPreview?.enabled()) {
    const now = Date.now();
    if (now - widgetWindowPreviewArrangeToggleAt < 250) {
      console.log("[widget-window] ignored duplicate Shift+F6 arrange transition");
      return;
    }
    widgetWindowPreviewArrangeToggleAt = now;
    setMoveMode(!nativeWidgetArrangeActive());
    return;
  }
  setMoveMode(!moveMode);
}`,
    "preview arrange debounce",
  );
  main = mustReplace(main, "    overlayEnabled = readOverlayEnabled();", "    createWidgetWindowPreview();\n    overlayEnabled = readOverlayEnabled();", "preview startup");
  main = mustReplace(
    main,
    "    hotkeys.unregisterAll();\n    if (process.platform === \"win32\") foreground.stop();",
    "    hotkeys.unregisterAll();\n    if (nativeOnlyWidgetMode()) stopNativeOnlyPointer();\n    stopWidgetWindowPreviewPointerOperation();\n    clearInterval(nativeWidgetThemeTimer);\n    widgetWindowPreview?.closeAll();\n    if (process.platform === \"win32\") foreground.stop();",
    "preview shutdown",
  );
  return portWidgetWindowRelease28(portWidgetWindowRelease19(main));
}

// Also used to stage the follow-up from a verified Release 18 portable payload.
export function portWidgetWindowRelease19(main) {
  main = mustReplace(main,
    "  if (!on || (nativeOnlyWidgetMode() && !overlayEnabled)) {",
    "  if ((!on && !(nativeOnlyWidgetMode() && nativeWidgetArrangeActive())) || (nativeOnlyWidgetMode() && !overlayEnabled)) {",
    "show the SC Feed sample in native arrange mode");
  main = mustReplace(main,
    "  widgetWindowPreview?.setArrangeMode(moveMode);",
    "  widgetWindowPreview?.setArrangeMode(moveMode);\n  if (nativeOnlyWidgetMode() && widgetWindowPreview?.enabled()) syncNativeScFeedWindow(scFeedVisible);",
    "refresh SC Feed visibility when arrange changes");
  main = mustReplace(main,
    '      pointer: () => {\n        try { return screen.getCursorScreenPoint(); } catch { return null; }\n      },',
    `      pointer: () => {
        try { return screen.getCursorScreenPoint(); } catch { return null; }
      },
      gamePointer: () => {
        if (!overlayWindows.isStarCitizenDirectlyActive()) return null;
        const point = overlayWindows.gamescopePointerLocation();
        if (!point) return null;
        return { physical: point, dip: screen.screenToDipPoint({ x: point.x, y: point.y }) };
      },
      restorePointer: ({ physical }) => overlayWindows.moveHostPointer(physical),
      gameHasFocus: () => overlayWindows.isStarCitizenDirectlyActive(),
      focusFromGame: (win) => {
        if (!overlayWindows.isStarCitizenDirectlyActive()) return;
        const id = String(win.getMediaSourceId()).match(/^window:(\\d+):/)?.[1];
        if (id) require("node:child_process").execFile("xdotool", ["windowactivate", id], { timeout: 250 }, () => {});
      },`,
    "reuse verified Gamescope coordinates for the native focus handoff");
  return portWidgetWindowRelease21(main);
}

export function portWidgetWindowRelease21(main) {
  return portWidgetWindowRelease22(mustReplace(main,
    "      gamePointer: () => {",
    `      hostPointer: () => {
        const point = overlayWindows.pointerLocation();
        return point && screen.screenToDipPoint(point);
      },
      gamePointer: () => {`,
    "check the X11 root pointer when Electron does not hit an arrange card"));
}


export function portWidgetWindowRelease22(main) {
  return portWidgetWindowRelease23(mustReplace(main,
    "  widgetWindowPreview = new WidgetWindowManager({\n    BrowserWindow,",
    "  widgetWindowPreview = new WidgetWindowManager({\n    BrowserWindow,\n    screen,",
    "restore native widgets relative to their saved display"));
}

export function portWidgetWindowRelease23(main) {
  const replace = (before, after) => { main = mustReplace(main, before, after, "Release 23 widget controls"); };
  replace('function toggleResourceOcrOutline() {', 'function toggleResourceOcrOutline(kind = "resourceSignature") {');
  replace('if (widgetWindowPreview.state(resourceOcrOutlineId)?.requestedVisible) {',
    'if (widgetWindowPreview.state(resourceOcrOutlineId)?.requestedVisible && resourceOutlineCapture?.kind === kind) {');
  replace('const area = cfg.linuxOcrRegions?.resourceSignature || cfg.scanRegion || { x: 0.33, y: 0.26, w: 0.34, h: 0.225 };',
    `const area = kind === "refinery"
    ? cfg.linuxOcrRegions?.refinery || { x: 0.08, y: 0.08, w: 0.84, h: 0.78 }
    : cfg.linuxOcrRegions?.resourceSignature || cfg.scanRegion || { x: 0.33, y: 0.26, w: 0.34, h: 0.225 };`);
  replace('resourceOutlineCapture = { x: info.x,', 'resourceOutlineCapture = { kind, x: info.x,');
  replace('async function saveResourceOcrOutline(id) {',
    'async function saveResourceOcrOutline(id, kind = "resourceSignature") {');
  replace('if (id !== resourceOcrOutlineId || !resourceOutlineCapture)',
    'if (id !== resourceOcrOutlineId || resourceOutlineCapture?.kind !== kind)');
  replace('body: JSON.stringify({ scanRegion: region, linuxOcrRegions: { resourceSignature: region } }),',
    `body: JSON.stringify(kind === "refinery"
        ? { linuxOcrRegions: { refinery: region } }
        : { scanRegion: region, linuxOcrRegions: { resourceSignature: region } }),`);
  replace('console.log("[widget-window] Resource OCR area saved " + JSON.stringify(region));',
    'console.log("[widget-window] " + kind + " OCR area saved " + JSON.stringify(region));');
  replace('    if (action === "hide" && id === "bindingChart") {', `    if (nativeOnlyWidgetMode() && id === "mining") {
      if (action === "refinery-ocr-outline") return toggleResourceOcrOutline("refinery");
      if (action === "save-refinery-ocr-outline") return saveResourceOcrOutline(resourceOcrOutlineId, "refinery");
    }
    if (action === "edit-journal" && nativeOnlyWidgetMode() && id === "notepad") {
      return beginNativeJournalEdit();
    }
    if (action === "hide" && id === "bindingChart") {`);
  replace('function registerWidgetWindowPreviewIpc() {', `function beginNativeJournalEdit() {
  const entry = widgetWindowPreview.windows.get("notepad");
  const win = entry?.window;
  if (!entry?.interactive || nativeWidgetArrangeActive() || !win || win.isDestroyed()) return false;
  if (entry.keyboardEditing) return true;
  const previous = overlayWindows.activeWindowDetails();
  const restore = previous?.id && !overlayWindows.isOwnOverlayWindow(previous);
  if (restore) overlayWindows.captureActiveWindow();
  const finish = (returnFocus = false) => {
    if (!entry.keyboardEditing) return;
    entry.keyboardEditing = false;
    win.removeListener("blur", blur);
    win.removeListener("hide", hide);
    win.webContents.removeListener("before-input-event", escape);
    if (!win.isDestroyed()) win.setFocusable(false);
    if (returnFocus && restore) overlayWindows.restorePreviousWindow();
  };
  const blur = () => finish();
  const hide = () => finish(win.isFocused());
  const escape = (event, input) => {
    if (input.type !== "keyDown" || input.key !== "Escape") return;
    event.preventDefault();
    finish(win.isFocused());
  };
  entry.keyboardEditing = true;
  win.once("blur", blur);
  win.once("hide", hide);
  win.webContents.on("before-input-event", escape);
  win.setFocusable(true);
  win.focus();
  win.webContents.focus();
  setTimeout(() => { if (!win.isDestroyed() && !win.isFocused()) finish(); }, 450).unref?.();
  return true;
}
function registerWidgetWindowPreviewIpc() {`);
  for (const [operation, method] of [["Drag", "drag"], ["Resize", "resize"]]) {
    replace(`function endWidgetWindowPreview${operation}(id) {
  stopWidgetWindowPreviewPointerOperation();
  if (nativeOnlyWidgetMode() && widgetWindowPreview.${method}?.id === id && widgetWindowPreview.get(id)?.isFocused()) {
    try { widgetWindowPreview.${method}To(id, screen.getCursorScreenPoint()); } catch {}
  }`, `function endWidgetWindowPreview${operation}(id) {
  if (widgetWindowPreview.${method}?.id !== id) return;
  stopWidgetWindowPreviewPointerOperation();`);
  }
  return portWidgetWindowRelease24(main);
}


export function portWidgetWindowRelease24(main) {
  const replace = (before, after) => { main = mustReplace(main, before, after, "Release 24 focus retention"); };
  replace('        if (nativeOnlyFDown) console.log("[widget-window] F up; native widget rectangles pass input through");\n        stopNativeOnlyPointer();',
    `        if (nativeOnlyFDown) console.log("[widget-window] F up; releasing unclaimed widget input");
        nativeOnlyFDown = false;
        nativeWidgetFocus?.releaseKey();
        releaseNativeWidgetInput();`);
  replace('    if (action === "edit-journal" && nativeOnlyWidgetMode() && id === "notepad") {',
    `    if (action === "end-journal-edit" && nativeOnlyWidgetMode() && id === "notepad") {
      widgetWindowPreview.windows.get(id)?.endKeyboardEdit?.();
      return null;
    }
    if (action === "edit-journal" && nativeOnlyWidgetMode() && id === "notepad") {`);
  replace('      if (!overlayEnabled || nativeOnlyFDown || (source === "uiohook" && evdevInteractController?.authoritative)) return;',
    `      if (!overlayEnabled || nativeOnlyFDown || widgetWindowPreview?.state("notepad")?.keyboardEditing
          || (source === "uiohook" && evdevInteractController?.authoritative)) return;`);
  replace('  const finish = (returnFocus = false) => {', `  let activationKeyHeld = nativeOnlyFDown;
  let boundaryTimer;
  let seenFocus = false;
  const finish = (returnFocus = false) => {`);
  replace('    entry.keyboardEditing = false;\n    win.removeListener("blur", blur);',
    '    entry.keyboardEditing = false;\n    entry.endKeyboardEdit = null;\n    clearInterval(boundaryTimer);\n    widgetWindowPreview.refreshNativeInput("notepad");\n    widgetWindowPreview.sendState("notepad");\n    win.removeListener("blur", blur);');
  replace('  const escape = (event, input) => {\n    if (input.type !== "keyDown" || input.key !== "Escape") return;',
    `  const escape = (event, input) => {
    if (input.code === "KeyF") {
      if (input.type === "keyUp") activationKeyHeld = false;
      if (input.type === "keyDown" && activationKeyHeld) {
        if (input.isAutoRepeat) { event.preventDefault(); return; }
        activationKeyHeld = false;
      }
    }
    if (input.type !== "keyDown" || input.key !== "Escape") return;`);
  replace('  entry.keyboardEditing = true;\n  win.once("blur", blur);',
    `  entry.keyboardEditing = true;
  entry.endKeyboardEdit = () => finish(win.isFocused());
  widgetWindowPreview.sendState("notepad");
  win.once("blur", blur);`);
  replace('  setTimeout(() => { if (!win.isDestroyed() && !win.isFocused()) finish(); }, 450).unref?.();',
    `  boundaryTimer = setInterval(() => {
    if (win.isDestroyed()) { clearInterval(boundaryTimer); return; }
    if (!win.isFocused()) return;
    seenFocus = true;
    if (nativeWidgetArrangeActive() || !widgetWindowPreview.containsPoint("notepad", screen.getCursorScreenPoint())) {
      finish(true);
    }
  }, 40);
  boundaryTimer.unref?.();
  setTimeout(() => { if (!seenFocus && !win.isDestroyed() && !win.isFocused()) finish(); }, 450).unref?.();`);
  return portWidgetWindowRelease25(main);
}

export function portWidgetWindowRelease25(main) {
  const replace = (before, after) => { main = mustReplace(main, before, after, "Release 25 explicit OCR calibration"); };
  replace(`  const dragId = widgetWindowPreview?.drag?.id;
  const resizeId = widgetWindowPreview?.resize?.id;
  if (widgetWindowPreview?.endDrag()) saveResourceOcrOutline(dragId);
  if (widgetWindowPreview?.endResize()) saveResourceOcrOutline(resizeId);`,
    `  widgetWindowPreview?.endDrag();
  widgetWindowPreview?.endResize();`);
  for (const method of ["Drag", "Resize"]) {
    replace(`  if (widgetWindowPreview.end${method}(id)) saveResourceOcrOutline(id);`,
      `  widgetWindowPreview.end${method}(id);`);
  }
  replace('Press Shift+F6 and hold F to move or resize it.',
    'Press Shift+F6 and hold F to adjust it, then use the matching save button in Mining Scanner.');
  replace(`  const width = Math.min(bounds.width, frame.width);
  const height = Math.min(bounds.height, frame.height);
  const left = Math.max(0, Math.min(frame.width - width, bounds.x - frame.x));
  const top = Math.max(0, Math.min(frame.height - height, bounds.y - frame.y));`,
    `  const { width, height } = bounds;
  const left = bounds.x - frame.x;
  const top = bounds.y - frame.y;
  if (left < 0 || top < 0 || left + width > frame.width || top + height > frame.height) {
    return { message: "Keep the entire outline inside the captured game display before saving." };
  }`);
  replace('  widgetWindowPreview.setBounds(id, { x: frame.x + left, y: frame.y + top, width, height });\n', '');
  return portWidgetWindowRelease26(main);
}

export function portWidgetWindowRelease26(main) {
  main = mustReplace(main,
    'function refreshTray() {',
    `function markNativeWidgetQuit() {
  const marker = process.env.SC_TRACKER_QUIT_MARKER;
  if (!marker) return;
  try { fs.writeFileSync(marker, "quit", { mode: 0o600 }); }
  catch (error) { console.warn("[quit] unable to mark intentional shutdown:", error); }
}

function refreshTray() {`,
    "record intentional quit for the launcher");
  main = mustReplace(main,
    '      { label: "Quit ArchVerse", click: () => {',
    '      { label: "Quit ArchVerse", click: () => {\n          markNativeWidgetQuit();',
    "record tray quit before Electron shutdown");
  return mustReplace(main,
    '  app.on("before-quit", () => {',
    '  app.on("before-quit", () => {\n    markNativeWidgetQuit();',
    "record ordinary quit before cleanup");
}

export function portWidgetWindowRelease28(main) {
  const setupLoad = '  setupWin.loadURL(`${SETUP_URL}?v=${Date.now()}`);';
  return mustReplace(main, setupLoad, `  const setupWindow = setupWin;
  setupWindow.webContents.once("did-finish-load", () => {
    const { offerHyprlandCardTitleBars } = require("./archverse-hyprland-setup.cjs");
    offerHyprlandCardTitleBars(setupWindow, dialog).catch((error) => {
      console.error("[setup] Hyprland title bar prompt failed:", error);
    });
  });
${setupLoad}`, "offer Hyprland card title bar setup");
}
