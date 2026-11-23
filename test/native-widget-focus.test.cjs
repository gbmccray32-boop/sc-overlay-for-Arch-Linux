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
  arrangeFocusTarget: () => inside ? "blueprint" : null,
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
assert.equal(lost, 1);
assert.equal(win.focusable, false);

inside = true;
focus.start();
poll();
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
console.log("Native arrange focus handoff checks passed.");
