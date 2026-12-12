"use strict";

const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const path = require("node:path");
const {
  WidgetWindowManager,
  kwinRuleHints,
  normalizeBounds,
  widgetWindowMode,
  windowTitle,
} = require("../electron/widget-window-manager.cjs");

class FakeBrowserWindow extends EventEmitter {
  static created = [];

  constructor(options) {
    super();
    this.options = options;
    this.destroyed = false;
    this.calls = [];
    this.webContents = {
      setWindowOpenHandler: (handler) => { this.windowOpenHandler = handler; },
      send: (...args) => { this.calls.push(["send", ...args]); },
    };
    FakeBrowserWindow.created.push(this);
  }

  loadURL(url) { this.url = url; }
  setIgnoreMouseEvents(...args) { this.calls.push(["ignore", ...args]); }
  setFocusable(value) { this.calls.push(["focusable", value]); }
  showInactive() { this.calls.push(["showInactive"]); }
  hide() { this.calls.push(["hide"]); }
  setBounds(bounds) { this.calls.push(["bounds", bounds]); }
  getBounds() { return this.calls.findLast((call) => call[0] === "bounds")?.[1] || {
    x: this.options.x, y: this.options.y, width: this.options.width, height: this.options.height,
  }; }
  setMinimumSize(...args) { this.calls.push(["minimumSize", ...args]); }
  setMovable(value) { this.calls.push(["movable", value]); }
  setResizable(value) { this.calls.push(["resizable", value]); }
  moveTop() { this.calls.push(["moveTop"]); }
  focus() { this.calls.push(["focus"]); }
  show() { this.calls.push(["show"]); }
  destroy() { this.destroyed = true; this.emit("closed"); }
  isDestroyed() { return this.destroyed; }
}

assert.equal(widgetWindowMode({ platform: "linux", env: {} }), "canvas");
assert.equal(widgetWindowMode({ platform: "linux", env: { SC_TRACKER_WIDGET_WINDOWS: "1" } }), "canvas");
assert.equal(widgetWindowMode({ platform: "linux", env: { SC_TRACKER_WIDGET_WINDOWS: "preview" } }), "preview");
assert.equal(widgetWindowMode({ platform: "win32", env: { SC_TRACKER_WIDGET_WINDOWS: "preview" } }), "canvas");

const common = {
  BrowserWindow: FakeBrowserWindow,
  preloadPath: path.join("/opt", "archverse", "electron", "preload.cjs"),
  baseUrl: "http://127.0.0.1:8778/",
  platform: "linux",
  logger: { log() {} },
};

const dormant = new WidgetWindowManager({ ...common, env: {} });
assert.equal(dormant.create({ id: "scFeed", page: "scfeed.html" }), null);
assert.equal(FakeBrowserWindow.created.length, 0, "default canvas mode must not create a native window");

const manager = new WidgetWindowManager({
  ...common,
  env: { SC_TRACKER_WIDGET_WINDOWS: "preview", SC_TRACKER_NATIVE_WAYLAND: "1" },
});
assert.equal(manager.stackingOwner(), "kwin");
const win = manager.create({
  id: "scFeed",
  page: "scfeed.html",
  title: "SC Feed",
  bounds: { x: 480.4, y: 560.6, width: 340, height: 140 },
  preloadPath: path.join("/opt", "archverse", "electron", "scfeed-preload.cjs"),
});
const beforeTheme = win.calls.length;
manager.setTheme("gatac");
assert.equal(win.calls.at(-1)[2].theme, "gatac");
manager.setTheme("gatac");
assert.equal(win.calls.length, beforeTheme + 1, "unchanged themes must not resend widget state");
manager.setTheme("mobiglas");
assert.equal(win.calls.at(-1)[2].theme, "mobiglas");
assert.equal(win.options.title, "ArchVerse Widget [scFeed]");
let pageTitleUpdatePrevented = false;
win.emit("page-title-updated", { preventDefault() { pageTitleUpdatePrevented = true; } }, "SC Feed");
assert.equal(pageTitleUpdatePrevented, true, "page titles cannot overwrite the native rule identity");
assert.equal(win.options.type, "toolbar");
assert.equal(win.options.alwaysOnTop, true);
assert.equal(win.options.skipTaskbar, true);
assert.equal(win.options.focusable, false);
assert.equal(win.options.webPreferences.contextIsolation, true);
assert.equal(win.options.webPreferences.nodeIntegration, false);
assert.equal(win.options.webPreferences.sandbox, true);
assert.equal(win.options.webPreferences.preload, path.join("/opt", "archverse", "electron", "scfeed-preload.cjs"));
assert.deepEqual(
  { x: win.options.x, y: win.options.y, width: win.options.width, height: win.options.height },
  { x: 480, y: 561, width: 340, height: 140 },
);
assert.deepEqual(win.calls[0], ["ignore", true, { forward: true }]);
assert.deepEqual(win.windowOpenHandler(), { action: "deny" });
const loaded = new URL(win.url);
assert.equal(loaded.pathname, "/scfeed.html");
const nativeParams = new URLSearchParams(loaded.hash.slice(1));
assert.equal(nativeParams.get("widgetWindow"), "1");
assert.equal(nativeParams.get("widgetId"), "scFeed");
assert.equal(loaded.search, "", "the sidecar file request must not contain a query string");

