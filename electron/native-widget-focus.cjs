"use strict";

const VERIFY_MS = 450;
const BOUNDARY_MISS_MS = 120;
const POLL_MS = 40;

// Only arrange mode can transfer focus. Each F hold may attempt one transfer.
function createNativeWidgetFocus({ manager, pointer, capturePrevious, ownsFocus, restorePrevious, onLost, logger = console }) {
  let timer = null;
  let lease = null;
  let attempted = false;

  function release(reason) {
    const current = lease;
    lease = null;
    if (!current) return;
    const { id, win } = current;
    const restore = !win.isDestroyed() && ownsFocus(win);
    if (!win.isDestroyed()) win.setFocusable(false);
    if (restore) restorePrevious();
    logger.log(`[widget-focus] ${id} released: ${reason}; restore=${restore}`);
  }

  function tick() {
    if (!manager.arrangeMode) { stop("arrange ended"); return; }
    const point = pointer();
    const now = Date.now();
    if (!lease) {
      if (attempted || !point) return;
      const id = manager.arrangeFocusTarget(point);
      if (!id) return;
      attempted = true;
      const win = manager.get(id);
      if (!win || win.isDestroyed() || !capturePrevious()) {
        logger.log(`[widget-focus] ${id} skipped: previous window could not be verified`);
        return;
      }
      lease = { id, win, deadline: now + VERIFY_MS, missSince: null, verified: false };
      win.setFocusable(true);
      win.moveTop();
      win.focus();
      logger.log(`[widget-focus] ${id} requested at ${point.x},${point.y}`);
      return;
    }

    const { id, win } = lease;
    if (win.isDestroyed() || !manager.state(id).requestedVisible) { lost("widget hidden"); return; }
    if (!lease.verified) {
      if (win.isFocused()) {
        lease.verified = true;
        logger.log(`[widget-focus] ${id} verified`);
      } else if (now >= lease.deadline) {
        lost("compositor did not grant focus");
      }
      return;
    }
    if (!win.isFocused()) { lost("focus changed externally"); return; }
    if (manager.drag?.id === id || manager.resize?.id === id || (point && manager.containsPoint(id, point))) {
      lease.missSince = null;
    } else {
      lease.missSince ??= now;
      if (now - lease.missSince >= BOUNDARY_MISS_MS) lost("pointer left widget");
    }
  }

  function stop(reason) {
    if (timer !== null) clearInterval(timer);
    timer = null;
    release(reason);
  }

  function lost(reason) {
    stop(reason);
    onLost();
  }

  return {
    start() {
      if (timer !== null || !manager.arrangeMode) return;
      attempted = false;
      timer = setInterval(tick, POLL_MS);
      timer.unref?.();
      tick();
    },
    stop,
  };
}

module.exports = { createNativeWidgetFocus };
