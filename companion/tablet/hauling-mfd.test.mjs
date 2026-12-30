import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { test } from 'node:test';
import { createHaulingMfd, validateHaulingOptions } from './hauling-mfd.mjs';

test('Hauling MFD passes route options to the desktop solver and saves known stop names', async t => {
  const received = [];
  let place = 'Site 1';
  const desktop = createServer(async (req, res) => {
    const parts = [];
    for await (const chunk of req) parts.push(chunk);
    const body = parts.length ? JSON.parse(Buffer.concat(parts)) : null;
    received.push([req.url, body]);
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/api/ships?names=1') {
      return res.end(JSON.stringify({ ships: [{ className: 'C2', displayName: 'Crusader C2', totalScu: 696 }] }));
    }
    if (req.url === '/api/hauling/place') {
      place = body.name;
      return res.end('{"ok":true}');
    }
    res.end(JSON.stringify({ ok: true, playerNodeId: 'private', contracts: [], trips: [],
      locationNames: { terminal: place },
      unnamedPlaces: [{ locationId: 'terminal', label: place, yours: place }], aboardScu: 32, onPadScu: 8 }));
  }).listen(0, '127.0.0.1');
  t.after(async () => { desktop.closeAllConnections(); await new Promise(resolve => desktop.close(resolve)); });
  await once(desktop, 'listening');
  const bridge = createHaulingMfd('http://127.0.0.1:' + desktop.address().port);
  assert.deepEqual(await bridge.catalog(), [{ id: 'C2', name: 'Crusader C2', capacity: 696 }]);
  const options = validateHaulingOptions({ objective: 'fewest-stops', ship: 'C2', startAt: 'terminal', pins: { mission: 32 } });
  const plan = await bridge.plan(options);
  assert.equal(plan.onPad, 8);
  assert.equal(plan.aboard, 32);
  assert.equal(plan.playerNodeId, undefined);
  assert.deepEqual(received.at(-1), ['/api/hauling/plan', options]);
  assert.equal(await bridge.rename({ id: 'invalid', name: 'Name' }), false);
  assert.equal(await bridge.rename({ id: 'terminal', name: 'Old Trade Terminal' }), true);
  assert.deepEqual(received.at(-1), ['/api/hauling/place', { locationId: 'terminal', name: 'Old Trade Terminal' }]);
  assert.equal((await bridge.plan(options)).locationNames.terminal, 'Old Trade Terminal');
  assert.equal(validateHaulingOptions({ url: 'http://other.invalid' }), null);
  assert.equal(validateHaulingOptions({ pins: JSON.parse('{"__proto__":20}') }), null);
});