assert.equal(manager.show("scFeed"), true);
assert.deepEqual(win.calls.at(-1), ["showInactive"]);
assert.equal(manager.setInteractive("scFeed", true), true);
assert.equal(win.calls.findLast((call) => call[0] === "focusable")[1], false, "held-F interaction remains focusless");
assert.deepEqual(win.calls.findLast((call) => call[0] === "ignore"), ["ignore", false, { forward: true }]);
assert.equal(manager.setInteractive("scFeed", false), true);
assert.equal(win.calls.findLast((call) => call[0] === "focusable")[1], false);
assert.deepEqual(win.calls.findLast((call) => call[0] === "ignore"), ["ignore", true, { forward: true }]);
assert.equal(manager.setBounds("scFeed", { x: -20, y: 10, width: 0, height: 90.7 }), true);
assert.deepEqual(win.calls.findLast((call) => call[0] === "bounds"), ["bounds", { x: -20, y: 10, width: 1, height: 91 }]);
assert.equal(manager.hide("scFeed"), true);
assert.deepEqual(win.calls.at(-1), ["hide"]);
assert.equal(manager.containsPoint("scFeed", { x: -20, y: 11 }), false, "a hidden ordinary widget must not own input");
assert.equal(manager.show("scFeed"), true);
assert.equal(manager.containsPoint("scFeed", { x: -20, y: 11 }), true);
assert.equal(manager.containsPoint("scFeed", { x: -21, y: 11 }), false);
assert.equal(manager.updateHeldPointer({ x: -20, y: 11 }, true), "scFeed");
assert.equal(win.calls.some((call) => call[0] === "focus"), false, "held-F must not steal game focus");
assert.equal(manager.state("scFeed").focusPolicy, "focusless-all-modes");
assert.equal(manager.updateHeldPointer({ x: 2000, y: 2000 }, true), "scFeed", "a detected native window stays latched until F-up");
assert.equal(manager.heldInteractionId(), "scFeed");
assert.equal(manager.state("scFeed").interactive, true);
assert.equal(manager.hide("scFeed"), true);
assert.equal(manager.heldInteractionId(), null);
assert.equal(manager.updateHeldPointer({ x: -20, y: 11 }, true), null, "hiding a latched widget immediately restores click-through");
assert.equal(manager.state("scFeed").interactive, false);
assert.equal(manager.show("scFeed"), true);
manager.updateHeldPointer(null, false);
assert.equal(manager.heldInteractionId(), null);
manager.setArrangeMode(true);
assert.equal(manager.state("scFeed").arrangeMode, true);
assert.equal(manager.state("scFeed").focusPolicy, "focusless-all-modes");
assert.equal(win.calls.some((call) => call[0] === "focus"), false, "arrange mode must not steal game focus");
assert.equal(manager.beginDrag("scFeed", { x: 100, y: 200 }), true);
assert.equal(manager.dragTo("scFeed", { x: 145, y: 225 }), true);
assert.deepEqual(manager.bounds("scFeed"), { x: 25, y: 35, width: 1, height: 91 });
assert.equal(manager.endDrag("scFeed"), true);
assert.equal(manager.dragTo("scFeed", { x: 200, y: 300 }), false);
assert.equal(manager.resizeBy("scFeed", 50, 70), true);
assert.deepEqual(manager.bounds("scFeed"), { x: 25, y: 35, width: 260, height: 161 });
assert.equal(manager.resizeBy("scFeed", Number.NaN, 20), false, "non-finite resize deltas are rejected");
assert.equal(manager.beginResize("scFeed", { x: 100, y: 100 }), true);
assert.equal(manager.beginResize("scFeed", { x: 110, y: 110 }), false, "an active resize cannot be replaced");
assert.equal(manager.beginDrag("scFeed", { x: 100, y: 100 }), false, "resize owns the pointer operation");
assert.equal(manager.resizeTo("scFeed", { x: 340, y: 300 }), true);
assert.deepEqual(manager.bounds("scFeed"), { x: 25, y: 35, width: 500, height: 361 });
assert.equal(manager.endResize("scFeed"), true);
assert.equal(manager.resizeTo("scFeed", { x: 400, y: 400 }), false);
manager.setArrangeMode(false);
assert.equal(manager.beginDrag("scFeed", { x: 100, y: 200 }), false);
assert.equal(manager.beginResize("scFeed", { x: 100, y: 200 }), false);

