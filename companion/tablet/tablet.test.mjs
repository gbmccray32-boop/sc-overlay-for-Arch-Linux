import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { request } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import grpc from '@grpc/grpc-js';
import { createPairing, createTabletServer } from './server.mjs';
import { blueprintImageId, createBlueprintImageReader, matchMissionBrief } from './mission-brief.mjs';
import { openShipThemeMemory } from './ship-theme-memory.mjs';
import { projectFrame, sdkService, startTelemetry } from './telemetry.mjs';

const frame = {
  header: { sequence: '1' },
  actor: { state: {
    player_name: 'private player handle',
    location: { hierarchy: [{ display_name: 'Stanton' }, { display_name: 'Area18' }] },
    tracked_contract: { revision: 7, details: { title: 'Local Delivery', current_objective: { text: 'Deliver the crate' }, objectives_total: 2 } },
  } },
  vehicle: { state: { name: 'Aurora', health: 1, flight: { instruments: { speed: 0, hydrogen_fuel: 0.5 } } } },
};

test('projects approved fields and clears unavailable telemetry', () => {
  const first = projectFrame(frame);
  assert.deepEqual(first.location, ['Stanton', 'Area18']);
  assert.equal(first.contract.objective, 'Deliver the crate');
  assert.equal(first.ship.speed, 0);
  assert.equal(first.ship.quantum, null);
  assert.ok(!JSON.stringify(first).includes('private player handle'));
  const update = (revision) => ({ actor: { state: { tracked_contract: { revision } } } });
  assert.deepEqual(projectFrame(update(7), first).contract, first.contract);
  assert.equal(projectFrame(update(8), first).contract, null);
  assert.equal(projectFrame({}, first).ship, null);
  assert.deepEqual(projectFrame({}, first).location, []);
});

test('HUD projection keeps foot vitals and conditional flight readings separate', () => {
  const foot = projectFrame({ actor: {
    state: { locomotion: 'ACTOR_LOCOMOTION_STATE_ON_FOOT', location: { armistice_zone: true, jurisdiction: { display_name: 'UEE' } } },
    vitals: { health: { current: 40, max: 50 }, oxygen: { max: 100 }, thirst: { current: 1, max: 0 }, body_temperature: { current: 37.2 }, heart_rate: 74 },
    environment: { external_temperature: -8, breathable_atmosphere: false },
  } });
  assert.equal(foot.person.health, 0.8);
  assert.equal(foot.person.oxygen, 0);
  assert.equal(foot.person.hydration, null);
  assert.equal(foot.person.breathable, false);
  assert.equal(foot.person.externalTemperature, -8);
  assert.equal(foot.jurisdiction, 'UEE');
  assert.equal(foot.armistice, true);
  const flight = projectFrame({ actor: { state: { locomotion: 'ACTOR_LOCOMOTION_STATE_SEATED' }, vitals: {} },
    vehicle: { state: { type: 'VEHICLE_TYPE_SPACESHIP', flight: { instruments: { heading: 123, vertical_speed_indicator: -10 } },
      quantum_travel: { state: 'QUANTUM_TRAVEL_STATE_TRAVELING', destination: { display_name: 'Orison' }, eta_seconds: 4 },
    } },
  }, foot);
  assert.equal(flight.person, null);
  assert.equal(flight.ship.heading, null);
  for (const heading of [0, 123]) {
    const nearPlanet = projectFrame({ vehicle: { state: { flight: { instruments: { heading, altitude: 0 } } } } });
    assert.equal(nearPlanet.ship.heading, heading);
  }
  assert.equal(flight.ship.altitude, null);
  assert.equal(flight.ship.verticalSpeed, -10);
  assert.equal(flight.ship.quantumDestination, 'Orison');
  assert.equal(flight.ship.quantumEta, 4);
  assert.equal(projectFrame({}, flight).ship, null);
});

