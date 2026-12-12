"use strict";

const path = require("node:path");
const fs = require("node:fs");

const PREVIEW_MODE = "preview";
const NATIVE_ONLY_MODE = "native-only";
const WINDOW_TITLE_PREFIX = "ArchVerse Widget";
const WINDOW_ID_PATTERN = /^[a-z][A-Za-z0-9]*$/;
const PAGE_PATTERN = /^[a-z0-9][a-z0-9-]*\.html$/;

function widgetWindowMode({ platform = process.platform, env = process.env } = {}) {
  if (platform !== "linux") return "canvas";
  const mode = env.SC_TRACKER_WIDGET_WINDOWS;
  return mode === PREVIEW_MODE || mode === NATIVE_ONLY_MODE ? mode : "canvas";
}

function nativeWaylandRequested(env = process.env) {
  return env.SC_TRACKER_NATIVE_WAYLAND === "1";
}

function normalizeBounds(bounds = {}) {
  const number = (value, fallback) => Number.isFinite(value) ? Math.round(value) : fallback;
  return {
    x: number(bounds.x, 0),
    y: number(bounds.y, 0),
    width: Math.max(1, number(bounds.width, 320)),
    height: Math.max(1, number(bounds.height, 240)),
  };
}

function normalizeDefinition(definition) {
  if (!definition || typeof definition !== "object") {
    throw new TypeError("widget window definition must be an object");
  }
  const id = String(definition.id || "");
  const page = String(definition.page || "");
  if (!WINDOW_ID_PATTERN.test(id)) throw new Error(`invalid widget window id: ${id || "(empty)"}`);
  if (!PAGE_PATTERN.test(page) || path.basename(page) !== page) {
    throw new Error(`invalid widget window page: ${page || "(empty)"}`);
  }
  const preloadPath = definition.preloadPath == null ? null : String(definition.preloadPath);
  if (preloadPath && !path.isAbsolute(preloadPath)) {
    throw new Error(`invalid widget window preload path: ${preloadPath}`);
  }
  return {
    id,
    page,
    title: String(definition.title || id),
    bounds: normalizeBounds(definition.bounds),
    notifier: definition.notifier === true,
    preloadPath,
  };
}

function pointInsideBounds(point, bounds) {
  if (!point || !bounds) return false;
  const x = Number(point.x);
  const y = Number(point.y);
  return Number.isFinite(x) && Number.isFinite(y)
    && x >= bounds.x && y >= bounds.y
    && x < bounds.x + bounds.width && y < bounds.y + bounds.height;
}

function windowTitle(id) {
  if (!WINDOW_ID_PATTERN.test(id)) throw new Error(`invalid widget window id: ${id || "(empty)"}`);
  return `${WINDOW_TITLE_PREFIX} [${id}]`;
}

function kwinRuleHints(id) {
  return {
    description: `ArchVerse widget: ${id}`,
    title: windowTitle(id),
    titleMatch: `^ArchVerse Widget \\[${id}\\]$`,
    keepAbove: true,
    skipTaskbar: true,
    skipPager: true,
    skipSwitcher: true,
  };
}

class WidgetWindowManager {
  constructor({
    BrowserWindow,
    preloadPath,
    baseUrl,
    platform = process.platform,
    env = process.env,
    logger = console,
    layoutPath = "",
    screen = null,
  } = {}) {
    if (typeof BrowserWindow !== "function") throw new TypeError("BrowserWindow constructor is required");
    if (!preloadPath) throw new TypeError("preloadPath is required");
    if (!baseUrl) throw new TypeError("baseUrl is required");
    this.BrowserWindow = BrowserWindow;
    this.preloadPath = preloadPath;
    this.baseUrl = baseUrl;
    this.platform = platform;
    this.env = env;
    this.logger = logger;
    this.layoutPath = layoutPath;
    this.screen = screen;
    this.mode = widgetWindowMode({ platform, env });
    this.windows = new Map();
    this.arrangeMode = false;
    this.theme = null;
    this.heldPointer = null;
    this.heldWindowId = null;
    this.drag = null;
    this.resize = null;
    this.saveTimer = null;
  }

  enabled() {
    return this.mode !== "canvas";
  }

  stackingOwner() {
    return nativeWaylandRequested(this.env) ? "kwin" : "electron-with-kwin-backstop";
  }

