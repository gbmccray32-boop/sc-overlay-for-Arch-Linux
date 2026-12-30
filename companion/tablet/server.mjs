import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFileSync, fstatSync, openSync, closeSync, writeFileSync, unlinkSync, mkdirSync } from 'node:fs';
import { createServer } from 'node:https';
import { join } from 'node:path';
import { isIPv4 } from 'node:net';
import { pathToFileURL } from 'node:url';
import { createOreAudio, startHiddenOreCallouts } from './ore-audio.mjs';
import { createHaulingMfd, validateHaulingOptions } from './hauling-mfd.mjs';
import { haulingPage, haulingStatic } from './hauling-page.mjs';
import { createResourceScanner } from './resource-scanner.mjs';
import { createShipControls, openShipActionRpc } from './ship-controls.mjs';
import { shipControlsPage, shipControlsStatic } from './ship-controls-page.mjs';
import { resourcePage, resourceStatic } from './resource-page.mjs';
import { sdkService, startTelemetry } from './telemetry.mjs';
import { openArmorLibrary } from './armor-library.mjs';
import { openTabletPreferences } from './tablet-preferences.mjs';
import { createLayoutEditor, openPresets } from './layout.mjs';
import { createAssets } from './assets.mjs';
import { tabletPage, tabletStatic, tabletShipAsset } from './tablet-page.mjs';
import { blueprintImageId, createBlueprintImageReader, createMissionBriefReader, createMissionTrackerReader } from './mission-brief.mjs';
import { localArilFile, localArilOutfitFlags, openLocalAril, openOutfit, playerModel, playerViewer } from './outfit.mjs';
import { openShipModels } from './ship-models.mjs';
import { openShipThemeMemory } from './ship-theme-memory.mjs';
import { shipSchematic } from './ship-schematics.mjs';
import { openShipTurntables, shipKey } from './ship-turntables.mjs';

const readBlueprintImage = createBlueprintImageReader();
const digest = (value) => createHash('sha256').update(value).digest('hex');

export function createPairing(stateDir) {
  const file = (name) => stateDir ? join(stateDir, name) : null;
  function load(name) {
    if (!file(name)) return null;
    try {
      return readPassphrase(file(name));
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      throw error;
    }
  }
  let sessionHash = load('paired-session');
  if (sessionHash && !/^[a-f0-9]{64}$/.test(sessionHash)) throw new Error('Invalid saved tablet pairing.');
  let code = sessionHash ? null : load('pairing-key');
  if (!sessionHash && !code) {
    code = randomBytes(18).toString('base64url');
    if (stateDir) writeFileSync(file('pairing-key'), code, { mode: 0o600, flag: 'wx' });
  }
  return {
    get code() { return code; },
    matches(token) {
      if (!sessionHash || !token) return false;
      return timingSafeEqual(Buffer.from(sessionHash, 'utf8'), Buffer.from(digest(token), 'utf8'));
    },
    accept(body) {
      if (!code) return null;
      const expected = Buffer.from(code);
      if (body.length !== expected.length || !timingSafeEqual(body, expected)) return null;
      const token = randomBytes(32).toString('base64url');
      const hash = digest(token);
      if (stateDir) writeFileSync(file('paired-session'), hash, { mode: 0o600, flag: 'wx' });
      sessionHash = hash;
      code = null;
      if (stateDir) {
        try { unlinkSync(file('pairing-key')); }
        catch (error) { console.error('Could not remove the consumed pairing key:', error.code); }
      }
      return token;
    },
  };
}

function serveTelemetryEvents(res, liveTelemetry) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform' });
  res.flushHeaders();
  let previousSettings;
  function sendFrame() {
    if (res.destroyed || res.writableNeedDrain) return;
    res.write('event: telemetry\ndata: ' + JSON.stringify(liveTelemetry.frame()) + '\n\n');
  }
  function syncSettings() {
    if (res.destroyed || res.writableNeedDrain) return;
    const settings = JSON.stringify(liveTelemetry.settings());
    if (settings !== previousSettings) {
      previousSettings = settings;
      res.write('event: settings\ndata: ' + settings + '\n\n');
    }
    sendFrame();
  }
  const unsubscribe = liveTelemetry.subscribe(sendFrame);
  const timer = setInterval(syncSettings, 1000);
  res.on('drain', syncSettings);
  res.once('close', () => {
    clearInterval(timer);
    unsubscribe();
  });
  syncSettings();
}