test('projects seated and EVA state and holds downed events until a reset', () => {
  const make = (state, events = []) => ({ actor: { state: { locomotion: 'ACTOR_LOCOMOTION_STATE_' + state } },
    events: { events: events.map(type => ({ type: 'GAME_EVENT_TYPE_ACTOR_' + type })) } });
  assert.equal(projectFrame(make('SEATED')).playerPose, 'seated');
  assert.equal(projectFrame(make('EVA')).playerPose, 'eva');
  const downed = projectFrame(make('ON_FOOT', ['DOWNED']));
  assert.equal(downed.playerPose, 'downed');
  assert.equal(projectFrame(make('ON_FOOT'), downed).playerPose, 'downed');
  assert.equal(projectFrame(make('ON_FOOT', ['DEAD']), downed).playerPose, null);
  assert.equal(projectFrame(make('SEATED', ['RESPAWN']), downed).playerPose, 'seated');
  assert.equal(projectFrame(make('EVA', ['SPAWN']), downed).playerPose, 'eva');
  assert.equal(projectFrame({}, downed).playerPose, null);
});

test('preserves CIG shield face order and missing values without inventing directions', () => {
  const project = (faces) => projectFrame({ vehicle: { state: { shields: { level: 0.55, faces } } } }).ship;
  assert.deepEqual(project([0.1, 0.2, 0.3, 0.4]).shieldFaces, [0.1, 0.2, 0.3, 0.4]);
  assert.deepEqual(project([0, 1]).shieldFaces, [0, 1]);
  assert.deepEqual(project([0.55]).shieldFaces, [0.55]);
  assert.deepEqual(project([0, NaN, 2, 1]).shieldFaces, [0, null, null, 1]);
  assert.equal(project([0.1, 0.2, 0.3]).shieldFaces, null);
  assert.equal(project(undefined).shields, 0.55);
});

test('ship manufacturer palettes follow official vehicle identity and clear when unavailable', () => {
  const theme = (state) => projectFrame({ vehicle: { state: { type: 'VEHICLE_TYPE_SPACESHIP', ...state } } }).ship.theme;
  assert.equal(theme({ manufacturer: 'Drake Interplanetary' }).id, 'drake');
  assert.equal(theme({ manufacturer: 'Roberts Space Industries' }).id, 'rsi');
  assert.equal(theme({ manufacturer: 'Localized name', class_name: 'orig_600i' }).id, 'origin');
  assert.equal(theme({ class_name: 'GLSN_Shiv' }).id, 'greys');
  assert.equal(theme({ manufacturer: 'Unknown', class_name: 'UNKNOWN_Drake' }), null);
  assert.equal(theme({ type: 'VEHICLE_TYPE_GROUND', class_name: 'RSI_Ursa' }), null);
});

test('last spaceship palette survives exit, ground vehicles and reopening the profile', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'archverse-ship-theme-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const memory = openShipThemeMemory(directory);
  const ship = (className, id, type = 'VEHICLE_TYPE_SPACESHIP') => ({ className, type, theme: id ? { id } : null });
  assert.equal(memory.read(), null);
  memory.observe(ship('DRAK_Vulture', 'drake'));
  memory.observe(null);
  memory.observe(ship('RSI_Ursa', 'rsi', 'VEHICLE_TYPE_GROUND'));
  memory.observe(ship('DRAK_Vulture'));
  assert.equal(memory.read().id, 'drake');
  const reopened = openShipThemeMemory(directory);
  assert.equal(reopened.read().id, 'drake');
  reopened.observe(ship('CRUS_Spirit_C1', 'crusader'));
  assert.equal(reopened.read().id, 'crusader');
  reopened.observe({ type: 'VEHICLE_TYPE_SPACESHIP' });
  assert.equal(reopened.read().id, 'crusader');
  reopened.observe(ship('UNKNOWN_Hull'));
  assert.equal(reopened.read(), null);
  assert.equal(openShipThemeMemory(directory).read(), null);
});