  create(definition) {
    if (!this.enabled()) return null;
    const widget = normalizeDefinition(definition);
    widget.defaultBounds = { ...widget.bounds };
    const saved = this.readLayout()[widget.id];
    if (saved) widget.bounds = widget.id === "resourceOcrOutline" ? normalizeBounds(saved) : this.restoreBounds(saved);
    if (this.windows.has(widget.id)) throw new Error(`widget window already exists: ${widget.id}`);

    const win = new this.BrowserWindow({
      ...widget.bounds,
      title: windowTitle(widget.id),
      frame: false,
      transparent: true,
      show: false,
      resizable: true,
      movable: true,
      // XWayland decides focus eligibility when this window first maps. Native-only
      // utility windows map inactive and click-through, but can later take arrange focus.
      focusable: this.mode === NATIVE_ONLY_MODE,
      skipTaskbar: true,
      alwaysOnTop: true,
      hasShadow: false,
      fullscreenable: false,
      type: this.platform === "linux" ? (this.mode === NATIVE_ONLY_MODE ? "utility" : "toolbar") : undefined,
      webPreferences: {
        preload: widget.preloadPath || this.preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        ...(this.mode === NATIVE_ONLY_MODE && widget.id === "mining"
          ? { autoplayPolicy: "no-user-gesture-required" } : {}),
      },
    });

    // A page can finish loading before the compositor first sees this window.
    // Keep the native identity stable for compositor rules and leave the page title intact.
    win.on("page-title-updated", (event) => event.preventDefault());
    win.setIgnoreMouseEvents(true, { forward: true });
    win.setMinimumSize?.(260, 160);
    win.webContents?.setWindowOpenHandler?.(() => ({ action: "deny" }));
    if (this.mode === NATIVE_ONLY_MODE) {
      win.webContents?.on?.("before-input-event", (event, input) => {
        if (this.arrangeMode && win.isFocused() && input.type === "keyDown" && input.key === "Escape") {
          event.preventDefault();
          this.onArrangeEscape?.();
        }
      });
    }
    const url = new URL(widget.page, this.baseUrl);
    // The packaged sidecar resolves req.url directly as a file path, including any query string.
    // Keep native-window metadata in the fragment so the request remains /scfeed.html.
    url.hash = new URLSearchParams({ widgetWindow: "1", widgetId: widget.id }).toString();
    win.loadURL(url.toString());
    const save = () => {
      if (win.isDestroyed?.() || this.windows.get(widget.id)?.pendingRestore) return;
      const bounds = win.getBounds?.();
      if (bounds) {
        widget.bounds = normalizeBounds(bounds);
        this.scheduleLayoutSave();
        this.sendState(widget.id);
      }
    };
    win.on?.("move", save);
    win.on?.("resize", save);
    win.once?.("closed", () => {
      clearTimeout(this.windows.get(widget.id)?.restoreTimer);
      this.windows.delete(widget.id);
    });
    this.windows.set(widget.id, {
      definition: widget,
      window: win,
      interactive: false,
      contentActive: !widget.notifier,
      requestedVisible: false,
      pendingRestore: this.mode === NATIVE_ONLY_MODE && this.screen && saved && widget.id !== "resourceOcrOutline"
        ? { ...widget.bounds } : null,
    });
    this.logger.log?.(
      `[widget-window] created ${widget.id}; mode=${this.mode} stacking=${this.stackingOwner()}`,
    );
    return win;
  }

  get(id) {
    return this.windows.get(id)?.window || null;
  }

  show(id) {
    const entry = this.windows.get(id);
    const win = entry?.window;
    if (!entry || !win || win.isDestroyed?.()) return false;
    entry.requestedVisible = true;
    this.refreshNativeInput(id);
    if (typeof win.showInactive === "function") win.showInactive();
    else win.show();
    if (entry.pendingRestore && !entry.restoreTimer) {
      // XWayland may place a newly mapped utility window on the active output.
      entry.restoreTimer = setTimeout(() => {
        entry.restoreTimer = null;
        if (win.isDestroyed?.() || !entry.requestedVisible) return;
        const { x, y } = entry.pendingRestore;
        const actual = win.getBounds();
        if (actual.x !== x || actual.y !== y) win.setBounds({ ...actual, x, y });
        entry.pendingRestore = null;
        this.sendState(id);
      }, 180);
      entry.restoreTimer.unref?.();
    }
    if (this.mode === NATIVE_ONLY_MODE) this.sendState(id);
    return true;
  }

  hide(id) {
    const entry = this.windows.get(id);
    const win = entry?.window;
    if (!entry || !win || win.isDestroyed?.()) return false;
    entry.requestedVisible = false;
    if (this.heldWindowId === id) this.heldWindowId = null;
    if (this.mode === NATIVE_ONLY_MODE) {
      this.endDrag(id);
      this.endResize(id);
    }
    if (!this.arrangeMode || this.mode === NATIVE_ONLY_MODE) {
      this.setInteractive(id, false);
      win.hide();
    }
    if (this.mode === NATIVE_ONLY_MODE) this.sendState(id);
    return true;
  }

