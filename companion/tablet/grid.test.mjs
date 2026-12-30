import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitGrid, snapGeometry } from './grid.mjs';

test('moves to grid intersections and resizes against grid edges', () => {
  const item = { x: 3, y: 4, w: 47, h: 24 };
  assert.deepEqual(snapGeometry(item, { x: 98, y: 22 }, true), { x: 50, y: 20 });
  assert.deepEqual(snapGeometry(item, { w: 47, h: 24 }, false), { w: 47, h: 26 });
  assert.deepEqual(snapGeometry({ x: 90, y: 92 }, { w: 1, h: 1 }, false), { w: 10, h: 8 });
});

test('automatically packs crowded items in bounds with no overlaps', () => {
  const items = Array.from({ length: 15 }, (_, i) => ({ id: String(i), x: 0, y: 0, w: 85, h: 40 }));
  const fitted = fitGrid(items);
  assert.ok(fitted.reduced);
  assert.equal(fitted.boxes.size, 15);
  const boxes = [...fitted.boxes.values()];
  for (const [i, a] of boxes.entries()) {
    assert.ok(Object.values(a).every((value) => value % 5 === 0));
    assert.ok(a.w >= 10 && a.h >= 10 && a.x >= 0 && a.y >= 0 && a.x + a.w <= 100 && a.y + a.h <= 100);
    for (const b of boxes.slice(i + 1)) {
      assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);
    }
  }
  assert.deepEqual(items[0], { id: '0', x: 0, y: 0, w: 85, h: 40 });
});