export function createTabletServer({ tls, host, port, snapshot, liveTelemetry, pairing = createPairing(), clientIp, assets = createAssets(), turntables = openShipTurntables(), shipModels = null, aril = null, armorLibrary = null, readMissionBrief = createMissionBriefReader(), readMissionTracker = createMissionTrackerReader(), readMissionArt = readBlueprintImage, resourceScanner = null, oreAudio = createOreAudio(), shipControls = null, haulingMfd = resourceScanner ? createHaulingMfd() : null }) {
  const origin = 'https://' + host + ':' + port;
  const nonce = randomBytes(24).toString('base64url');
  return createServer({ ...tls, minVersion: 'TLSv1.2', requestTimeout: 10000, headersTimeout: 5000 }, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'nonce-" + nonce + "'; script-src 'self'; connect-src 'self' blob:; img-src 'self' blob:; font-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    function send(status, type, body = '') {
      res.writeHead(status, { 'Content-Type': type });
      res.end(body);
    }
    if (req.headers.host !== host + ':' + port) return send(421, 'text/plain');
    if (clientIp && req.socket.remoteAddress !== clientIp) return send(403, 'text/plain');
    const prefix = shipControls ? 'archverse_ipad3=' : resourceScanner ? 'archverse_ipad4=' : 'archverse_tablet=';
    const cookie = req.headers.cookie?.split(';').map((part) => part.trim()).find((part) => part.startsWith(prefix));
    const paired = pairing.matches(cookie?.slice(prefix.length));
    if (shipControls && req.url !== '/pair') {
      const json = (status, value = {}) => send(status, 'application/json', JSON.stringify(value));
      if (req.method === 'GET') {
        if (req.url === '/') return send(200, 'text/html; charset=utf-8', shipControlsPage(nonce));
        const asset = shipControlsStatic(req.url);
        if (asset) return send(200, asset.type, asset.bytes);
        if (req.url === '/api/ship-controls') {
          if (!paired) return json(401);
          void shipControls.read().then(value => json(200, value)).catch(() => json(503));
          return;
        }
      }
      if (req.method === 'POST' && req.url === '/api/ship-command') {
        if (!paired) return json(401);
        if (req.headers.origin !== origin || req.headers['content-type'] !== 'application/json') return json(403);
        let body = Buffer.alloc(0);
        req.on('error', () => {});
        req.on('data', chunk => {
          if (body.length + chunk.length > 1024) return req.destroy();
          body = Buffer.concat([body, chunk]);
        });
        req.on('end', () => {
          let input;
          try { input = JSON.parse(body.toString('utf8')); } catch { return json(400); }
          void shipControls.invoke(input).then(({ status, message }) => json(status, { message }))
            .catch(() => json(503, { message: 'Command unavailable.' }));
        });
        return;
      }
      return send(404, 'text/plain');
    }
    if (resourceScanner && req.url !== '/pair') {
      const json = (status, value = {}) => send(status, 'application/json', JSON.stringify(value));
      if (req.method === 'GET') {
        if (req.url === '/') return send(200, 'text/html; charset=utf-8', resourcePage(nonce));
        if (haulingMfd && req.url === '/hauling') return send(200, 'text/html; charset=utf-8', haulingPage(nonce));
        if (haulingMfd && req.url === '/api/hauling/catalog') {
          if (!paired) return json(401);
          void haulingMfd.catalog().then(ships => json(200, { ships })).catch(() => json(503));
          return;
        }
        const asset = resourceStatic(req.url) ?? (haulingMfd && haulingStatic(req.url));
        if (asset) return send(200, asset.type, asset.bytes);
        if (req.url === '/api/telemetry') return paired ? json(200, snapshot()) : json(401);
        const audioName = /^\/ore-audio\/([a-z0-9_]{1,90})\.mp3$/.exec(req.url)?.[1];
        if (audioName) {
          if (!paired) return send(401, 'text/plain');
          void Promise.resolve(oreAudio(audioName)).then(bytes => {
            if (bytes) send(200, 'audio/mpeg', bytes);
            else send(404, 'text/plain');
          }).catch(() => send(503, 'text/plain'));
          return;
        }
        if (req.url === '/api/scanner') {
          if (!paired) return json(401);
          void resourceScanner.read().then(view => json(200, view)).catch(() => json(503));
          return;
        }
      }
      if (haulingMfd && req.method === 'POST' && ['/api/hauling/plan', '/api/hauling/place'].includes(req.url)) {
        if (!paired) return json(401);
        if (req.headers.origin !== origin || req.headers['content-type'] !== 'application/json') return json(403);
        let body = Buffer.alloc(0);
        req.on('error', () => {});
        req.on('data', chunk => {
          if (body.length + chunk.length > 32768) return req.destroy();
          body = Buffer.concat([body, chunk]);
        });
        req.on('end', () => {
          let input;
          try { input = JSON.parse(body.toString('utf8')); } catch { return json(400); }
          if (req.url === '/api/hauling/place') {
            void haulingMfd.rename(input).then(ok => json(ok ? 200 : 409, { ok })).catch(() => json(503));
            return;
          }
          const options = validateHaulingOptions(input);
          if (!options) return json(400);
          void haulingMfd.plan(options).then(plan => json(200, { plan, theme: snapshot().shipTheme }))
            .catch(() => json(503));
        });
        return;
      }
      if (req.method === 'POST' && req.url === '/api/scanner/target') {
        if (!paired) return json(401);
        if (req.headers.origin !== origin || req.headers['content-type'] !== 'application/json') return json(403);
        let body = '';
        let size = 0;
        req.setEncoding('utf8');
        req.on('error', () => {});
        req.on('data', chunk => {
          size += Buffer.byteLength(chunk);
          if (size > 1024) return req.destroy();
          body += chunk;
        });
        req.on('end', () => {
          let target;
          try { target = JSON.parse(body); } catch { return json(400); }
          void resourceScanner.setTarget(target?.name, target?.on)
            .then(ok => json(ok ? 200 : 400, { ok })).catch(() => json(503));
        });
        return;
      }
      return send(404, 'text/plain');
    }
    if (req.method === 'GET') {
      if (req.url === '/') return send(200, 'text/html; charset=utf-8', tabletPage(nonce));
      const asset = tabletStatic(req.url);
      if (asset) return send(200, asset.type, asset.bytes);
      const shipAsset = tabletShipAsset(req.url, turntables, shipModels);
      if (shipAsset) {
        if (!paired) return send(401, 'text/plain');
        void Promise.resolve(shipAsset.read()).then(bytes => bytes ? send(200, shipAsset.type, bytes) : send(404, 'text/plain'));
        return;
      }
    }
    if (req.method === 'GET' && req.url === '/player.js') return send(200, 'text/javascript; charset=utf-8', playerViewer);
    if (req.method === 'GET' && req.url === '/player.glb') {
      return paired ? send(200, 'model/gltf-binary', playerModel) : send(401, 'text/plain');
    }
    if (req.method === 'GET' && req.url === '/player-models/aril-viewer.js' && armorLibrary) {
      return paired ? send(200, 'text/javascript; charset=utf-8', armorLibrary.viewer) : send(401, 'text/plain');
    }
    if (req.method === 'GET' && req.url.startsWith('/player-models/library/')) {
      if (!paired) return send(401, 'text/plain');
      const model = armorLibrary?.file(req.url);
      if (!model) return send(404, 'text/plain');
      void model.then((bytes) => bytes ? send(200, 'model/gltf-binary', bytes) : send(404, 'text/plain'));
      return;
    }
    const arilFile = req.method === 'GET' && localArilFile(req.url, aril);
    if (arilFile) {
      if (!paired) return send(401, 'text/plain');
      return arilFile.bytes ? send(200, arilFile.type, arilFile.bytes) : send(404, 'text/plain');
    }
    const image = /^\/images\/([a-z0-9-]+)\.png$/.exec(req.url);
    if (req.method === 'GET' && image) {
      if (!paired) return send(401, 'text/plain');
      const png = assets.read(image[1]);
      return png ? send(200, 'image/png', png) : send(404, 'text/plain');
    }
    if (req.method === 'GET' && req.url === '/api/telemetry') {
      return paired ? send(200, 'application/json', JSON.stringify(snapshot())) : send(401, 'application/json', '{}');
    }
    if (req.method === 'GET' && req.url === '/api/telemetry/stream' && liveTelemetry) {
      if (!paired) return send(401, 'application/json', '{}');
      return serveTelemetryEvents(res, liveTelemetry);
    }
    const missionArt = req.method === 'GET' && blueprintImageId(req.url);
    if (missionArt) {
      if (!paired) return send(401, 'text/plain');
      void readMissionArt(missionArt).then(asset => asset
        ? send(200, asset.type, asset.bytes) : send(404, 'text/plain'))
        .catch(() => send(503, 'text/plain'));
      return;
    }
    if (req.method === 'GET' && req.url === '/api/mission-tracker') {
      if (!paired) return send(401, 'application/json', '{}');
      void readMissionTracker().then(result => {
        send(200, 'application/json', JSON.stringify(result));
      }).catch(() => send(503, 'application/json', '{}'));
      return;
    }
    if (req.method === 'GET' && req.url === '/api/mission-brief') {
      if (!paired) return send(401, 'application/json', '{}');
      const tracked = () => {
        const data = snapshot();
        return data.state === 'live' && Date.now() - data.updated < 8500 ? data.contract : null;
      };
      const initial = tracked();
      if (!initial?.title) return send(200, 'application/json', '{"state":"untracked"}');
      const identity = ({ id, title, giver }) => JSON.stringify([id, title, giver]);
      void readMissionBrief(initial).then((result) => {
        const current = tracked();
        if (!current || identity(current) !== identity(initial)) return send(409, 'application/json', '{}');
        send(200, 'application/json', JSON.stringify({ ...result, identity: identity(initial) }));
      }).catch(() => send(503, 'application/json', '{}'));
      return;
    }
    if (req.method === 'POST' && req.url === '/pair') {
      if (req.headers.origin !== origin || req.headers['content-type'] !== 'text/plain') return send(403, 'text/plain');
      let body = Buffer.alloc(0);
      req.on('error', () => {});
      req.on('data', (chunk) => {
        if (body.length + chunk.length > 128) return req.destroy();
        body = Buffer.concat([body, chunk]);
      });
      req.on('end', () => {
        let token;
        try {
          token = pairing.accept(body);
        } catch (error) {
          console.error('Tablet pairing could not be saved:', error.code ?? 'storage error');
          return send(500, 'text/plain');
        }
        if (!token) return send(401, 'text/plain');
        res.setHeader('Set-Cookie', prefix + token + '; Path=/; Max-Age=31536000; Secure; HttpOnly; SameSite=Strict');
        send(204, 'text/plain');
      });
      return;
    }
    send(404, 'text/plain');
  });
}