  setInteractive(id, interactive) {
    const entry = this.windows.get(id);
    const win = entry?.window;
    if (!entry || !win || win.isDestroyed?.()) return false;
    const on = interactive === true;
    if (entry.interactive === on) return true;
    entry.interactive = on;
    // A held-F click must not activate the widget window. Star Citizen releases its confined
    // pointer when another X11 window takes focus, and programmatic focus restoration cannot
    // recreate that Wine/raw-input grab. The diagnostic window never owns focus, including while
    // arranging; explicit pointer IPC moves it without a window-manager focus transfer.
    if (!entry.keyboardEditing && this.retainedFocusId !== id) win.setFocusable?.(false);
    win.setIgnoreMouseEvents(!on, { forward: true });
    this.logger.log?.(`[widget-window] ${id} ${on ? "interactive" : "click-through"}; focus=unchanged`);
    this.sendState(id);
    return true;
  }

  setBounds(id, bounds) {
    const entry = this.windows.get(id);
    if (!entry || entry.window.isDestroyed?.()) return false;
    entry.definition.bounds = normalizeBounds(bounds);
    entry.window.setBounds(entry.definition.bounds);
    this.scheduleLayoutSave();
    this.sendState(id);
    return true;
  }

  bounds(id) {
    const entry = this.windows.get(id);
    if (!entry || entry.window.isDestroyed?.()) return null;
    return normalizeBounds(entry.window.getBounds?.() || entry.definition.bounds);
  }

  containsPoint(id, point) {
    const entry = this.windows.get(id);
    if (!entry || (this.mode === NATIVE_ONLY_MODE && entry.requestedVisible !== true)) return false;
    if (!this.arrangeMode && (entry.requestedVisible !== true || entry.contentActive !== true)) return false;
    return pointInsideBounds(point, this.bounds(id));
  }

  arrangeFocusTarget(point) {
    if (this.mode !== NATIVE_ONLY_MODE || !this.arrangeMode || !this.nativeInputHeld) return null;
    return [...this.windows.keys()].reverse().find((id) =>
      this.windows.get(id).interactive && this.containsPoint(id, point)) ?? null;
  }

  setContentActive(id, active) {
    const entry = this.windows.get(id);
    if (!entry || entry.window.isDestroyed?.()) return false;
    const on = active === true;
    if (entry.contentActive === on) return true;
    entry.contentActive = on;
    if (!entry.contentActive && this.heldWindowId === id) {
      this.heldWindowId = null;
      if (!this.arrangeMode) this.setInteractive(id, false);
    }
    this.refreshNativeInput(id);
    this.sendState(id);
    return true;
  }

  refreshNativeInput(id) {
    if (this.mode !== NATIVE_ONLY_MODE) return;
    const entry = this.windows.get(id);
    this.setInteractive(id, entry?.requestedVisible === true
      && (entry.keyboardEditing === true || this.retainedFocusId === id
        || (this.nativeInputHeld === true && (entry.contentActive || this.arrangeMode))));
  }

  retainNativeFocus(id) {
    const previous = this.retainedFocusId;
    this.retainedFocusId = id;
    if (previous && previous !== id) this.refreshNativeInput(previous);
  }

  setNativeInputHeld(held) {
    this.nativeInputHeld = held === true;
    for (const id of this.windows.keys()) this.refreshNativeInput(id);
  }

  heldInteractionId() {
    return this.heldWindowId;
  }

  updateHeldPointer(point, held) {
    if (this.mode === NATIVE_ONLY_MODE) return null;
    this.heldPointer = held === true ? point : null;
    if (held !== true) this.heldWindowId = null;
    let hit = this.heldWindowId;
    if (!hit && held === true) {
      for (const id of this.windows.keys()) {
        if (this.containsPoint(id, point)) {
          hit = id;
          this.heldWindowId = id;
          this.logger.log?.(`[widget-window] ${id} latched until interaction-key release`);
          break;
        }
      }
    }
    for (const [id] of this.windows) {
      const inside = held === true && id === hit;
      this.setInteractive(id, this.arrangeMode || inside);
      if (inside) {
        const win = this.get(id);
        if (typeof win?.showInactive === "function") win.showInactive();
        else win?.show?.();
        win?.moveTop?.();
      }
    }
    return hit;
  }