const notifier = manager.create({
  id: "newsAlert",
  page: "scfeed.html",
  title: "Notifier hit test",
  notifier: true,
  bounds: { x: 400, y: 400, width: 340, height: 140 },
});
manager.show("newsAlert");
assert.equal(manager.containsPoint("newsAlert", { x: 410, y: 410 }), false, "an idle notifier must not own input");
assert.equal(manager.updateHeldPointer({ x: 410, y: 410 }, true), null);
assert.equal(manager.setContentActive("newsAlert", true), true);
assert.equal(manager.updateHeldPointer({ x: 410, y: 410 }, true), "newsAlert");
assert.equal(manager.heldInteractionId(), "newsAlert");
assert.equal(manager.setContentActive("newsAlert", false), true);
assert.equal(manager.heldInteractionId(), null, "a hidden notifier releases its held-input latch");
assert.equal(notifier.calls.some((call) => call[0] === "focus"), false);

assert.equal(windowTitle("mining"), "ArchVerse Widget [mining]");
assert.deepEqual(kwinRuleHints("mining"), {
  description: "ArchVerse widget: mining",
  title: "ArchVerse Widget [mining]",
  titleMatch: "^ArchVerse Widget \\[mining\\]$",
  keepAbove: true,
  skipTaskbar: true,
  skipPager: true,
  skipSwitcher: true,
});
assert.deepEqual(normalizeBounds({ width: Number.NaN }), { x: 0, y: 0, width: 320, height: 240 });
assert.throws(() => manager.create({ id: "../mining", page: "mining.html" }), /invalid widget window id/);
assert.throws(() => manager.create({ id: "mining", page: "..\/mining.html" }), /invalid widget window page/);
assert.throws(() => manager.create({ id: "mining", page: "mining.html", preloadPath: "relative.cjs" }), /invalid widget window preload path/);
assert.throws(() => manager.create({ id: "scFeed", page: "scfeed.html" }), /already exists/);

manager.closeAll();
assert.equal(win.destroyed, true);
assert.equal(manager.get("scFeed"), null);

const nativeOnly = new WidgetWindowManager({ ...common, env: { SC_TRACKER_WIDGET_WINDOWS: "native-only" } });
const tracker = nativeOnly.create({ id: "blueprint", page: "widget-window-standalone.html", bounds: { x: 50, y: 100, width: 420, height: 640 } });
const viewer = nativeOnly.create({ id: "bindingChart", page: "bindingwidget.html", bounds: { x: 500, y: 100, width: 420, height: 640 } });
nativeOnly.show("blueprint");
nativeOnly.show("bindingChart");
for (const arrange of [false, true]) {
  nativeOnly.setArrangeMode(arrange);
  assert.equal(nativeOnly.state("blueprint").interactive, false, "arrange alone cannot grant input");
  nativeOnly.setNativeInputHeld(true);
  assert.equal(nativeOnly.state("blueprint").interactive, true);
  assert.equal(nativeOnly.state("bindingChart").interactive, true);
  nativeOnly.updateHeldPointer({ x: 4000, y: 3000 }, true);
  assert.equal(nativeOnly.state("blueprint").interactive, true, "global cursor samples cannot toggle native input");
  nativeOnly.setNativeInputHeld(false);
  assert.equal(nativeOnly.state("blueprint").interactive, false);
  assert.equal(nativeOnly.state("bindingChart").interactive, false);
}
nativeOnly.setArrangeMode(true);
nativeOnly.setNativeInputHeld(true);
assert.equal(nativeOnly.beginDrag("blueprint", { x: 100, y: 150 }), true);
assert.equal(nativeOnly.dragTo("blueprint", { x: 1400, y: 160 }), true);
assert.deepEqual(nativeOnly.bounds("blueprint"), { x: 1350, y: 110, width: 420, height: 640 });
assert.equal(nativeOnly.endDrag("blueprint"), true);
nativeOnly.hide("blueprint");
assert.equal(nativeOnly.state("blueprint").interactive, false, "hidden windows cannot accept input");
assert.equal(tracker.calls.some((call) => call[0] === "focus"), false);
assert.equal(viewer.calls.some((call) => call[0] === "focus"), false);
nativeOnly.closeAll();

console.log("widget-window foundation test: passed");

{
  const first = { id: 1, label: "DP-1", bounds: { x: 0, y: 0, width: 1920, height: 1080 } };
  const second = { id: 2, label: "DP-2", bounds: { x: 1920, y: 0, width: 2560, height: 1440 } };
  const screen = { getAllDisplays: () => [first, second], getDisplayMatching: () => first };
  first.workArea = first.bounds;
  const layout = new WidgetWindowManager({
    ...common, screen, env: { SC_TRACKER_WIDGET_WINDOWS: "native-only" },
  });
  const saved = { x: 2200, y: 80, width: 400, height: 250 };
  assert.deepEqual(layout.restoreBounds(saved), saved, "legacy coordinates on a second display survive");
  assert.deepEqual(layout.restoreBounds({
    ...saved, x: 4800, display: { id: 2, label: "DP-2", x: 280, y: 80 },
  }), saved, "the card follows its original display when its desktop origin changes");
  assert.deepEqual(layout.restoreBounds({
    ...saved, x: 7000, display: { id: 9, label: "Disconnected", x: 280, y: 80 },
  }), { ...saved, x: 0, y: 0 }, "a disconnected display falls back to a visible position");
}
