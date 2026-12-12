import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { portWidgetWindowPreviewMain } from "./port-widget-window-preview-main.mjs";
import { portNativeLogWindow } from "./port-widget-window-log.mjs";
import { portNativeBindingChartWindow } from "./port-widget-window-bindingchart.mjs";
import { portNativeScFeedWindow } from "./port-widget-window-scfeed.mjs";
import { standaloneWidgetPage } from "./widget-window-standalone.mjs";
import { portRapidOcrWorkerShutdown } from "./port-rapidocr-worker-shutdown.mjs";

const [baseArg, outArg] = process.argv.slice(2);
if (!baseArg || !outArg) throw new Error("usage: stage-widget-window-preview.mjs <candidate19-root> <output>");
const base = path.resolve(baseArg);
const out = path.resolve(outArg);
const root = path.resolve(import.meta.dirname, "../..");
if (fs.existsSync(out) || base.startsWith(out + path.sep)) throw new Error("output must be a new directory outside the baseline");
const read = (file) => fs.readFileSync(path.join(base, file), "utf8");
const hash = (file) => createHash("sha256").update(fs.readFileSync(file)).digest("hex");
if (JSON.parse(read("app/package.json")).version !== "0.1.47-r31.alpha23.candidate19") throw new Error("Candidate 19 required");
for (const line of read("SHA256SUMS").split("\n").filter(Boolean)) {
  const match = /^([0-9a-f]{64})  \.\/(.+)$/.exec(line);
  if (!match || hash(path.join(base, match[2])) !== match[1]) throw new Error(`Candidate 19 manifest mismatch: ${line}`);
}

fs.cpSync(base, out, { recursive: true, preserveTimestamps: true });
fs.writeFileSync(path.join(out, "app/electron/main.cjs"), portWidgetWindowPreviewMain(read("app/electron/main.cjs")));
fs.writeFileSync(
  path.join(out, "app/electron/rapidocr-worker.cjs"),
  portRapidOcrWorkerShutdown(read("app/electron/rapidocr-worker.cjs")),
);
fs.writeFileSync(
  path.join(out, "app/server/overlay/logview.html"),
  portNativeLogWindow(read("app/server/overlay/logview.html")),
);
fs.writeFileSync(
  path.join(out, "app/server/overlay/bindingwidget.html"),
  portNativeBindingChartWindow(read("app/server/overlay/bindingwidget.html")),
);
fs.writeFileSync(
  path.join(out, "app/server/overlay/scfeed.html"),
  portNativeScFeedWindow(read("app/server/overlay/scfeed.html")),
);
// Keep the verified Star Citizen display through anonymous Wayland foreground reports.
const capturePath = "app/electron/capture.cjs";
const capture = read(capturePath);
const captureGeometry = "gameForeground ? fg.rect : lastGameRect";
if (capture.split(captureGeometry).length !== 3) throw new Error("Expected capture and location geometry selectors");
const previewCapture = capture.replaceAll(captureGeometry,
  "gameForeground && fg.rect ? fg.rect : lastGameRect");
fs.writeFileSync(path.join(out, capturePath), previewCapture);
const standalonePath = "app/server/overlay/widget-window-standalone.html";
fs.writeFileSync(path.join(out, standalonePath), standaloneWidgetPage());
const canvasPath = "app/server/overlay/canvas.js";
const canvas = read(canvasPath);
const launchPatchNotes = "    showWhatsNew(false); // auto-show on launch";
if (canvas.split(launchPatchNotes).length !== 2) throw new Error("Current Canvas patch-notes launch hook required");
fs.writeFileSync(path.join(out, canvasPath), canvas.replace(launchPatchNotes, `    if (!new URLSearchParams(location.hash.slice(1)).has("nativeWidgetPreview")) showWhatsNew(false);`));
for (const file of ["archverse-hyprland-setup.cjs", "native-widget-focus.cjs", "widget-window-scfeed-preload.cjs", "widget-window-manager.cjs", "widget-window-log-preload.cjs", "widget-window-bindingchart-preload.cjs"]) {
  fs.copyFileSync(path.join(root, "electron", file), path.join(out, "app/electron", file));
}
fs.copyFileSync(path.join(root, "packaging/common/sc-blueprint-tracker-window-preview"), path.join(out, "bin/sc-blueprint-tracker-window-preview"));
fs.chmodSync(path.join(out, "bin/sc-blueprint-tracker-window-preview"), 0o755);

fs.copyFileSync(path.join(root, "packaging/common/sc-blueprint-tracker-preview-electron"), path.join(out, "bin/sc-blueprint-tracker-preview-electron"));
fs.chmodSync(path.join(out, "bin/sc-blueprint-tracker-preview-electron"), 0o755);

const version = "0.1.47-r31.alpha23.candidate19.windowpreview10";
for (const file of ["app/package.json", "app/package-lock.json"]) {
  const data = JSON.parse(read(file));
  data.version = version;
  if (data.packages?.[""]) data.packages[""].version = version;
  fs.writeFileSync(path.join(out, file), `${JSON.stringify(data, null, 2)}\n`);
}
const provenance = JSON.parse(read("ALPHA23-PROVENANCE.json"));
provenance.version = version;
provenance.fieldVerified = false;
if (provenance.protectedFiles?.["app/electron/main.cjs"]) {
  provenance.protectedFiles["app/electron/main.cjs"] = hash(path.join(out, "app/electron/main.cjs"));
}
if (provenance.protectedFiles?.["app/electron/rapidocr-worker.cjs"]) {
  provenance.protectedFiles["app/electron/rapidocr-worker.cjs"] = hash(path.join(out, "app/electron/rapidocr-worker.cjs"));
}
provenance.widgetWindowPreview = {
  productionWidgetsMigrated: 3,
  migratedWidgets: ["logView", "bindingChart", "scFeed"],
  activation: "bin/sc-blueprint-tracker-window-preview",
  base: "Candidate 19",
};
if (provenance.protectedFiles?.[capturePath]) {
  provenance.protectedFiles[capturePath] = hash(path.join(out, capturePath));
}
provenance.widgetWindowPreviewChangedFiles = [
  capturePath,
  "app/electron/main.cjs",
  "app/electron/rapidocr-worker.cjs",
  "app/electron/widget-window-manager.cjs",
  "app/electron/archverse-hyprland-setup.cjs",
  "app/electron/native-widget-focus.cjs",
  "app/electron/widget-window-log-preload.cjs",
  "app/electron/widget-window-bindingchart-preload.cjs",
  "app/electron/widget-window-scfeed-preload.cjs",
  "app/server/overlay/logview.html",
  "app/server/overlay/bindingwidget.html",
  "app/server/overlay/scfeed.html",
  canvasPath,
  standalonePath,
  "bin/sc-blueprint-tracker-window-preview",
  "bin/sc-blueprint-tracker-preview-electron",
  "app/package.json",
  "app/package-lock.json",
  "ALPHA23-PROVENANCE.json",
  "FIELD-TEST.md",
  "README.md",
];
fs.writeFileSync(path.join(out, "ALPHA23-PROVENANCE.json"), `${JSON.stringify(provenance, null, 2)}\n`);
fs.copyFileSync(path.join(root, "docs/ARCHVERSE-PREVIEW10-FIELD-TEST.md"), path.join(out, "FIELD-TEST.md"));
fs.copyFileSync(path.join(out, "FIELD-TEST.md"), path.join(out, "README.md"));
fs.unlinkSync(path.join(out, "SHA256SUMS"));
console.log(`Staged ${version}`);