test('official actor, operator and vehicle enums classify only supported activities', () => {
  const actor = (state) => ({ actor: { state } });
  const foot = actor({ locomotion: 'ACTOR_LOCOMOTION_STATE_ON_FOOT' });
  const pilot = actor({ crew_role: 'ACTOR_CREW_ROLE_PILOT' });
  const ship = { vehicle: { state: { type: 'VEHICLE_TYPE_SPACESHIP' } } };
  assert.equal(projectFrame(foot).activity, 'foot');
  assert.equal(projectFrame({ ...pilot, ...ship }).activity, 'flight');
  assert.equal(projectFrame({ ...actor({ operator_mode: 'ACTOR_OPERATOR_MODE_MINING' }), ...ship }).activity, 'mining');
  const staleMovement = 'ACTOR_LOCOMOTION_STATE_ON_FOOT';
  for (const mode of ['MINING', 'SALVAGE']) {
    const resourceOperator = actor({ operator_mode: 'ACTOR_OPERATOR_MODE_' + mode, locomotion: staleMovement });
    const snapshot = projectFrame({ ...resourceOperator, ...ship });
    assert.equal(snapshot.activity, 'mining');
    assert.equal(snapshot.operations.operatorMode, 'ACTOR_OPERATOR_MODE_' + mode);
  }
  assert.equal(projectFrame({ ...actor({ ...pilot.actor.state, locomotion: staleMovement }), ...ship }).activity, 'flight');
  assert.equal(projectFrame(ship).activity, null);
  assert.equal(projectFrame({ ...pilot, vehicle: { state: { type: 'VEHICLE_TYPE_GROUND' } } }).activity, null);
  assert.equal(projectFrame(actor({ locomotion: 'ACTOR_LOCOMOTION_STATE_EVA' })).activity, null);
});

test('matches the tracked mission by identity or an unambiguous active title', () => {
  const local = { contractKey: 'Delivery_Stanton', title: 'Local Delivery', giver: 'Covalex',
    missions: [{ title: 'Local Delivery', contractKey: 'Delivery_Stanton' }] };
  assert.equal(matchMissionBrief({ id: 'delivery_stanton', title: 'Localized' }, local), local);
  assert.equal(matchMissionBrief({ id: 'unmapped', title: ' local delivery ', giver: 'Covalex' }, local), local);
  assert.equal(matchMissionBrief({ title: 'Local Delivery', giver: 'Red Wind' }, local), null);
  assert.equal(matchMissionBrief({ title: 'Different mission' }, local), null);
  assert.equal(matchMissionBrief({ title: 'Local Delivery' }, { ...local, completed: true }), null);
  assert.equal(matchMissionBrief({ title: 'Local Delivery' }, { ...local, missions: [...local.missions, { title: local.title, contractKey: 'another' }] }), null);
});

test('blueprint artwork stays on the approved sources and caches the fallback', async () => {
  const id = '0ad82298-7b51-479b-866b-5843dd271853';
  const path = '/mission-art/' + id;
  assert.equal(blueprintImageId(path), id);
  assert.equal(blueprintImageId(path + '?url=https://example.org/'), null);
  const requests = [];
  const reader = createBlueprintImageReader(async (input, options) => {
    const url = new URL(input);
    requests.push([url.origin, url.pathname, options.redirect]);
    if (url.pathname.startsWith('/api/')) return Response.redirect('https://unexpected.example/image.webp');
    if (url.origin === 'https://subliminal.gg') return Response.redirect('https://sc-armory-cdn.subliminal.gg/items/' + id + '/small.webp');
    return new Response(new Uint8Array([1, 2, 3]), { headers: { 'Content-Type': 'image/webp' } });
  });
  assert.equal(await reader('../other'), null);
  const image = await reader(id);
  assert.deepEqual(image?.bytes, Buffer.from([1, 2, 3]));
  assert.equal(await reader(id), image);
  assert.deepEqual(requests, [
    ['https://subliminal.gg', '/api/fab-img/' + id, 'manual'],
    ['https://subliminal.gg', '/sc/items/' + id + '.webp', 'manual'],
    ['https://sc-armory-cdn.subliminal.gg', '/items/' + id + '/small.webp', 'error'],
  ]);
});