  setArrangeMode(on) {
    this.arrangeMode = on === true;
    if (!this.arrangeMode) {
      this.endDrag();
      this.endResize();
    }
    for (const [id] of this.windows) {
      const entry = this.windows.get(id);
      const win = this.get(id);
      if (!win || win.isDestroyed?.()) continue;
      win.setMovable?.(this.arrangeMode);
      win.setResizable?.(this.arrangeMode);
      const interactive = this.mode === NATIVE_ONLY_MODE
        ? this.nativeInputHeld === true && entry.requestedVisible && (entry.contentActive || this.arrangeMode)
        : this.arrangeMode;
      if (entry.interactive === interactive) this.sendState(id);
      else this.setInteractive(id, interactive);
      win.setFocusable?.(false);
      win.moveTop?.();
      if (this.arrangeMode && (this.mode !== NATIVE_ONLY_MODE || entry.requestedVisible)) {
        if (typeof win.showInactive === "function") win.showInactive();
        else win.show?.();
      } else if (entry?.requestedVisible !== true) {
        win.hide?.();
      }
    }
  }

  beginDrag(id, point) {
    const bounds = this.bounds(id);
    const x = Number(point?.x);
    const y = Number(point?.y);
    if (this.drag || this.resize || !this.arrangeMode || !bounds || !Number.isFinite(x) || !Number.isFinite(y)) return false;
    this.cancelRestore(id);
    this.drag = { id, x, y, bounds, moves: 0, requested: { ...bounds } };
    this.logger.log?.(`[widget-window] ${id} explicit drag started at ${Math.round(x)},${Math.round(y)}`);
    return true;
  }

  dragTo(id, point) {
    const x = Number(point?.x);
    const y = Number(point?.y);
    if (!this.arrangeMode || this.drag?.id !== id || !Number.isFinite(x) || !Number.isFinite(y)) return false;
    const requested = {
      ...this.drag.bounds,
      x: this.drag.bounds.x + Math.round(x - this.drag.x),
      y: this.drag.bounds.y + Math.round(y - this.drag.y),
    };
    if (requested.x === this.drag.requested.x && requested.y === this.drag.requested.y) return true;
    this.drag.moves += 1;
    this.drag.requested = requested;
    return this.setBounds(id, requested);
  }

  endDrag(id = null) {
    if (!this.drag || (id && this.drag.id !== id)) return false;
    const { id: dragId, moves, requested } = this.drag;
    const actual = this.bounds(dragId);
    this.drag = null;
    this.logger.log?.(`[widget-window] ${dragId} explicit drag ended moves=${moves} requested=${JSON.stringify(requested)} actual=${JSON.stringify(actual)}`);
    this.writeLayout();
    return true;
  }

  resizeBy(id, deltaWidth, deltaHeight) {
    const bounds = this.bounds(id);
    if (!bounds || !this.arrangeMode) return false;
    const widthDelta = Number(deltaWidth);
    const heightDelta = Number(deltaHeight);
    if (!Number.isFinite(widthDelta) || !Number.isFinite(heightDelta)) return false;
    return this.setBounds(id, {
      ...bounds,
      width: Math.max(260, bounds.width + Math.round(widthDelta)),
      height: Math.max(160, bounds.height + Math.round(heightDelta)),
    });
  }

  beginResize(id, point) {
    const bounds = this.bounds(id);
    const x = Number(point?.x);
    const y = Number(point?.y);
    if (this.drag || this.resize || !this.arrangeMode || !bounds || !Number.isFinite(x) || !Number.isFinite(y)) return false;
    this.cancelRestore(id);
    this.resize = { id, x, y, bounds, moves: 0, requested: { ...bounds } };
    this.logger.log?.(`[widget-window] ${id} explicit resize started at ${Math.round(x)},${Math.round(y)}`);
    return true;
  }

  resizeTo(id, point) {
    const x = Number(point?.x);
    const y = Number(point?.y);
    if (!this.arrangeMode || this.resize?.id !== id || !Number.isFinite(x) || !Number.isFinite(y)) return false;
    const requested = {
      ...this.resize.bounds,
      width: Math.max(260, this.resize.bounds.width + Math.round(x - this.resize.x)),
      height: Math.max(160, this.resize.bounds.height + Math.round(y - this.resize.y)),
    };
    if (requested.width === this.resize.requested.width && requested.height === this.resize.requested.height) return true;
    this.resize.moves += 1;
    this.resize.requested = requested;
    return this.setBounds(id, requested);
  }

  endResize(id = null) {
    if (!this.resize || (id && this.resize.id !== id)) return false;
    const { id: resizeId, moves, requested } = this.resize;
    const actual = this.bounds(resizeId);
    this.resize = null;
    this.logger.log?.(`[widget-window] ${resizeId} explicit resize ended moves=${moves} requested=${JSON.stringify(requested)} actual=${JSON.stringify(actual)}`);
    this.writeLayout();
    return true;
  }

