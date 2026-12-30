import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { openLayout, openPresets, createLayoutEditor } from './layout.mjs';

const engine = process.env.ARCHVERSE_TEST_LAYOUT_ENGINE;

test('loopback editor saves a validated Rust layout and preserves it across startup', { skip: !engine }, async () => {
  const root = mkdtempSync(join(tmpdir(), 'archverse-layout-test-'));
  const path = join(root, 'layout.json');
  const store = openLayout(engine, path);
  const port = 18446;
  const origin = 'http://127.0.0.1:' + port;
  const server = createLayoutEditor(store, port);
  const save = (layout, source = origin) => fetch(origin + '/api/layout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: source },
    body: JSON.stringify(layout),
  });
  try {
    await new Promise((resolve, reject) => server.once('error', reject).listen(port, '127.0.0.1', resolve));
    const page = await fetch(origin);
    assert.match(await page.text(), /Save to iPad/);
    const original = await (await fetch(origin + '/api/layout')).json();
    const layout = structuredClone(original);
    layout.panels.reverse();
    layout.panels[0].width = 'half';
    layout.panels[1].visible = false;
    assert.equal((await save(layout, 'https://outside.invalid')).status, 403);
    assert.equal((await save({ ...layout, panels: [] })).status, 422);
    assert.deepEqual(store.read(), original);
    assert.deepEqual(await (await save(layout)).json(), layout);
    assert.deepEqual(store.read(), layout);
    assert.deepEqual(openLayout(engine, path).read(), layout);
    assert.deepEqual(JSON.parse(readFileSync(path)), layout);
    assert.equal(statSync(path).mode & 0o777, 0o600);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    rmSync(root, { recursive: true, force: true });
  }
});

