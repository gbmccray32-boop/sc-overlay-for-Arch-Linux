import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createAssets } from './assets.mjs';

test('catalog PNGs and imports stay local and retain their searchable names', () => {
  const dir = mkdtempSync(join(tmpdir(), 'archverse-png-test-'));
  try {
    const assets = createAssets(dir);
    assert.ok(assets.list().some(({ category }) => category === 'industrial'));
    const png = readFileSync(new URL('./assets/industrial-button.png', import.meta.url));
    const asset = assets.add(png, 'Flight Switch.png');
    assert.equal(asset.label, 'flight switch');
    assert.deepEqual(createAssets(dir).read(asset.id), png);
    assert.equal(assets.add(png, 'Flight Switch.png').id, asset.id);
    assert.equal(assets.read('../private.txt'), null);
    assert.throws(() => assets.add(Buffer.from('not a PNG'), 'forged.png'), /Choose a PNG/);
  } finally {
    rmSync(dir, { recursive: true });
  }
});
