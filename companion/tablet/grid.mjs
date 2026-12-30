const STEP = 5;
const CELLS = 100 / STEP;
const snap = (n) => STEP * Math.round(n / STEP);
const floor = (n) => STEP * Math.floor(n / STEP);
const ceil = (n) => STEP * Math.ceil(n / STEP);
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

export function snapGeometry(item, proposed, move, minimum = { w: 10, h: 8 }) {
  if (move) {
    return {
      x: clamp(snap(proposed.x), 0, floor(100 - item.w)),
      y: clamp(snap(proposed.y), 0, floor(100 - item.h)),
    };
  }
  return {
    w: clamp(snap(item.x + proposed.w), Math.min(100, ceil(item.x + minimum.w)), 100) - item.x,
    h: clamp(snap(item.y + proposed.h), Math.min(100, ceil(item.y + minimum.h)), 100) - item.y,
  };
}

function pack(items, scale) {
  const occupied = new Uint8Array(CELLS * CELLS);
  const placed = new Map();
  function free(x, y, w, h) {
    for (let row = y; row < y + h; row++) {
      for (let col = x; col < x + w; col++) if (occupied[row * CELLS + col]) return false;
    }
    return true;
  }
  for (const item of items) {
    const minW = item.minimum ? Math.max(2, Math.ceil(item.minimum.w / STEP)) : 2;
    const minH = item.minimum ? Math.max(2, Math.ceil(item.minimum.h / STEP)) : 2;
    if (minW > CELLS || minH > CELLS) return null;
    const w = clamp(Math.round(item.w * scale / STEP), minW, CELLS);
    const h = clamp(Math.round(item.h * scale / STEP), minH, CELLS);
    const desiredX = item.x / STEP;
    const desiredY = item.y / STEP;
    let best;
    let distance = Infinity;
    for (let y = 0; y <= CELLS - h; y++) {
      for (let x = 0; x <= CELLS - w; x++) {
        const candidate = (desiredX - x) ** 2 + (desiredY - y) ** 2;
        if (candidate >= distance || !free(x, y, w, h)) continue;
        best = { x, y };
        distance = candidate;
      }
    }
    if (!best) return null;
    for (let row = best.y; row < best.y + h; row++) {
      occupied.fill(1, row * CELLS + best.x, row * CELLS + best.x + w);
    }
    placed.set(item.id, { x: best.x * STEP, y: best.y * STEP, w: w * STEP, h: h * STEP });
  }
  return placed;
}

export function fitGrid(items) {
  const byArea = [...items].sort((a, b) => b.w * b.h - a.w * a.h);
  for (let percent = 100; percent >= 0; percent -= 5) {
    const boxes = pack(byArea, percent / 100);
    if (boxes) return { boxes, reduced: percent < 100 };
  }
  return null;
}
