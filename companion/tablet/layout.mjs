import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { existsSync, readFileSync, readdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { createAssets, MAX_PNG } from './assets.mjs';
import { openTabletPreferences } from './tablet-preferences.mjs';
import { maxArmorZip } from './armor-library.mjs';
import { localArilFile, localArilOutfitFlags, maxDressingRoomLoadout, openOutfit, playerModel, playerViewer, readDressingRoomLoadout } from './outfit.mjs';
import { readArmorCatalog } from './armor-catalog.mjs';
import { tabletManufacturerThemes } from './manufacturer.mjs';
import { blueprintImageId } from './mission-brief.mjs';
import { tabletPage, tabletStatic, tabletShipAsset } from './tablet-page.mjs';

const editor = readFileSync(new URL('./editor.html', import.meta.url));
const script = readFileSync(new URL('./editor.js', import.meta.url));
const grid = readFileSync(new URL('./grid.mjs', import.meta.url));
const host = '127.0.0.1';

export function openLayout(engine, file) {
  function run(operation, input) {
    return JSON.parse(execFileSync(engine, [operation, file], {
      input, encoding: 'utf8', timeout: 1500, maxBuffer: 32768, stdio: ['pipe', 'pipe', 'pipe'],
    }));
  }
  let current = run('read');
  return {
    read: () => current,
    save(input) { current = run('write', input); return current; },
  };
}

const builtInNames = { foot: 'On Foot MFD', 'flight-mfd': 'Flight MFD' };

function item(id, label, x, y, w, h, instrument = null) {
  return {
    id, label, x, y, w, h, target: null, image: null,
    color: instrument === 'speed' ? '#18373d' : '#192e34',
    text: '#d9f4e8',
    ...(instrument && { instrument }),
  };
}

function footLayout() {
  const vitals = [
    ['actor-health', 'Health'], ['oxygen', 'Blood oxygen'],
    ['hunger', 'Nutrition'], ['hydration', 'Hydration'],
    ['heart-rate', 'Heart rate'], ['body-temperature', 'Body temperature'],
    ['external-temperature', 'Outside temperature'], ['breathable', 'Atmosphere'],
  ];
  return {
    version: 1,
    panels: [
      { id: 'contract', visible: true, width: 'half' },
      { id: 'location', visible: true, width: 'half' },
      { id: 'ship', visible: false, width: 'full' },
    ],
    design: {
      color: '#081511', image: null,
      items: [
        item('contract', 'Mission brief', 5, 5, 43, 25),
        item('location', 'Location', 52, 5, 43, 25),
        item('ship', 'Ship status', 5, 35, 90, 55),
        ...vitals.map(([kind, title], i) =>
          item('instrument-' + kind, title, 5 + (i % 4) * 25, 35 + Math.floor(i / 4) * 30, 20, 25, kind)),
      ],
    },
  };
}

function mfdLayout() {
  const instruments = [
    ['shields', 'Shields', 4, 4, 63, 57],
    ['heading', 'Heading', 69, 4, 27, 13],
    ['altitude', 'Altitude MSL', 69, 18, 27, 10],
    ['vertical-speed', 'Vertical speed', 69, 29, 27, 10],
    ['hydrogen', 'Hydrogen fuel', 69, 40, 27, 10],
    ['quantum', 'Quantum fuel', 69, 51, 27, 10],
  ];
  return {
    version: 1,
    panels: [
      { id: 'contract', visible: true, width: 'half' },
      { id: 'location', visible: true, width: 'half' },
      { id: 'ship', visible: false, width: 'full' },
    ],
    design: {
      color: '#081511', image: null,
      items: [
        item('contract', 'Mission brief', 4, 63, 45, 34),
        item('location', 'Navigation', 51, 63, 45, 34),
        item('ship', 'Ship systems', 4, 24, 92, 61),
        ...instruments.map(([kind, label, ...box]) => ({
          ...item('instrument-' + kind, label, ...box, kind),
          color: '#10241e', text: '#c9ffdc',
        })),
      ],
    },
  };
}

// Upgrade the original stock geometry. Layouts rearranged by the player remain theirs.
const originalMfdGeometry = [
  'contract:4,63,45,22', 'location:51,63,45,22', 'ship:4,24,92,61',
  'instrument-gear:4,4,22,18', 'instrument-heading:28,4,44,18',
  'instrument-master-mode:74,4,22,18', 'instrument-speed:4,24,29,18',
  'instrument-vertical-speed:35,24,30,18', 'instrument-altitude:67,24,29,18',
  'instrument-hydrogen:4,44,29,17', 'instrument-shields:35,44,30,17',
  'instrument-quantum:67,44,29,17', 'button-contract:4,87,29,10',
  'button-location:35,87,30,10', 'button-ship:67,87,29,10',
].join('|');

function upgradeMfd(store) {
  const layout = store.read();
  const items = layout.design?.items ?? [];
  if (items.map(({ id, x, y, w, h }) => id + ':' + [x, y, w, h]).join('|') !== originalMfdGeometry) return;
  const byId = new Map(items.map((item) => [item.id, item]));
  layout.design.items = mfdLayout().design.items.map(({ id, x, y, w, h }) => ({
    ...byId.get(id), x, y, w, h,
  }));
  store.save(JSON.stringify(layout));
}

function uniqueInstruments(items) {
  const seen = new Set();
  return items.filter(item => {
    if (!item?.instrument) return true;
    if (seen.has(item.instrument)) return false;
    seen.add(item.instrument);
    return true;
  });
}

function requireUniqueInstruments(layout) {
  const items = layout?.design?.items;
  if (Array.isArray(items) && uniqueInstruments(items).length !== items.length) {
    throw new Error('Each instrument can appear only once.');
  }
}

function inlineFlightPanels(layout) {
  if (!Array.isArray(layout.panels) || !Array.isArray(layout.design?.items)) return;
  for (const panel of layout.panels) {
    if (panel?.id === 'location') panel.visible = true;
    if (panel?.id === 'ship') panel.visible = false;
  }
  const items = layout.design.items;
  const remaining = items.filter(item => !item?.target);
  const nav = remaining.find(item => item?.id === 'location');
  const mission = remaining.find(item => item?.id === 'contract');
  function extend(tile, proposed) {
    if (!tile || proposed <= tile.y + tile.h || proposed > 100) return;
    const blocked = remaining.some(item => item && item !== tile && item.id !== 'ship' &&
      item.x < tile.x + tile.w && item.x + item.w > tile.x &&
      item.y < proposed && item.y + item.h > tile.y + tile.h);
    if (!blocked) tile.h = proposed - tile.y;
  }
  const otherTabs = items.filter(item => item?.target === 'location' || item?.target === 'ship');
  if (nav && otherTabs.length) extend(nav, Math.max(...otherTabs.map(item => item.y + item.h)));
  if (nav && mission && items.some(item => item?.target === 'contract')) extend(mission, nav.y + nav.h);
  layout.design.items = remaining;
}

function upgradeFoot(store) {
  const layout = structuredClone(store.read());
  const design = layout.design;
  if (!design) return;
  // Migrate the old built-in backdrop while preserving custom fills, images,
  // positions and item opacity.
  if (design.color === '#0b1b20' && design.image === 'starfield') {
    design.color = '#081511';
    design.image = null;
  }
  for (const item of design.items) {
    if (item.id === 'contract' && item.label === 'Tracked contract') item.label = 'Mission brief';
    if (item.id === 'location' && item.label === 'Location and jurisdiction') item.label = 'Location';
  }
  if (JSON.stringify(layout) !== JSON.stringify(store.read())) store.save(JSON.stringify(layout));
}

export function openPresets(engine, directory) {
  const stores = new Map();
  for (const [id, initial] of [['foot', footLayout], ['flight-mfd', mfdLayout]]) {
    const path = join(directory, id + '.json');
    const alreadySaved = existsSync(path);
    const store = openLayout(engine, path);
    if (!alreadySaved) store.save(JSON.stringify(initial()));
    else if (id === 'foot') upgradeFoot(store);
    else if (id === 'flight-mfd') {
      upgradeMfd(store);
      const layout = structuredClone(store.read());
      inlineFlightPanels(layout);
      if (layout.design) layout.design.items = uniqueInstruments(layout.design.items);
      if (JSON.stringify(layout) !== JSON.stringify(store.read())) store.save(JSON.stringify(layout));
    }
    stores.set(id, store);
  }
  for (const file of readdirSync(directory).sort()) {
    if (!/^custom-[a-f0-9-]{36}\.json$/.test(file)) continue;
    const store = openLayout(engine, join(directory, file));
    if (store.read().name) stores.set(file.slice(0, -5), store);
  }
  function get(id) {
    const store = stores.get(id);
    if (!store) throw new Error('Unknown cockpit preset.');
    return store;
  }
  function validateName(name, excluded) {
    if (typeof name !== 'string') throw new Error('Enter a preset name.');
    const title = name.trim();
    if (!title || [...title].length > 40 || /[\u0000-\u001f\u007f]/.test(title)) {
      throw new Error('Enter a preset name of 1–40 characters.');
    }
    if ([...stores].some(([id, store]) => id !== excluded && (builtInNames[id] ?? store.read().name ?? id).toLowerCase() === title.toLowerCase())) {
      throw new Error('A preset already uses that name.');
    }
    return title;
  }
  return {
    read: (id = 'foot') => get(id).read(),
    save(input, id = 'foot') {
      const store = get(id);
      const layout = JSON.parse(input);
      layout.name = store.read().name;
      requireUniqueInstruments(layout);
      if (id === 'flight-mfd') inlineFlightPanels(layout);
      return store.save(JSON.stringify(layout));
    },
    duplicate(source, name, draft) {
      get(source);
      const title = validateName(name);
      if (stores.size >= 24) throw new Error('The local preset library is full.');
      if (!draft || typeof draft !== 'object' || Array.isArray(draft)) throw new Error('Invalid layout.');
      requireUniqueInstruments(draft);
      const id = 'custom-' + randomUUID();
      const store = openLayout(engine, join(directory, id + '.json'));
      const layout = store.save(JSON.stringify({ ...draft, name: title }));
      stores.set(id, store);
      return { id, layout };
    },
    renameCustom(id, name) {
      if (!id.startsWith('custom-')) throw new Error('Only custom presets can be renamed.');
      const store = get(id);
      const layout = store.read();
      const title = validateName(name, id);
      return title === layout.name ? layout : store.save(JSON.stringify({ ...layout, name: title }));
    },
    deleteCustom(id) {
      if (!id.startsWith('custom-')) return 403;
      if (!stores.has(id)) return 404;
      unlinkSync(join(directory, id + '.json'));
      stores.delete(id);
      return 204;
    },
    presets: () => Object.fromEntries([...stores].map(([id, store]) => [id,
      builtInNames[id] ? { ...store.read(), name: builtInNames[id] } : store.read(),
    ])),
  };
}

export function createLayoutEditor(store, port, assets = createAssets(), outfit = openOutfit(), aril = null, armorLibrary = null, tabletPreferences = openTabletPreferences(undefined, id => armorLibrary?.has(id)), preview = {}) {
  const address = host + ':' + port;
  const previewNonce = randomBytes(24).toString('base64url');
  return createServer({ requestTimeout: 8000, headersTimeout: 5000 }, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const previewPage = req.method === 'GET' && req.url === '/hud-preview';
    res.setHeader('Content-Security-Policy', previewPage
      ? "default-src 'none'; style-src 'nonce-" + previewNonce + "'; script-src 'self'; connect-src 'self' blob:; img-src 'self' blob:; font-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'"
      : "default-src 'none'; style-src 'unsafe-inline'; script-src 'self'; connect-src 'self' blob:; img-src 'self' blob: https://media.starcitizen.tools https://cstone.space; frame-src 'self'; frame-ancestors 'none'; form-action 'none'");
    function send(status, type, body = '') {
      res.writeHead(status, { 'Content-Type': type });
      res.end(body);
    }
    if (req.headers.host !== address) return send(421, 'text/plain');
    if (req.method === 'GET' && req.url === '/') return send(200, 'text/html; charset=utf-8', editor);
    if (previewPage) return send(200, 'text/html; charset=utf-8', tabletPage(previewNonce, true));
    const missionArt = req.method === 'GET' && blueprintImageId(req.url);
    if (missionArt && preview.readMissionArt) {
      void preview.readMissionArt(missionArt).then(asset => asset
        ? send(200, asset.type, asset.bytes) : send(404, 'text/plain'))
        .catch(() => send(503, 'text/plain'));
      return;
    }
    if (req.method === 'GET' && req.url === '/api/mission-tracker' && preview.readMissionTracker) {
      void preview.readMissionTracker().then(result => {
        send(200, 'application/json', JSON.stringify(result));
      }).catch(() => send(503, 'application/json', '{}'));
      return;
    }
    if (req.method === 'GET' && req.url === '/api/hud-preview') {
      const snapshot = preview.snapshot?.() ?? {
        outfit: { ...outfit.read(), ...localArilOutfitFlags(aril) },
        armorSets: armorLibrary?.list(), tabletPreferences: tabletPreferences.read(),
      };
      return send(200, 'application/json', JSON.stringify({ snapshot, themes: tabletManufacturerThemes }));
    }
    if (req.method === 'GET') {
      const asset = tabletStatic(req.url);
      if (asset) return send(200, asset.type, asset.bytes);
      const shipAsset = tabletShipAsset(req.url, preview.turntables, preview.shipModels);
      if (shipAsset) {
        void Promise.resolve(shipAsset.read()).then(bytes => bytes ? send(200, shipAsset.type, bytes) : send(404, 'text/plain'));
        return;
      }
    }
    if (req.method === 'GET' && req.url === '/grid.mjs') return send(200, 'text/javascript; charset=utf-8', grid);
    if (req.method === 'GET' && req.url === '/editor.js') return send(200, 'text/javascript; charset=utf-8', script);
    if (req.method === 'GET' && req.url === '/player.js') return send(200, 'text/javascript; charset=utf-8', playerViewer);
    if (req.method === 'GET' && req.url === '/player.glb') return send(200, 'model/gltf-binary', playerModel);
    if (req.method === 'GET' && req.url === '/player-models/aril-viewer.js' && armorLibrary) {
      return send(200, 'text/javascript; charset=utf-8', armorLibrary.viewer);
    }
    if (req.method === 'GET' && req.url.startsWith('/player-models/library/') && armorLibrary) {
      void Promise.resolve(armorLibrary.file(req.url)).then(bytes =>
        bytes ? send(200, 'model/gltf-binary', bytes) : send(404, 'text/plain'));
      return;
    }
    const arilFile = req.method === 'GET' && localArilFile(req.url, aril);
    if (arilFile) return arilFile.bytes ? send(200, arilFile.type, arilFile.bytes) : send(404, 'text/plain');
    if (req.method === 'GET' && req.url === '/api/tablet-preferences') {
      return send(200, 'application/json', JSON.stringify(tabletPreferences.read()));
    }
    if (req.method === 'GET' && req.url === '/api/outfit') {
      return send(200, 'application/json', JSON.stringify({ ...outfit.read(), ...localArilOutfitFlags(aril) }));
    }
    let route;
    try { route = new URL(req.url, 'http://' + address); }
    catch { return send(400, 'text/plain'); }
    if (req.method === 'GET' && route.pathname === '/api/armor-parts' && armorLibrary) {
      return send(200, 'application/json', JSON.stringify(armorLibrary.parts()));
    }
    if (route.pathname === '/api/armor-sets' && armorLibrary) {
      if (req.method === 'GET') {
        if (!route.searchParams.has('id')) return send(200, 'application/json', JSON.stringify(armorLibrary.list()));
        try {
          const entry = armorLibrary.edit(route.searchParams.get('id'));
          if (entry) return send(200, 'application/json', JSON.stringify(entry));
          return send(404, 'text/plain', 'This outfit is no longer available.');
        } catch {
          return send(422, 'text/plain', 'This saved model could not be opened for editing.');
        }
      }
      if (!['POST', 'PATCH', 'DELETE'].includes(req.method)) return send(405, 'text/plain');
      if (req.headers.origin !== 'http://' + address) return send(403, 'text/plain');
      const id = route.searchParams.get('id') ?? '';
      const missingSet = () => send(404, 'text/plain', 'This imported armor set is no longer available.');
      if (req.method === 'DELETE') {
        void armorLibrary.remove(id).then((removed) => {
          if (removed) send(204, 'text/plain');
          else missingSet();
        }).catch(() => send(500, 'text/plain', 'Could not delete the local armor set.'));
        return;
      }
      const name = route.searchParams.get('name')?.trim();
      if ((req.method === 'PATCH' && !name) || (name && (name.length > 64 || /[\x00-\x1f\x7f]/.test(name)))) {
        return send(422, 'text/plain', 'Enter an armor set name up to 64 characters.');
      }
      if (req.method === 'PATCH') {
        try {
          const entry = armorLibrary.rename(id, name);
          return entry ? send(200, 'application/json', JSON.stringify(entry)) : missingSet();
        } catch {
          return send(500, 'text/plain', 'Could not rename the local armor set.');
        }
      }
      if (req.headers['content-type'] !== 'application/zip') return send(403, 'text/plain');
      const length = Number(req.headers['content-length']);
      if (!Number.isSafeInteger(length) || length <= 0) return send(411, 'text/plain', 'Choose a Blender export ZIP.');
      if (length > maxArmorZip) return send(413, 'text/plain', 'Choose a ZIP under 512 MB.');
      void armorLibrary.add(req, name).then((entry) => {
        send(entry.alreadyImported ? 200 : 201, 'application/json', JSON.stringify(entry));
      }).catch((error) => {
        if (!res.destroyed) send(422, 'text/plain', error.code ? 'Could not save the local armor set.' : error.message);
      });
      return;
    }
    if (req.method === 'GET' && route.pathname === '/api/armor-catalog') {
      if (req.headers['sec-fetch-site'] === 'cross-site') return send(403, 'text/plain');
      void readArmorCatalog(route.searchParams).then((catalog) => {
        if (!catalog) return send(400, 'text/plain', 'Invalid catalog filters.');
        send(200, 'application/json', JSON.stringify(catalog));
      }).catch(() => send(502, 'text/plain', 'The Star Citizen Wiki catalog is unavailable.'));
      return;
    }
    const preset = route.searchParams.get('preset') ?? 'foot';
    if (req.method === 'GET' && route.pathname === '/api/presets') {
      return send(200, 'application/json', JSON.stringify(store.presets?.() ?? { military: store.read() }));
    }
    if (req.method === 'GET' && route.pathname === '/api/layout') {
      try { return send(200, 'application/json', JSON.stringify(store.read(preset))); }
      catch { return send(404, 'text/plain', 'Unknown cockpit preset.'); }
    }
    if (req.method === 'GET' && req.url === '/api/images') {
      return send(200, 'application/json', JSON.stringify(assets.list()));
    }
    const image = /^\/images\/([a-z0-9-]+)\.png$/.exec(req.url);
    if (req.method === 'GET' && image) {
      const png = assets.read(image[1]);
      return png ? send(200, 'image/png', png) : send(404, 'text/plain');
    }
    if (req.method === 'DELETE' && route.pathname === '/api/presets') {
      if (req.headers.origin !== 'http://' + address) return send(403, 'text/plain');
      if (!store.deleteCustom) return send(405, 'text/plain');
      try {
        const status = store.deleteCustom(preset);
        return send(status, 'text/plain', {
          403: 'Only custom presets can be deleted.',
          404: 'This preset has already been removed.',
        }[status]);
      } catch {
        return send(500, 'text/plain', 'Could not delete the preset.');
      }
    }
    const upload = req.url === '/api/images';
    const duplicate = req.method === 'POST' && route.pathname === '/api/presets';
    const rename = req.method === 'PATCH' && route.pathname === '/api/presets';
    const saveTabletPreferences = req.method === 'POST' && req.url === '/api/tablet-preferences';
    const previewArmor = req.url === '/api/armor-sets/preview';
    const assembleArmor = req.method === 'POST' && (req.url === '/api/armor-sets/assemble' || previewArmor) && armorLibrary;
    const saveOutfit = req.method === 'POST' && req.url === '/api/outfit';
    const importOutfit = req.method === 'POST' && req.url === '/api/outfit/import';
    const save = req.method === 'POST' && (upload || duplicate || saveTabletPreferences || assembleArmor || saveOutfit || importOutfit || route.pathname === '/api/layout');
    if (!rename && !save) return send(404, 'text/plain');
    if (rename && !store.renameCustom) return send(405, 'text/plain');
    if (req.headers.origin !== 'http://' + address ||
        req.headers['content-type'] !== (upload ? 'image/png' : 'application/json')) {
      return send(403, 'text/plain');
    }
    const maxBody = upload ? MAX_PNG : importOutfit ? maxDressingRoomLoadout : 16384;
    const chunks = [];
    let size = 0;
    req.on('error', () => {});
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBody) return req.destroy();
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const body = Buffer.concat(chunks, size);
        if (upload) {
          return send(201, 'application/json', JSON.stringify(assets.add(body, req.headers['x-image-name'])));
        }
        let parsed;
        try { parsed = JSON.parse(body); }
        catch (error) {
          if (importOutfit) return send(422, 'text/plain', 'This file is not valid loadout JSON.');
          throw error;
        }
        if (importOutfit) return send(200, 'application/json', JSON.stringify(readDressingRoomLoadout(parsed)));
        if (saveTabletPreferences) return send(200, 'application/json', JSON.stringify(tabletPreferences.save(parsed)));
        if (assembleArmor) {
          void armorLibrary.assemble(parsed, { preview: previewArmor }).then(result => {
            if (previewArmor) send(200, 'model/gltf-binary', result);
            else send(201, 'application/json', JSON.stringify(result));
          }).catch(error => send(error.code ? 500 : 422, 'text/plain',
            error.code ? 'Could not build the local outfit.' : error.message));
          return;
        }
        if (saveOutfit) return send(200, 'application/json', JSON.stringify(outfit.save(parsed)));
        if (rename) return send(200, 'application/json', JSON.stringify(store.renameCustom(preset, parsed?.name)));
        const design = (duplicate ? parsed.layout : parsed)?.design;
        const references = [design?.image, ...(Array.isArray(design?.items) ? design.items.map((item) => item?.image) : [])];
        const available = new Set(assets.list().map((entry) => entry.id));
        if (references.some((id) => id != null && !available.has(id))) throw new Error('Image is missing from the local library.');
        if (duplicate) {
          return send(201, 'application/json', JSON.stringify(store.duplicate(parsed.source, parsed.name, parsed.layout)));
        }
        send(200, 'application/json', JSON.stringify(store.save(body, preset)));
      } catch (error) {
        if (importOutfit) return send(422, 'text/plain', error.message);
        if (saveTabletPreferences) return send(error.code ? 500 : 422, 'text/plain',
          error.code ? 'Could not save the tablet preferences.' : error.message);
        send(422, 'text/plain', (upload || duplicate || rename) && !error.status ? error.message : saveOutfit ? 'Could not save the outfit.' : 'Could not save this layout.');
      }
    });
  });
}
