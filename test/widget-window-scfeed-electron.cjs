"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { app, BrowserWindow, ipcMain } = require("electron");

const candidate = path.resolve(process.env.ARCHVERSE_TEST_CANDIDATE || process.argv.at(-1) || "");
const port = Number(process.env.OVERLAY_PORT || 18778);
if (!candidate || !fs.existsSync(path.join(candidate, "app/electron/widget-window-manager.cjs"))) {
  throw new Error("usage: electron widget-window-scfeed-electron.cjs <staged-candidate>");
}
const { WidgetWindowManager } = require(path.join(candidate, "app/electron/widget-window-manager.cjs"));
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "archverse-scfeed-window-"));

const waitFor = async (predicate, label) => {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    if (await predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error(`timed out waiting for ${label}`);
};

(async () => {
  await app.whenReady();
  const manager = new WidgetWindowManager({
    BrowserWindow,
    preloadPath: path.join(candidate, "app/electron/widget-window-scfeed-preload.cjs"),
    baseUrl: `http://127.0.0.1:${port}/missions.html`,
    platform: "linux",
    env: { SC_TRACKER_WIDGET_WINDOWS: "preview" },
    layoutPath: path.join(temporary, "layout.json"),
  });
  const owns = (event) => event?.sender === manager.get("scFeed")?.webContents;
  ipcMain.on("widget-window:ready", (event) => { if (owns(event)) manager.sendState("scFeed"); });
  let appearance = { text: 1, dim: 1, dimText: 1, hoverFull: true };
  ipcMain.handle("widget-window:menu-state", (event) => owns(event) ? appearance : null);
  ipcMain.handle("widget-window:update-appearance", (event, value) => {
    if (!owns(event)) return null;
    appearance = { ...appearance, ...value };
    return appearance;
  });
  ipcMain.on("widget-window:active", (event, on) => { if (owns(event)) manager.setContentActive("scFeed", on === true); });

  const win = manager.create({
    id: "scFeed",
    page: "scfeed.html",
    title: "SC Feed",
    notifier: true,
    bounds: { x: 20, y: 20, width: 340, height: 140 },
  });
  await new Promise((resolve, reject) => {
    win.webContents.once("did-finish-load", resolve);
    win.webContents.once("did-fail-load", (_event, code, description) => reject(new Error(`${code}: ${description}`)));
  });
  assert.equal(await win.webContents.executeJavaScript("typeof window.archverseNativeWidget"), "object");
  assert.equal(await win.webContents.executeJavaScript("new URLSearchParams(location.hash.slice(1)).get('widgetId')"), "scFeed");
  assert.equal(await win.webContents.executeJavaScript("!!document.getElementById('archverse-native-widget-window')"), true);
  assert.equal(manager.state("scFeed").contentActive, false, "an idle notifier starts outside native hit testing");

  manager.show("scFeed");
  const initial = manager.bounds("scFeed");
  assert.equal(manager.updateHeldPointer({ x: initial.x + 5, y: initial.y + 5 }, true), null, "idle feed stays click-through");
  manager.updateHeldPointer(null, false);
  manager.setArrangeMode(true);
  await waitFor(
    () => win.webContents.executeJavaScript("document.documentElement.classList.contains('native-arrange') && document.getElementById('card').classList.contains('show')"),
    "native SC Feed arrange preview",
  );
  await waitFor(() => manager.state("scFeed").contentActive === true, "native SC Feed active IPC");
  await win.webContents.executeJavaScript(`
    document.querySelector(".archverse-native-menu-button").click();
    document.querySelector('[data-native-text="0.1"]').click();
  `);
  await waitFor(
    () => win.webContents.executeJavaScript(`document.documentElement.style.getPropertyValue("--native-widget-text-scale") === "1.1"`),
    "native SC Feed menu appearance IPC",
  );
  assert.equal(manager.beginDrag("scFeed", { x: 30, y: 30 }), true);
  assert.equal(manager.dragTo("scFeed", { x: 60, y: 70 }), true);
  assert.equal(manager.endDrag("scFeed"), true);
  assert.equal(manager.beginResize("scFeed", { x: 350, y: 200 }), true);
  assert.equal(manager.resizeTo("scFeed", { x: 380, y: 230 }), true);
  assert.equal(manager.endResize("scFeed"), true);
  const moved = manager.bounds("scFeed");
  assert.deepEqual(moved, { x: initial.x + 30, y: initial.y + 40, width: initial.width + 30, height: initial.height + 30 });
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(temporary, "layout.json"), "utf8")).scFeed, moved);
  manager.setArrangeMode(false);
  await waitFor(() => manager.state("scFeed").contentActive === false, "sample removed after arrange");
  assert.equal(manager.state("scFeed").interactive, false);
  assert.equal(await win.webContents.executeJavaScript('Boolean(document.querySelector(".archverse-native-menu.open"))'), false);
  manager.closeAll();
  console.log("native SC Feed Electron smoke test: passed");
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => {
  ipcMain.removeHandler("widget-window:menu-state");
  ipcMain.removeHandler("widget-window:update-appearance");
  ipcMain.removeAllListeners("widget-window:ready");
  ipcMain.removeAllListeners("widget-window:active");
  app.exit(process.exitCode || 0);
});