test('HUD migration preserves retired designs and isolates edits across restarts', { skip: !engine }, () => {
  const root = mkdtempSync(join(tmpdir(), 'archverse-presets-test-'));
  try {
    const file = join(root, 'layout.json');
    const original = openLayout(engine, file);
    const military = original.read();
    military.panels[1].visible = false;
    original.save(JSON.stringify(military));
    const legacy = openLayout(engine, join(root, 'civilian.json'));
    legacy.save(JSON.stringify(military));
    const retiredFlight = openLayout(engine, join(root, 'flying.json'));
    retiredFlight.save(JSON.stringify(military));
    const retiredFlightFile = readFileSync(join(root, 'flying.json'));
    const presets = openPresets(engine, root);
    assert.deepEqual(Object.keys(presets.presets()), ['foot', 'flight-mfd']);
    assert.throws(() => presets.read('flying'), /Unknown cockpit/);
    assert.deepEqual(readFileSync(join(root, 'flying.json')), retiredFlightFile);
    assert.equal(presets.presets().foot.name, 'On Foot MFD');
    const mfd = presets.read('flight-mfd');
    assert.equal(presets.presets()['flight-mfd'].name, 'Flight MFD');
    const shields = mfd.design.items.find((item) => item.instrument === 'shields');
    assert.ok(shields.w >= 60 && shields.h >= 50);
    assert.ok(mfd.design.items.every(({ instrument }) => !['speed', 'gear', 'master-mode'].includes(instrument)));
    assert.equal(mfd.design.items.some(item => item.target), false);
    assert.equal(mfd.design.items.find(item => item.id === 'contract').h,
      mfd.design.items.find(item => item.id === 'location').h);
    const collision = structuredClone(mfd);
    collision.design.items.push({ ...shields, id: 'instrument-shields-copy' });
    assert.throws(() => presets.save(JSON.stringify(collision), 'flight-mfd'), /only once/);
    assert.throws(() => presets.duplicate('flight-mfd', 'Duplicate shields', collision), /only once/);
    assert.deepEqual(openPresets(engine, root).read('flight-mfd'), mfd);
    const mfdFile = openLayout(engine, join(root, 'flight-mfd.json'));
    const old = structuredClone(mfd);
    old.design.items.find(item => item.id === 'location').h = 22;
    old.design.items.find(item => item.id === 'contract').h = 22;
    const oldButton = { label: 'Mission', action: 'focus', color: '#17332e', text: '#d9f4e8',
      image: null, x: 4, y: 87, w: 29, h: 10 };
    old.design.items.push(
      { ...oldButton, id: 'button-contract', target: 'contract' },
      { ...oldButton, id: 'button-navigation', target: 'location', x: 52 },
      { ...shields, id: 'instrument-shields-copy' },
    );
    mfdFile.save(JSON.stringify(old));
    const migrated = openPresets(engine, root).read('flight-mfd');
    assert.equal(migrated.design.items.filter(item => item.instrument === 'shields').length, 1);
    assert.equal(migrated.design.items.some(item => item.target), false);
    assert.equal(migrated.design.items.find(item => item.id === 'location').h, 34);
    assert.equal(migrated.design.items.find(item => item.id === 'contract').h, 34);
    assert.deepEqual(openLayout(engine, file).read(), military);
    assert.deepEqual(legacy.read(), military);
    assert.equal(presets.read('foot').design.items.filter((item) => item.instrument).length, 8);
    const legacyFoot = openLayout(engine, join(root, 'foot.json'));
    const priorFoot = legacyFoot.read();
    priorFoot.design.color = '#0b1b20';
    priorFoot.design.image = 'starfield';
    const mission = priorFoot.design.items.find(item => item.id === 'contract');
    mission.label = 'Tracked contract';
    mission.x = 2.5;
    mission.opacity = 60;
    legacyFoot.save(JSON.stringify(priorFoot));
    const footMfd = openPresets(engine, root).read('foot');
    assert.equal(footMfd.design.color, '#081511');
    assert.equal(footMfd.design.image, null);
    assert.deepEqual(footMfd.design.items.find(item => item.id === 'contract'),
      { ...mission, label: 'Mission brief' });

    assert.throws(() => presets.save(JSON.stringify({
      ...mfd,
      design: { ...mfd.design, items: mfd.design.items.map((item) =>
        item.instrument === 'shields' ? { ...item, instrument: 'trigger' } : item) },
    }), 'flight-mfd'));

    const foot = structuredClone(presets.read('foot'));
    foot.design.items[0].label = 'My flight plan';
    presets.save(JSON.stringify(foot), 'foot');
    const draft = structuredClone(foot);
    draft.design.items[0].opacity = 57;
    const custom = presets.duplicate('foot', 'Night Watch', draft);
    assert.equal(custom.layout.name, 'Night Watch');
    assert.equal(custom.layout.design.items[0].opacity, 57);
    assert.equal(presets.read('foot').design.items[0].opacity, undefined);
    assert.throws(() => presets.duplicate('foot', 'Flight MFD', draft), /already uses/);
    assert.throws(() => presets.duplicate('foot', 'night watch', draft), /already uses/);
    assert.throws(() => presets.duplicate('foot', 'Invalid opacity', {
      ...draft, design: { ...draft.design, items: draft.design.items.map((item) => ({ ...item, opacity: 101 })) },
    }));
    const restored = openPresets(engine, root);
    assert.deepEqual(restored.read('foot'), foot);
    assert.deepEqual(restored.read(custom.id), custom.layout);
    assert.throws(() => restored.read('industrial'));
    assert.throws(() => restored.read('../layout'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('loopback editor renames and deletes custom presets only, including across restart', { skip: !engine }, async () => {
  const root = mkdtempSync(join(tmpdir(), 'archverse-delete-test-'));
  const store = openPresets(engine, root);
  const builtIn = store.presets();
  const copy = store.duplicate('flight-mfd', 'Disposable cockpit', store.read('flight-mfd'));
  const port = 18447;
  const origin = 'http://127.0.0.1:' + port;
  const server = createLayoutEditor(store, port);
  const remove = (id, source = origin) => fetch(origin + '/api/presets?preset=' + encodeURIComponent(id), {
    method: 'DELETE', headers: { Origin: source },
  });
  const rename = (id, name, source = origin) => fetch(origin + '/api/presets?preset=' + encodeURIComponent(id), {
    method: 'PATCH', headers: { Origin: source, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  try {
    await new Promise((resolve, reject) => server.once('error', reject).listen(port, '127.0.0.1', resolve));
    assert.equal((await rename(copy.id, 'Flight deck', 'https://outside.invalid')).status, 403);
    assert.equal((await rename('flight-mfd', 'Flight deck')).status, 422);
    assert.equal((await rename(copy.id, 'FLIGHT MFD')).status, 422);
    assert.equal((await rename(copy.id, ' ')).status, 422);
    const renamed = { ...copy.layout, name: 'Flight deck' };
    const result = await rename(copy.id, ' Flight deck ');
    assert.equal(result.status, 200);
    assert.deepEqual(await result.json(), renamed);
    assert.deepEqual(openPresets(engine, root).presets(), { ...builtIn, [copy.id]: renamed });
    assert.equal((await remove(copy.id, 'https://outside.invalid')).status, 403);
    for (const id of Object.keys(builtIn)) assert.equal((await remove(id)).status, 403);
    assert.equal((await remove('../layout')).status, 403);
    assert.equal((await remove(copy.id)).status, 204);
    assert.equal((await remove(copy.id)).status, 404);
    assert.equal(existsSync(join(root, copy.id + '.json')), false);
    assert.deepEqual(await (await fetch(origin + '/api/presets')).json(), builtIn);
    assert.deepEqual(openPresets(engine, root).presets(), builtIn);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    rmSync(root, { recursive: true, force: true });
  }
});
