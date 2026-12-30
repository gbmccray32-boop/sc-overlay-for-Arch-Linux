import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { request } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { test } from 'node:test';
import { createPairing, createTabletServer } from './server.mjs';
import { createShipControls } from './ship-controls.mjs';

test('iPad3 restricts ship commands to paired, same-origin taps using the current seat', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'ship-controls-'));
  const key = join(dir, 'key.pem');
  const cert = join(dir, 'cert.pem');
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj',
    '/CN=localhost', '-addext', 'subjectAltName=IP:127.0.0.1', '-keyout', key, '-out', cert], { stdio: 'ignore' });
  const tls = { key: readFileSync(key), cert: readFileSync(cert) };
  const pairing = createPairing();
  let now = 100000;
  let seat = 'first-seat';
  let updated = now;
  const sent = [];
  const controls = createShipControls(() => ({ state: 'live', updated, context: seat }), {
    list: async () => [{ action_name: 'v_open_all_doors' }, { action_name: 'v_self_destruct' }],
    trigger: async (id) => { sent.push(id); return { status: 'TRIGGER_GAME_ACTION_STATUS_OK' }; },
  }, () => now);
  const port = 18448;
  const server = createTabletServer({ tls, host: '127.0.0.1', port, clientIp: '127.0.0.1', pairing, shipControls: controls }).listen(port, '127.0.0.1');
  t.after(async () => {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    rmSync(dir, { recursive: true, force: true });
  });
  await once(server, 'listening');
  const origin = 'https://127.0.0.1:' + port;
  const send = (path, { method = 'GET', body, headers } = {}) => new Promise((resolve, reject) => {
    const req = request(origin + path, { ca: tls.cert, method, headers }, async res => {
      let response = '';
      for await (const chunk of res) response += chunk;
      resolve({ status: res.statusCode, headers: res.headers, response });
    });
    req.on('error', reject);
    req.end(body);
  });
  const command = (id, context, headers = {}) => send('/api/ship-command', {
    method: 'POST', headers: { origin, 'content-type': 'application/json', ...headers },
    body: JSON.stringify({ id, context }),
  });
  assert.equal((await send('/api/ship-controls')).status, 401);
  assert.equal((await command('v_open_all_doors', seat)).status, 401);
  const pair = await send('/pair', { method: 'POST', headers: { origin, 'content-type': 'text/plain' }, body: pairing.code });
  assert.equal(pair.status, 204);
  const cookie = pair.headers['set-cookie'][0].split(';')[0];
  assert.match(cookie, /^archverse_ipad3=/);
  const catalog = await send('/api/ship-controls', { headers: { cookie } });
  assert.deepEqual(JSON.parse(catalog.response).actions.map(action => action.id), ['v_open_all_doors']);
  assert.equal((await command('v_open_all_doors', seat, { cookie, origin: 'https://unrelated.invalid' })).status, 403);
  assert.equal((await command('v_self_destruct', seat, { cookie })).status, 400);
  assert.equal((await command('v_close_all_doors', seat, { cookie })).status, 409);
  assert.equal((await command('v_open_all_doors', 'different-seat', { cookie })).status, 409);
  assert.equal((await command('v_open_all_doors', seat, { cookie })).status, 200);
  assert.equal((await command('v_open_all_doors', seat, { cookie })).status, 429);
  assert.deepEqual(sent, ['v_open_all_doors']);
  now += 2000;
  assert.equal((await command('v_open_all_doors', seat, { cookie })).status, 409);
  updated = now;
  seat = null;
  assert.equal((await command('v_open_all_doors', 'first-seat', { cookie })).status, 409);
  assert.deepEqual(sent, ['v_open_all_doors']);
});