test('HTTPS pairing gates all telemetry and rejects cross-origin requests', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'archverse-tablet-test-'));
  const key = join(directory, 'key.pem');
  const cert = join(directory, 'cert.pem');
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj',
    '/CN=localhost', '-addext', 'subjectAltName=IP:127.0.0.1', '-keyout', key, '-out', cert], { stdio: 'ignore' });
  const tls = { key: readFileSync(key), cert: readFileSync(cert) };
  const port = 18445;
  const initial = createPairing(directory);
  const setupKey = initial.code;
  let contract = projectFrame(frame).contract;
  let briefReads = 0;
  let trackerReads = 0;
  let frameNumber = 0;
  const streamClients = new Set();
  const missionArt = '/mission-art/0ad82298-7b51-479b-866b-5843dd271853';
  const open = (pairing) => createTabletServer({
    tls, host: '127.0.0.1', port, pairing, clientIp: '127.0.0.1',
    snapshot: () => ({ ...projectFrame(frame), contract, state: 'live', updated: Date.now() }),
    liveTelemetry: {
      frame: () => ({ state: 'live', updated: frameNumber }),
      settings: () => ({ presets: { foot: { name: 'On Foot MFD' } } }),
      subscribe: listener => {
        streamClients.add(listener);
        return () => streamClients.delete(listener);
      },
    },
    readMissionTracker: async () => {
      trackerReads++;
      return { state: 'ready', tracker: { title: 'Desktop mission' } };
    },
    readMissionArt: async () => ({ type: 'image/webp', bytes: Buffer.from([1, 2, 3]) }),
    readMissionBrief: async () => {
      briefReads++;
      return { state: 'matched', brief: { itemRewards: [{ name: 'Reward' }] } };
    },
  });
  let server = open(initial);
  const listen = () => new Promise((resolve, reject) => server.once('error', reject).listen(port, '127.0.0.1', resolve));
  async function close() {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
  const origin = 'https://127.0.0.1:' + port;
  function send(path, { method = 'GET', headers = {}, body } = {}) {
    return new Promise((resolve, reject) => {
      const req = request(origin + path, { method, headers, ca: tls.cert }, (res) => {
        res.setEncoding('utf8');
        let content = '';
        res.on('data', (chunk) => { content += chunk; });
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, content }));
      });
      req.on('error', reject);
      req.end(body);
    });
  }
  try {
    await listen();
    const panel = await send('/');
    assert.equal(panel.status, 200);
    assert.ok(panel.headers['content-security-policy'].includes("frame-ancestors 'none'"));
    assert.match(panel.content, /#cards\.designed:not\(\.focused\)\s*\{[^}]*overflow: hidden/);
    assert.doesNotMatch(panel.content, /#cards\.designed\s*\{[^}]*overflow:\s*hidden/);
    assert.equal((await send('/api/telemetry')).status, 401);
    assert.equal((await send('/api/telemetry/stream')).status, 401);
    assert.equal(streamClients.size, 0);
    assert.equal((await send('/api/mission-brief')).status, 401);
    assert.equal((await send('/api/mission-tracker')).status, 401);
    assert.equal((await send(missionArt)).status, 401);
    assert.equal(trackerReads, 0);
    assert.equal(briefReads, 0);
    assert.equal((await send('/images/starfield.png')).status, 401);
    assert.equal((await send('/api/config')).status, 404);
    const pair = (body, requestOrigin = origin) => send('/pair', {
      method: 'POST', headers: { origin: requestOrigin, 'content-type': 'text/plain' }, body,
    });
    assert.equal((await pair(setupKey, 'https://unrelated.invalid')).status, 403);
    assert.equal((await pair('wrong')).status, 401);
    const paired = await pair(setupKey);
    assert.equal(paired.status, 204);
    assert.match(paired.headers['set-cookie'][0], /Secure; HttpOnly; SameSite=Strict/);
    const cookie = paired.headers['set-cookie'][0].split(';')[0];
    const response = await send('/api/telemetry', { headers: { cookie } });
    assert.equal(response.status, 200);
    await new Promise((resolve, reject) => {
      let chunks = '';
      let sentFrames = false;
      const req = request(origin + '/api/telemetry/stream', {
        ca: tls.cert, headers: { cookie }, signal: AbortSignal.timeout(2000),
      }, res => {
        assert.equal(res.statusCode, 200);
        assert.match(res.headers['content-type'], /^text\/event-stream/);
        res.setEncoding('utf8');
        res.on('data', chunk => {
          chunks += chunk;
          if (!sentFrames && chunks.includes('"updated":0')) {
            sentFrames = true;
            for (frameNumber = 1; frameNumber <= 3; frameNumber++) {
              for (const client of streamClients) client();
            }
          }
          if (!chunks.includes('"updated":3')) return;
          assert.equal((chunks.match(/event: settings/g) ?? []).length, 1);
          assert.equal((chunks.match(/event: telemetry/g) ?? []).length, 4);
          res.destroy();
          resolve();
        });
      });
      req.on('error', reject);
      req.end();
    });
    assert.equal(briefReads, 0);
    const brief = await send('/api/mission-brief', { headers: { cookie } });
    assert.equal(JSON.parse(brief.content).brief.itemRewards[0].name, 'Reward');
    assert.equal(briefReads, 1);
    contract = null;
    assert.equal(JSON.parse((await send('/api/mission-brief', { headers: { cookie } })).content).state, 'untracked');
    const tracker = await send('/api/mission-tracker', { headers: { cookie } });
    assert.equal(tracker.status, 200);
    assert.equal(JSON.parse(tracker.content).tracker.title, 'Desktop mission');
    const artwork = await send(missionArt, { headers: { cookie } });
    assert.equal(artwork.status, 200);
    assert.equal(artwork.headers['content-type'], 'image/webp');
    assert.equal(trackerReads, 1);
    assert.equal(briefReads, 1);
    const asset = await send('/images/starfield.png', { headers: { cookie } });
    assert.equal(asset.status, 200);
    assert.equal(asset.headers['content-type'], 'image/png');
    assert.equal(JSON.parse(response.content).ship.name, 'Aurora');
    assert.ok(!response.content.includes('private player handle'));
    assert.equal((await pair(setupKey)).status, 401);
    await close();
    assert.equal(streamClients.size, 0);
    server = open(createPairing(directory));
    await listen();
    assert.equal((await send('/api/telemetry', { headers: { cookie } })).status, 200);
    assert.equal((await pair(setupKey)).status, 401);
  } finally {
    await close();
    rmSync(directory, { recursive: true });
  }
});

