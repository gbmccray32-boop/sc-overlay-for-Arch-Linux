"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

let now = 0;
let poll = null;
const context = {
  module: { exports: {} },
  Date: { now: () => now },
  setInterval: (fn) => { poll = fn; return { unref() {} }; },
  clearInterval: () => { poll = null; },
};
vm.runInNewContext(fs.readFileSync(require.resolve("../electron/native-widget-focus.cjs"), "utf8"), context);
const { createNativeWidgetFocus } = context.module.exports;

let inside = true;
let target = "blueprint";
let active = "game";
let grant = true;
let restored = 0;
let lost = 0;
const logs = [];
const win = {
  isDestroyed: () => false,
  isFocused: () => active === "widget",
  setFocusable(value) { this.focusable = value; },
  moveTop() {},
  focus() { if (grant) active = "widget"; },
};
const manager = {
  arrangeMode: true,
  arrangeFocusTarget: () => inside ? target : null,
  containsPoint: () => inside,
  get: () => win,
  state: () => ({ requestedVisible: true }),
};
const focus = createNativeWidgetFocus({
  manager,
  pointer: () => ({ x: 5, y: 7 }),
  capturePrevious: () => active === "game",
  ownsFocus: () => active === "widget",
  restorePrevious() { restored++; active = "game"; },
  onLost() { lost++; },
  logger: { log: (line) => logs.push(line) },
});
focus.start();
poll();
assert.equal(active, "widget");
assert.ok(logs.some((line) => line.includes("verified")));
inside = false;
manager.drag = { id: "blueprint" };
now = 40;
poll();
now = 180;
poll();
assert.equal(active, "widget", "a verified drag is not canceled by a transient boundary miss");
manager.drag = null;
now = 220;
poll();
now = 355;
poll();
assert.equal(active, "game");
assert.equal(restored, 1);
assert.equal(lost, 0, "leaving the card must keep the held-F session alive");
assert.equal(win.focusable, false);

inside = true;
target = "hauling";
poll();
poll();
assert.ok(logs.some((line) => line.includes("hauling verified")), "the next card can acquire focus in the same F hold");
active = "other-app";
poll();
assert.equal(active, "other-app");
assert.equal(restored, 1, "never restore over an external focus change");

active = "game";
grant = false;
focus.start();
now += 500;
poll();
assert.ok(logs.some((line) => line.includes("compositor did not grant focus")));
assert.equal(restored, 1);
assert.equal(win.focusable, false);

grant = true;
focus.start();
poll();
focus.stop("F released");
assert.equal(active, "game");
assert.equal(restored, 2);
assert.equal(poll, null);
active = "game";
const physical = { x: 35, y: 77 };
const dip = { x: 17, y: 38 };
let restoredPointer;
let chromiumFocus = 0;
win.webContents = { focus() { chromiumFocus++; } };
manager.arrangeFocusTarget = (point) => point === dip ? "blueprint" : null;
manager.containsPoint = () => false;
const nestedFocus = createNativeWidgetFocus({
  manager,
  pointer: () => ({ x: 5, y: 7 }),
  gamePointer: () => ({ physical, dip }),
  restorePointer(anchor) { restoredPointer = anchor.physical; },
  capturePrevious: () => true,
  ownsFocus: () => active === "widget",
  restorePrevious() { active = "game"; },
  onLost() {},
  logger: { log() {} },
});
nestedFocus.start();
assert.equal(restoredPointer, undefined, "keep the pointer in the game until widget focus is granted");
poll();
assert.equal(chromiumFocus, 1);
assert.equal(restoredPointer, physical);
nestedFocus.stop("F released");
assert.equal(active, "game");
let fallbackCalls = 0;
const hostFocus = createNativeWidgetFocus({
  manager,
  pointer: () => ({ x: 5, y: 7 }),
  hostPointer() { fallbackCalls++; return dip; },
  capturePrevious: () => true,
  ownsFocus: () => active === "widget",
  restorePrevious() { active = "game"; },
  onLost() {},
  logger: { log() {} },
});
hostFocus.start();
poll();
assert.equal(active, "widget", "X11 root coordinates can find a card missed by Electron");
assert.equal(fallbackCalls, 1);
hostFocus.stop("F released");
console.log("Native arrange focus handoff checks passed.");

let retained = null;
manager.retainNativeFocus = (id) => { retained = id; };
manager.containsPoint = () => inside;
inside = true;
hostFocus.start();
poll();
hostFocus.releaseKey();
poll();
assert.equal(retained, "blueprint", "F-up retains the focused widget under the cursor");
assert.equal(active, "widget");
inside = false;
poll();
now += 130;
poll();
assert.equal(retained, null, "leaving the card revokes retained focus");
assert.equal(active, "game");
assert.equal(poll, null, "released F cannot acquire another widget");
