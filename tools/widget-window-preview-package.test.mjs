import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createHash } from "node:crypto";

const [baseArg, previewArg] = process.argv.slice(2);
if (!baseArg || !previewArg) throw new Error("usage: widget-window-preview-package.test.mjs <candidate19-root> <preview-root>");
const base = path.resolve(baseArg);
const preview = path.resolve(previewArg);
const read = (root, file) => fs.readFileSync(path.join(root, file), "utf8");
const hash = (file) => createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const fingerprint = (file) => fs.lstatSync(file).isSymbolicLink()
  ? `link:${fs.readlinkSync(file)}`
  : `file:${hash(file)}`;
const walk = (root, relative = "") => {
  const result = [];
  for (const entry of fs.readdirSync(path.join(root, relative), { withFileTypes: true })) {
    const item = path.join(relative, entry.name);
    if (entry.isDirectory()) result.push(...walk(root, item));
    else result.push(item);
  }
  return result;
};

assert.equal(JSON.parse(read(base, "app/package.json")).version, "0.1.47-r31.alpha23.candidate19");
assert.equal(JSON.parse(read(preview, "app/package.json")).version, "0.1.47-r31.alpha23.candidate19.windowpreview10");
const main = read(preview, "app/electron/main.cjs");
assert.match(main, /ARCHVERSE_WIDGET_WINDOW_PREVIEW_RUNTIME/);
assert.match(main, /screen\.getCursorScreenPoint\(\)/);
assert.match(main, /widgetWindowPreview\?\.updateHeldPointer\(nativePreviewPoint, true\)/);
assert.match(main, /widget-window:drag/);
assert.match(main, /startWidgetWindowPreviewDrag/);
assert.match(main, /widget-window:resize/);
assert.match(main, /startWidgetWindowPreviewResize/);
assert.match(main, /preview-only arrange mode/);
assert.match(main, /ignored duplicate Shift\+F6 arrange transition/);
assert.match(main, /widgetWindowPreview\?\.setArrangeMode\(moveMode\)/);
assert.match(main, /widgetWindowPreview\?\.closeAll\(\)/);
assert.match(main, /widgetWindowPreview\?\.heldInteractionId\(\)/);
assert.match(main, /native Log loaded; Canvas copy disabled; native menus restored; filter typing remains deferred/);
assert.match(main, /widget-window:menu-state/);
assert.match(main, /widget-window:update-appearance/);
assert.match(main, /widget-window:menu-action/);
assert.match(main, /widget-window:summon-cog/);
assert.match(main, /overlay:logView-visible", \{ on: false, nativeWindow: true \}/);
assert.match(main, /id: "logView", page: "logview\.html", title: "Log"/);
assert.match(main, /native-window Preview 10 enabled; Log, Infographic Viewer, and SC Feed migrated/);
assert.match(main, /overlay:bindingchart-visible", \{ on: false, nativeWindow: true \}/);
assert.match(main, /id: "bindingChart", page: "bindingwidget\.html", title: "Infographic Viewer"/);
assert.match(main, /widget-window:binding-pick-png/);
assert.match(main, /id: "scFeed", page: "scfeed\.html", title: "SC Feed", notifier: true/);
assert.match(main, /overlay:scfeed-visible", \{ on: false, nativeWindow: true \}/);
assert.match(main, /ownsSender\(event, "scFeed"\).*setContentActive/);
const scFeed = read(preview, "app/server/overlay/scfeed.html");
assert.match(scFeed, /archverse-native-widget-window/);
assert.match(scFeed, /archverse-native-resize-handle/);
assert.match(scFeed, /SC Feed settings/);
assert.match(read(preview, "bin/sc-blueprint-tracker-window-preview"), /Preview 10/);
assert.doesNotMatch(read(preview, "bin/sc-blueprint-tracker"), /SC_TRACKER_WIDGET_WINDOWS=preview/);
assert.match(read(preview, "bin/sc-blueprint-tracker-window-preview"), /SC_TRACKER_WIDGET_WINDOWS=preview/);
assert.match(read(preview, "bin/sc-blueprint-tracker-window-preview"), /electron\.log/);
assert.match(read(preview, "app/electron/widget-window-manager.cjs"), /focusless-all-modes/);
assert.match(read(preview, "app/electron/widget-window-manager.cjs"), /latched until interaction-key release/);
assert.match(read(preview, "app/electron/widget-window-manager.cjs"), /contentActive/);
assert.match(read(preview, "app/electron/widget-window-log-preload.cjs"), /archverseNativeWidget/);
assert.match(read(preview, "app/electron/widget-window-log-preload.cjs"), /widget-window:resize/);
assert.match(read(preview, "app/electron/widget-window-log-preload.cjs"), /widget-window:menu-state/);
const bindingPreload = read(preview, "app/electron/widget-window-bindingchart-preload.cjs");
assert.match(bindingPreload, /archverseNativeWidget/);
assert.match(bindingPreload, /widget-window:binding-pick-png/);
assert.match(bindingPreload, /widget-window:binding-reload/);
const rapidWorker = read(preview, "app/electron/rapidocr-worker.cjs");
assert.match(rapidWorker, /process\.on\("error", handleIpcError\)/);
assert.match(rapidWorker, /process\.send\(message, \(error\) =>/);
assert.doesNotMatch(rapidWorker, /if \(process\.connected\) process\.send/);
const logView = read(preview, "app/server/overlay/logview.html");
assert.match(logView, /NATIVE_PARAMS = new URLSearchParams\(location\.hash\.slice\(1\)\)/);
assert.match(logView, /NATIVE_WINDOW = NATIVE_PARAMS\.has\("widgetWindow"\)/);
assert.match(logView, /window\.archverseNativeWidget/);
assert.match(logView, /archverse-native-widget-window/);
assert.match(logView, /api\.drag\("start"/);
assert.match(logView, /archverse-native-resize-handle/);
assert.match(logView, /api\.resize\("start"/);
assert.match(logView, /archverse-native-menu-button/);
assert.match(logView, /Show Overlay App cog/);
const bindingChart = read(preview, "app/server/overlay/bindingwidget.html");
assert.match(bindingChart, /NATIVE_PARAMS = new URLSearchParams\(location\.hash\.slice\(1\)\)/);
assert.match(bindingChart, /NATIVE_WINDOW = NATIVE_PARAMS\.has\("widgetWindow"\)/);
assert.match(bindingChart, /window\.archverseNativeWidget/);
assert.match(bindingChart, /archverse-native-widget-window/);
assert.match(bindingChart, /archverse-native-resize-handle/);
assert.match(bindingChart, /Infographic Viewer settings/);
assert.match(bindingChart, /hideButton.textContent = "Hide"/);
assert.match(bindingChart, /api.menuAction\("hide"\)/);
assert.match(main, /action === "hide" && id === "bindingChart"[\s\S]*?setBindingChartVisible\(false\)/);

const groupPolicy = main.match(/^const nativePreviewWidgetIds = [\s\S]*?^function nativeWidgetArrangeActive/m)?.[0];
assert.ok(groupPolicy, "find the packaged native widget ownership policy");
const visibility = { logView: true, bindingChart: true, scFeed: true, mining: true };
const groupContext = {
  enabled: true,
  nativeOnlyWidgetMode: () => groupContext.nativeOnly === true,
  groups: [],
  widgetWindowPreview: { enabled: () => groupContext.enabled },
  readWidgets: () => ({ __groups: { list: groupContext.groups } }),
  widgetStatesSnapshot: () => ({ ...visibility }),
};
const snapshot = vm.runInNewContext(
  groupPolicy.replace(/function nativeWidgetArrangeActive$/, "") + "\ncanvasWidgetStatesSnapshot",
  groupContext,
);
const canvasSnapshot = () => ({ ...snapshot() });
assert.deepEqual(canvasSnapshot(), { logView: false, bindingChart: false, scFeed: false, mining: true });
groupContext.groups = [null, { members: ["logView", "bindingChart"] }, { members: ["scFeed"] }];
assert.deepEqual(canvasSnapshot(), { logView: true, bindingChart: true, scFeed: false, mining: true });
groupContext.groups = [];
assert.equal(canvasSnapshot().logView, false, "detached widgets use their independent native window");
groupContext.enabled = false;
assert.deepEqual(canvasSnapshot(), visibility, "ordinary launch restores all Canvas instances");

const applyMouse = main.match(/^function applyMouse\(\) \{[\s\S]*?^\}/m)?.[0];
assert.ok(applyMouse, "find the packaged Canvas input policy");
const canvas = {};
const calls = [];
const context = {
  overlay: canvas,
  nativeWidgetArrangeActive: () => context.arranging,
  setWindowPassthrough: (window, passthrough) => calls.push([window, passthrough]),
  arranging: true,
  LINUX_HARD_CLICK_THROUGH: true,
  moveMode: true,
  interactiveTarget: "overlay",
  dragging: true,
  modalOpen: true,
  notepadEditing: true,
  unifiedInteractionActive: true,
  overlayInteractionLatched: true,
  fHoverHeld: true,
  fHoverOverWidget: true,
};
const runApplyMouse = vm.runInNewContext(`(${applyMouse})`, context);
runApplyMouse();
assert.deepEqual(calls.pop(), [canvas, true], "native arrange overrides every Canvas input claim");
context.arranging = false;
runApplyMouse();
assert.deepEqual(calls.pop(), [canvas, false], "ordinary Canvas interaction still works outside native arrange");
assert.match(main, /"overlay:drag-lock", \(_e, on\) => \{\s*if \(nativeWidgetArrangeActive\(\)\) return;/);

assert.match(main, /widgetWindowPreview\?\.enabled\(\) \? "#nativeWidgetPreview=1" : ""/);
assert.match(main, /function focusLinuxInteractiveWindow\(_targetKind\) \{\s*if \(process.platform !== "linux" \|\| nativeWidgetArrangeActive\(\)\) return;/);
const canvasScript = read(preview, "app/server/overlay/canvas.js");
const patchNotesGuard = canvasScript.match(/^    if \(!new URLSearchParams\(location.hash.slice\(1\)\).+showWhatsNew\(false\);$/m)?.[0];
assert.ok(patchNotesGuard);
for (const [hash, expectedCalls] of [["#nativeWidgetPreview=1", []], ["", [false]]]) {
  const patchNotesCalls = [];
  vm.runInNewContext(patchNotesGuard, {
    URLSearchParams,
    location: { hash },
    showWhatsNew: (force) => patchNotesCalls.push(force),
  });
  assert.deepEqual(patchNotesCalls, expectedCalls);
}
assert.match(canvasScript, /window\.__showWhatsNew\?\.\(true\)/, "manual patch notes remain available");

assert.match(main, /const onDown = \(source = "uiohook"\) => \{\s*if \(nativeOnlyWidgetMode\(\)\)/);
assert.match(main, /function createOverlay\(\) \{\s*if \(nativeOnlyWidgetMode\(\)\) \{\s*refreshNativeOnlyVisibility\(\);\s*return;/);
assert.match(read(preview, "app/server/overlay/widget-window-standalone.html"), /"blueprint":\{"title":"Mission & BP Tracker","page":"missions.html"/);
assert.match(main, /function updateFHoverHit\(\) \{\s*if \(nativeWidgetArrangeActive\(\)\) return;/);
assert.match(main, /if \(widgetWindowPreview\?\.enabled\(\)\) overlay.showInactive\(\);\s*else overlay.show\(\);/);

assert.match(main, /Menu\.buildFromTemplate\(\[\s*\{ label: "Quit ArchVerse"[\s\S]*?\{ label: "Infographic Viewer"[^\n]+\n\s*\{ label: "Configuration…"[^\n]+\n\s*\{ label: "First-time setup…"/);
assert.match(main, /const marker = process\.env\.SC_TRACKER_QUIT_MARKER/);
assert.match(main, /process\.ppid === Number\(parent\)\) process\.kill\(Number\(parent\), "SIGKILL"\)/);
const previewLauncher = read(preview, "bin/sc-blueprint-tracker-window-preview");
assert.match(previewLauncher, /SC_TRACKER_ELECTRON_BIN="\$ROOT\/bin\/sc-blueprint-tracker-preview-electron"/);
const electronLauncher = read(preview, "bin/sc-blueprint-tracker-preview-electron");
assert.match(electronLauncher, /status != 0.*-f "\$SC_TRACKER_QUIT_MARKER"/);
const standalone = read(preview, "app/server/overlay/widget-window-standalone.html");
assert.match(standalone, /html \.head \{ display: none;/);
assert.match(standalone, /native-arrange #content \{ pointer-events: none; \}/);
assert.match(standalone, /routePointer\(panel, api.drag\)/);
assert.match(standalone, /root.dataset.theme = theme/);
assert.match(standalone, /id === "battaglia" \? "\?embedded=1"/);
assert.match(standalone, /--native-widget-surface/);
assert.match(main, /!on && !\(nativeOnlyWidgetMode\(\) && nativeWidgetArrangeActive\(\)\)/);
assert.match(main, /setArrangeMode\(moveMode\);\s*if \(nativeOnlyWidgetMode\(\) && widgetWindowPreview\?\.enabled\(\)\) syncNativeScFeedWindow\(scFeedVisible\)/);
assert.match(main, /setTheme\(\(await response.json\(\)\).prefs\?\.theme\)/);
for (const page of ["logview", "bindingwidget", "scfeed"]) {
  const widget = read(preview, "app/server/overlay/" + page + ".html");
  assert.match(widget, /card\?\.addEventListener\("pointerdown"/);
  assert.match(widget, /applyNativeTheme\(state\?\.theme\)/);
}

assert.match(main, /action === "resource-ocr-outline" && nativeOnlyWidgetMode\(\) && id === "mining"/);
assert.match(main, /\? \{ linuxOcrRegions: \{ refinery: region \} \}/);
assert.match(main, /: \{ scanRegion: region, linuxOcrRegions: \{ resourceSignature: region \} \}/);
assert.match(main, /action === "edit-journal"/);
assert.match(standalone, /Use visible outline for Refinery OCR/);
assert.match(read(preview, "app/server/overlay/widget-window-standalone.html"), /Show \/ hide OCR outline/);

const baseCapture = read(base, "app/electron/capture.cjs");
assert.equal(read(preview, "app/electron/capture.cjs"),
  baseCapture.replaceAll("gameForeground ? fg.rect : lastGameRect", "gameForeground && fg.rect ? fg.rect : lastGameRect"),
  "capture changes only how a verified game rectangle survives missing foreground geometry");
assert.match(main, /value.phase === "move" && !nativeOnlyWidgetMode\(\)/);

assert.match(main, /offerHyprlandCardTitleBars\(setupWindow, dialog\)/);
const hyprlandSetup = read(preview, "app/electron/archverse-hyprland-setup.cjs");
assert.match(hyprlandSetup, /HYPRLAND_INSTANCE_SIGNATURE/);
assert.match(hyprlandSetup, /defaultId: 1,\s*cancelId: 1/);

const allowed = new Set([
  "app/electron/archverse-hyprland-setup.cjs",
  "ALPHA23-PROVENANCE.json", "FIELD-TEST.md", "README.md", "app/package-lock.json", "app/package.json",
  "app/electron/main.cjs", "app/electron/capture.cjs", "app/electron/native-widget-focus.cjs", "app/electron/rapidocr-worker.cjs", "app/electron/widget-window-manager.cjs", "app/electron/widget-window-log-preload.cjs",
  "app/electron/widget-window-bindingchart-preload.cjs", "app/server/overlay/logview.html", "app/server/overlay/bindingwidget.html",
  "app/electron/widget-window-scfeed-preload.cjs", "app/server/overlay/scfeed.html", "app/server/overlay/canvas.js",
  "app/server/overlay/widget-window-standalone.html", "bin/sc-blueprint-tracker-window-preview", "bin/sc-blueprint-tracker-preview-electron", "SHA256SUMS",
]);
const baseFiles = new Set(walk(base));
const previewFiles = new Set(walk(preview));
const all = new Set([...baseFiles, ...previewFiles]);
const changed = [];
for (const file of all) {
  const same = baseFiles.has(file) && previewFiles.has(file)
    && fingerprint(path.join(base, file)) === fingerprint(path.join(preview, file));
  if (!same) changed.push(file);
}
const unexpected = changed.filter((file) => !allowed.has(file));
assert.deepEqual(unexpected, [], `unexpected package changes: ${unexpected.join(", ")}`);
for (const required of allowed) {
  if (required === "SHA256SUMS") continue;
  assert.ok(changed.includes(required), `expected preview change is missing: ${required}`);
}

const provenance = JSON.parse(read(preview, "ALPHA23-PROVENANCE.json"));
assert.equal(provenance.widgetWindowPreview.productionWidgetsMigrated, 3);
assert.deepEqual(provenance.widgetWindowPreview.migratedWidgets, ["logView", "bindingChart", "scFeed"]);
assert.equal(
  provenance.protectedFiles["app/electron/main.cjs"],
  hash(path.join(preview, "app/electron/main.cjs")),
  "main-process protected hash must describe the preview package",
);
if (provenance.protectedFiles["app/electron/rapidocr-worker.cjs"]) {
  assert.equal(
    provenance.protectedFiles["app/electron/rapidocr-worker.cjs"],
    hash(path.join(preview, "app/electron/rapidocr-worker.cjs")),
    "RapidOCR worker protected hash must describe the preview package",
  );
}
console.log(`widget-window preview package test: passed (${changed.length} approved changes)`);