const sdk = process.env.ARCHVERSE_TEST_SDK;
test('streams official protobuf frames and stops on authentication rejection', { skip: !sdk }, async () => {
  const Service = sdkService(sdk);
  const fixture = new grpc.Server();
  let call;
  fixture.addService({ TelemetryStream: Service.service.TelemetryStream ?? Service.service.telemetryStream }, {
    TelemetryStream(stream) {
      if (stream.metadata.get('authorization')[0] !== 'Bearer fixture-passphrase') {
        stream.emit('error', Object.assign(new Error('Fixture denied'), { code: grpc.status.UNAUTHENTICATED }));
        return;
      }
      call = stream;
      call.write({
        ...frame,
        game: { state: 'GAME_STATE_IN_GAME' },
        actor: { state: { ...frame.actor.state, locomotion: 'ACTOR_LOCOMOTION_STATE_SEATED',
          crew_role: 'ACTOR_CREW_ROLE_PILOT', seat_name: 'Pilot' } },
        vehicle: { state: { ...frame.vehicle.state, type: 'VEHICLE_TYPE_SPACESHIP',
          class_name: 'RSI_Aurora', doors: { open_state: 'DOOR_OPEN_STATE_CLOSED' } } },
      });
    },
  });
  const port = await new Promise((resolve, reject) => fixture.bindAsync('127.0.0.1:0', grpc.ServerCredentials.createInsecure(),
    (error, port) => error ? reject(error) : resolve(port)));
  const reader = startTelemetry(Service, 'fixture-passphrase', '127.0.0.1:' + port);
  const denied = startTelemetry(Service, 'wrong', '127.0.0.1:' + port);
  async function waitFor(predicate) {
    for (let i = 0; i < 100; i++) {
      if (predicate()) return;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    assert.fail('Timed out waiting for telemetry state');
  }
  try {
    await waitFor(() => reader.snapshot().state === 'live' && denied.snapshot().state === 'credentials');
    assert.equal(reader.snapshot().contract.title, 'Local Delivery');
    assert.equal(reader.snapshot().ship.name, 'Aurora');
    assert.equal(reader.snapshot().shipTheme.id, 'rsi');
    const initial = reader.controlSnapshot();
    assert.ok(initial.context);
    assert.equal(initial.systems.doors, 'DOOR_OPEN_STATE_CLOSED');
    call.write({ header: { sequence: '2' }, game: { state: 'GAME_STATE_IN_GAME', menu_open: true } });
    await waitFor(() => reader.snapshot().ship === null && reader.snapshot().contract === null);
    assert.equal(reader.controlSnapshot().context, null);
    call.end();
    await waitFor(() => reader.snapshot().state === 'waiting');
    assert.equal(reader.snapshot().shipTheme.id, 'rsi');
  } finally {
    reader.close();
    denied.close();
    fixture.forceShutdown();
  }
});