  resetBounds(id) {
    const entry = this.windows.get(id);
    if (!entry) return false;
    this.cancelRestore(id);
    return this.setBounds(id, entry.definition.defaultBounds);
  }

  setTheme(theme) {
    if (typeof theme !== "string" || theme === this.theme) return;
    this.theme = theme;
    for (const id of this.windows.keys()) this.sendState(id);
  }

  state(id) {
    const entry = this.windows.get(id);
    return {
      id,
      mode: this.mode,
      stackingOwner: this.stackingOwner(),
      arrangeMode: this.arrangeMode,
      theme: this.theme,
      heldInteractive: !this.arrangeMode && this.heldWindowId === id,
      interactive: entry?.interactive === true,
      keyboardEditing: entry?.keyboardEditing === true,
      contentActive: entry?.contentActive === true,
      requestedVisible: entry?.requestedVisible === true,
      focusPolicy: this.mode === NATIVE_ONLY_MODE && this.arrangeMode ? "temporary-arrange-focus" : "focusless-all-modes",
      bounds: this.bounds(id),
    };
  }

  sendState(id) {
    const win = this.get(id);
    if (!win || win.isDestroyed?.()) return false;
    win.webContents?.send?.("widget-window-preview:state", this.state(id));
    return true;
  }

  cancelRestore(id) {
    const entry = this.windows.get(id);
    if (!entry?.pendingRestore) return;
    clearTimeout(entry.restoreTimer);
    entry.restoreTimer = null;
    entry.pendingRestore = null;
  }

  restoreBounds(saved) {
    const bounds = normalizeBounds(saved);
    if (this.mode !== NATIVE_ONLY_MODE || !this.screen) return bounds;
    const display = saved.display;
    const outputs = this.screen.getAllDisplays();
    const matches = display?.label ? outputs.filter((output) => output.label === display.label) : [];
    const target = outputs.find((output) => output.id === display?.id && (!display.label || output.label === display.label))
      || (matches.length === 1 ? matches[0] : null);
    if (target && Number.isFinite(display.x) && Number.isFinite(display.y)) {
      bounds.x = target.bounds.x + display.x;
      bounds.y = target.bounds.y + display.y;
      return bounds;
    }
    // Older profiles stored global coordinates only. Preserve visible placements.
    if (outputs.some(({ bounds: area }) =>
      pointInsideBounds({ x: bounds.x + 16, y: bounds.y + 16 }, area))) return bounds;
    const area = this.screen.getDisplayMatching(bounds).workArea;
    return { ...bounds, x: area.x, y: area.y };
  }

  readLayout() {
    if (!this.layoutPath) return {};
    try {
      const value = JSON.parse(fs.readFileSync(this.layoutPath, "utf8"));
      return value && typeof value === "object" ? value : {};
    } catch {
      return {};
    }
  }

  scheduleLayoutSave() {
    if (!this.layoutPath) return;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.writeLayout(), 120);
    this.saveTimer.unref?.();
  }

  writeLayout() {
    if (!this.layoutPath) return;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    const value = this.mode === NATIVE_ONLY_MODE ? { ...this.readLayout() } : {};
    for (const [id, entry] of this.windows) {
      if (entry.pendingRestore) continue;
      const bounds = this.bounds(id);
      if (!bounds) continue;
      if (this.mode === NATIVE_ONLY_MODE && this.screen && id !== "resourceOcrOutline") {
        const display = this.screen.getDisplayMatching(bounds);
        bounds.display = {
          id: display.id, label: display.label,
          x: bounds.x - display.bounds.x, y: bounds.y - display.bounds.y,
        };
      }
      value[id] = bounds;
    }
    try {
      fs.mkdirSync(path.dirname(this.layoutPath), { recursive: true });
      const temporary = `${this.layoutPath}.tmp`;
      fs.writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
      fs.renameSync(temporary, this.layoutPath);
    } catch (error) {
      this.logger.error?.(`[widget-window] layout save failed: ${String(error)}`);
    }
  }

  closeAll() {
    this.writeLayout();
    for (const { window: win } of this.windows.values()) {
      if (!win.isDestroyed?.()) win.destroy();
    }
    this.windows.clear();
  }
}

module.exports = {
  PREVIEW_MODE,
  WINDOW_TITLE_PREFIX,
  WidgetWindowManager,
  kwinRuleHints,
  nativeWaylandRequested,
  normalizeBounds,
  normalizeDefinition,
  pointInsideBounds,
  widgetWindowMode,
  windowTitle,
};