function readPassphrase(file) {
  const fd = openSync(file, 'r');
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.uid !== process.getuid() || (stat.mode & 0o077) || stat.size > 130) {
      throw new Error('Use a small passphrase file owned by you with mode 600.');
    }
    const passphrase = readFileSync(fd, 'utf8').replace(/\r?\n$/, '');
    if (!/^[ -~]{1,128}$/.test(passphrase)) throw new Error('Invalid telemetry passphrase file.');
    return passphrase;
  } finally {
    closeSync(fd);
  }
}

function readWireframeSpecs(stateDir) {
  if (!stateDir) return {};
  try {
    const specs = JSON.parse(readFileSync(join(stateDir, 'flight-wireframe-specs.json'), 'utf8'));
    return specs && typeof specs === 'object' && !Array.isArray(specs) ? specs : {};
  } catch (error) {
    if (error.code !== 'ENOENT') console.error('Could not read the local wireframe specifications.');
    return {};
  }
}

export function withShipDisplay(snapshot, specs, turntables, shipModels) {
  if (!snapshot.ship) return snapshot;
  const { ship } = snapshot;
  const schematic = shipSchematic(ship);
  const dims = schematic?.id === 'c1spirit' ? schematic.size
    : specs[shipKey(ship.className)] ?? specs[shipKey(ship.name)] ?? schematic?.size;
  const turntable = turntables.lookup(ship) ?? (schematic && turntables.lookup({ name: schematic.id }));
  const sized = ['length', 'width', 'height'].every((axis) => Number.isFinite(dims?.[axis]) && dims[axis] > 0);
  const isSpaceship = ship.type === 'VEHICLE_TYPE_SPACESHIP';
  const exact = isSpaceship && shipModels?.lookup(ship, schematic);
  const reference = !exact && isSpaceship && turntable?.reference;
  const model = exact || (reference && shipModels?.lookup({ name: reference }));
  if (!sized && !turntable && !schematic && !model) return snapshot;
  const display = { ...ship };
  if (model) {
    display.showroomModelId = model;
    const fleetYardsSlug = shipModels.fleetYardsSlug?.(model);
    if (fleetYardsSlug) display.fleetYardsSlug = fleetYardsSlug;
    if (reference) display.showroomModelReference = reference;
  }
  if (schematic) display.schematic = { id: schematic.id, style: schematic.style };
  if (sized) {
    const { length, width, height } = dims;
    display.wireframeSize = { length, width, height };
  }
  if (turntable) {
    display.turntableId = turntable.id;
    if (turntable.reference) display.turntableReference = turntable.reference;
    if (turntable.source) display.turntableSource = turntable.source;
  }
  return { ...snapshot, ship: display };
}

