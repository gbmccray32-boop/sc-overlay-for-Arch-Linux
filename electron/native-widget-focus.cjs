"use strict";

const VERIFY_MS = 450;
const BOUNDARY_MISS_MS = 120;
const POLL_MS = 40;

// Only arrange mode can transfer focus. A verified lease can hand off to another card.
function createNativeWidgetFocus({ manager, pointer, hostPointer, gamePointer, restorePointer, focusFromGame, gameHasFocus, capturePrevious, ownsFocus, restorePrevious, onLost, logger = console }) {
  let timer = null;
  let lease = null;
  let keyHeld = false;
  let attempted = false;
  let reportedMiss = false;

  function release(reason) {
    const current = lease;
    lease = null;
    if (!current) return;
    const { id, win } = current;
    const restore = !win.isDestroyed() && ownsFocus(win);
    manager.retainNativeFocus?.(null);
    if (!win.isDestroyed()) win.setFocusable(false);
    if (restore) restorePrevious();
    logger.log(`[widget-focus] ${id} released: ${reason}; restore=${restore}`);
  }

  function tick() {
    if (!manager.arrangeMode) { stop("arrange ended"); return; }
    const point = pointer();
    const now = Date.now();
    if (!lease) {
      if (!keyHeld) { stop("F released"); return; }
      if (attempted) return;
      const anchor = gamePointer?.();
      let target = anchor?.dip || point;
      let id = target && manager.arrangeFocusTarget(target);
      let selectedAnchor = anchor;
      if (!id && hostPointer) {
        target = hostPointer() || target;
        id = target && manager.arrangeFocusTarget(target);
        selectedAnchor = null;
      }
      if (!id) {
        if (!reportedMiss) logger.log(`[widget-focus] waiting for widget under cursor at ${target ? target.x + "," + target.y : "unavailable"}`);
        reportedMiss = true;
        return;
      }
      attempted = true;
      const win = manager.get(id);
      if (!win || win.isDestroyed() || !capturePrevious()) {
        logger.log(`[widget-focus] ${id} skipped: previous window could not be verified`);
        return;
      }
      lease = { id, win, anchor: selectedAnchor, deadline: now + VERIFY_MS, missSince: null, verified: false };
      win.setFocusable(true);
      win.moveTop();
      win.focus();
      if (!win.isFocused()) focusFromGame?.(win);
      logger.log(`[widget-focus] ${id} requested at ${target.x},${target.y}`);
      return;
    }

    const { id, win } = lease;
    if (win.isDestroyed() || !manager.state(id).requestedVisible) { lost("widget hidden"); return; }
    if (!lease.verified) {
      if (win.isFocused()) {
        win.webContents?.focus?.();
        if (lease.anchor && (!point || !manager.containsPoint(id, point))) {
          restorePointer?.(lease.anchor);
        }
        lease.verified = true;
        logger.log(`[widget-focus] ${id} verified`);
      } else if (now >= lease.deadline) {
        lost("compositor did not grant focus");
      }
      return;
    }
    const moving = manager.drag?.id === id || manager.resize?.id === id;
    const inside = point && manager.containsPoint(id, point);
    if (!win.isFocused()) {
      if (!moving && !inside && gameHasFocus?.()) rearm("focus returned to game beyond widget");
      else lost("focus changed externally");
      return;
    }
    if (moving || inside) {
      lease.missSince = null;
    } else {
      lease.missSince ??= now;
      if (now - lease.missSince >= BOUNDARY_MISS_MS) rearm("pointer left widget");
    }
  }

  function rearm(reason) {
    release(reason);
    attempted = false;
    if (!keyHeld) stop(reason);
  }

  function stop(reason) {
    if (timer !== null) clearInterval(timer);
    timer = null;
    keyHeld = false;
    release(reason);
  }

  function lost(reason) {
    stop(reason);
    onLost();
  }

  return {
    start() {
      if (!manager.arrangeMode) return;
      keyHeld = true;
      if (timer !== null) return;
      attempted = false;
      reportedMiss = false;
      timer = setInterval(tick, POLL_MS);
      timer.unref?.();
      tick();
    },
    releaseKey() {
      keyHeld = false;
      if (lease?.verified && lease.win.isFocused()) manager.retainNativeFocus?.(lease.id);
      else stop("F released");
    },
    stop,
  };
}

module.exports = { createNativeWidgetFocus };