function main() {
  const [host, cert, key, sdkDirectory, passphraseFile] = process.argv.slice(2);
  if (!host || !cert || !key || !sdkDirectory || !passphraseFile || !isIPv4(host) ||
      !/^(127\.|10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(host)) {
    throw new Error('Usage: npm start -- <private IPv4> <TLS cert> <TLS key> <official SDK proto root> <passphrase file>');
  }
  const port = 8445;
  const tls = { cert: readFileSync(cert), key: readFileSync(key) };
  const stateDir = process.env.ARCHVERSE_TABLET_STATE_DIR;
  const clientIp = process.env.ARCHVERSE_TABLET_CLIENT_IP;
  if (clientIp && !isIPv4(clientIp)) throw new Error('Invalid allowed tablet IPv4 address.');
  const resourceIp = process.env.ARCHVERSE_TABLET_RESOURCE_CLIENT_IP;
  if (resourceIp && (!isIPv4(resourceIp) || !stateDir || resourceIp === host || resourceIp === clientIp)) {
    throw new Error('iPad4 needs a separate IPv4 address and a private tablet state directory.');
  }
  const shipControlIp = process.env.ARCHVERSE_TABLET_SHIP_CONTROL_CLIENT_IP;
  if (shipControlIp && (!isIPv4(shipControlIp) || !stateDir || [host, clientIp, resourceIp].includes(shipControlIp))) {
    throw new Error('iPad3 needs a separate IPv4 address and a private tablet state directory.');
  }
  const shipControlState = shipControlIp ? join(stateDir, 'ipad3') : null;
  if (shipControlState) mkdirSync(shipControlState, { recursive: true, mode: 0o700 });
  const shipControlPairing = shipControlState ? createPairing(shipControlState) : null;
  const pairing = createPairing(stateDir);
  const resourceState = resourceIp ? join(stateDir, 'ipad4') : null;
  if (resourceState) mkdirSync(resourceState, { recursive: true, mode: 0o700 });
  const resourcePairing = resourceState ? createPairing(resourceState) : null;
  const resourceScanner = resourcePairing ? createResourceScanner() : null;
  const audioOverlayState = process.env.ARCHVERSE_TABLET_ORE_AUDIO_OVERLAY_STATE;
  const layout = process.env.ARCHVERSE_TABLET_LAYOUT_ENGINE && stateDir
    ? openPresets(process.env.ARCHVERSE_TABLET_LAYOUT_ENGINE, stateDir) : null;
  const wireframeSpecs = readWireframeSpecs(stateDir);
  const turntables = openShipTurntables(clientIp ? stateDir : null);
  const shipModels = openShipModels(clientIp ? stateDir : null);
  const assets = createAssets(stateDir);
  const outfit = openOutfit(stateDir);
  const aril = openLocalAril(clientIp ? stateDir : null);
  const armorLibrary = layout ? openArmorLibrary(stateDir) : null;
  const tabletPreferences = openTabletPreferences(stateDir, id => armorLibrary?.has(id));
  const Service = sdkService(sdkDirectory);
  const passphrase = readPassphrase(passphraseFile);
  const telemetry = startTelemetry(Service, passphrase, undefined, openShipThemeMemory(stateDir));
  const shipRpc = shipControlPairing ? openShipActionRpc(Service, passphrase) : null;
  const liveFrame = () => withShipDisplay(telemetry.snapshot(), wireframeSpecs, turntables, shipModels);
  const profileSettings = () => ({
    outfit: { ...outfit.read(), ...localArilOutfitFlags(aril) },
    armorSets: armorLibrary?.list(), tabletPreferences: tabletPreferences.read(),
  });
  const snapshot = () => ({ ...liveFrame(), ...profileSettings() });
  const tabletSettings = () => ({ ...profileSettings(), ...(layout && { layout: layout.read(), presets: layout.presets() }) });
  const editor = layout ? createLayoutEditor(layout, 8446, assets, outfit, aril, armorLibrary, tabletPreferences,
    { snapshot, turntables, shipModels, readMissionTracker: createMissionTrackerReader(), readMissionArt: readBlueprintImage }) : null;
  let server;
  let resources;
  let shipControlServer;
  try {
    server = createTabletServer({ tls, host, port,
      snapshot: () => ({ ...liveFrame(), ...tabletSettings() }),
      liveTelemetry: { frame: liveFrame, settings: tabletSettings, subscribe: telemetry.subscribe },
      pairing, clientIp, assets, turntables, shipModels, aril, armorLibrary });
    if (resourcePairing) {
      resources = createTabletServer({ tls, host, port: 8447,
        snapshot: telemetry.snapshot, pairing: resourcePairing, clientIp: resourceIp,
        resourceScanner });
    }
    if (shipControlPairing) {
      shipControlServer = createTabletServer({ tls, host, port: 8448, pairing: shipControlPairing,
        clientIp: shipControlIp, shipControls: createShipControls(telemetry.controlSnapshot, shipRpc) });
    }
  } catch (error) {
    shipRpc?.close();
    telemetry.close();
    throw error;
  }
  const stopOreCallouts = resourceScanner && audioOverlayState
    ? startHiddenOreCallouts(audioOverlayState, resourceScanner) : null;
  server.on('error', (error) => {
    console.error('Tablet listener:', error.message);
    telemetry.close();
    resources?.close();
    shipControlServer?.close();
    shipRpc?.close();
    stopOreCallouts?.();
    editor?.close();
    process.exitCode = 1;
  });
  server.listen(port, host, () => {
    console.log('ArchVerse Tablet  https://' + host + ':' + port);
    if (pairing.code && process.stdout.isTTY) console.log('One-time pairing key  ' + pairing.code);
  });
  resources?.on('error', error => console.error('iPad4 listener:', error.message));
  resources?.listen(8447, host, () => {
    console.log('ArchVerse iPad4 Mining & Salvage MFD  https://' + host + ':8447');
    if (resourcePairing.code && process.stdout.isTTY) console.log('iPad4 pairing key  ' + resourcePairing.code);
  });
  shipControlServer?.on('error', error => console.error('iPad3 listener:', error.message));
  shipControlServer?.listen(8448, host, () => {
    console.log('ArchVerse iPad3 Ship Controls MFD  https://' + host + ':8448');
    if (shipControlPairing.code && process.stdout.isTTY) console.log('iPad3 pairing key  ' + shipControlPairing.code);
  });
  editor?.on('error', (error) => console.error('Tablet layout editor:', error.message));
  editor?.listen(8446, '127.0.0.1');
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
      telemetry.close();
      stopOreCallouts?.();
      server.close();
      server.closeAllConnections();
      resources?.close();
      resources?.closeAllConnections();
      shipControlServer?.close();
      shipControlServer?.closeAllConnections();
      shipRpc?.close();
      editor?.close();
      editor?.closeAllConnections();
    });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
