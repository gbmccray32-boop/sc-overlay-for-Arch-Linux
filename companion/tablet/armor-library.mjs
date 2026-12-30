import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createWriteStream, existsSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { buildSync } from 'esbuild';
import { armorBuildSlots, assembleArmor, readArmorParts } from './armor-builder.mjs';
import { readDressingRoomLoadout } from './outfit.mjs';

const run = promisify(execFile);
const prepare = fileURLToPath(new URL('./prepare-armor.py', import.meta.url));
const optimizer = fileURLToPath(new URL('./node_modules/gltfpack/cli.js', import.meta.url));
const modelId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export const maxArmorZip = 512 * 1024 * 1024;
const maxModel = 24 * 1024 * 1024;

export function openArmorLibrary(directory) {
  const root = join(directory, 'player-models', 'library');
  const viewer = buildSync({
    entryPoints: [fileURLToPath(new URL('./aril-viewer.mjs', import.meta.url))],
    bundle: true, minify: true, format: 'esm', target: 'safari16', write: false, legalComments: 'inline',
  }).outputFiles[0].contents;
  let importing = false;
  const wardrobeDirectory = join(directory, 'player-models', 'wardrobe');
  const wardrobe = new Map();
  for (const [index, rig, prefix] of [
    ['index.json', 'rig:male', 'scdr-'],
    ['female-index.json', 'rig:female', 'scdr-female-'],
  ]) {
    try {
      const catalog = JSON.parse(readFileSync(join(wardrobeDirectory, index), 'utf8'));
      for (const entry of catalog.items) {
        if (!modelId.test(entry.id) || !Object.hasOwn(armorBuildSlots, entry.slot) ||
            !/^[a-f0-9]{24}$/.test(entry.mesh) || typeof entry.name !== 'string') continue;
        const file = join(wardrobeDirectory, 'meshes', entry.mesh + '.glb');
        if (existsSync(file)) wardrobe.set(prefix + entry.id, { ...entry, file, rig });
      }
    } catch (error) {
      if (error.code !== 'ENOENT') console.error('Could not read the private Dressing Room wardrobe.');
    }
  }
  const femaleRigFile = join(wardrobeDirectory, 'female-rig.glb');
  const hasFemaleRig = existsSync(femaleRigFile);

  function list() {
    try {
      return readdirSync(root, { withFileTypes: true }).flatMap((entry) => {
        if (!entry.isDirectory() || !modelId.test(entry.name)) return [];
        try {
          const { name, gear } = JSON.parse(readFileSync(join(root, entry.name, 'entry.json'), 'utf8'));
          return [{ id: entry.name, name, gear }];
        } catch { return []; }
      }).sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
    } catch { return []; }
  }

  function partFiles() {
    const files = new Map();
    const legacy = join(directory, 'player-models', 'aril.glb');
    if (existsSync(legacy)) files.set('legacy-aril', { name: 'Aril', file: legacy });
    for (const entry of list()) {
      const path = join(root, entry.id);
      try {
        const metadata = JSON.parse(readFileSync(join(path, 'entry.json'), 'utf8'));
        if (!metadata.assembled) files.set(entry.id, { name: entry.name, file: join(path, 'model.glb') });
      } catch { /* A removed source no longer supplies pieces. */ }
    }
    return files;
  }

  function savedSource(id) {
    if (typeof id !== 'string' || !modelId.test(id)) return null;
    const path = join(root, id);
    try {
      const { name, gear } = JSON.parse(readFileSync(join(path, 'entry.json'), 'utf8'));
      return { name, file: join(path, 'model.glb'), savedGear: gear ?? {} };
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      throw error;
    }
  }

  return {
    viewer,
    has(id) {
      return modelId.test(id) && existsSync(join(root, id, 'entry.json'));
    },
    list,
    edit(id) {
      const source = savedSource(id);
      return source && { id, name: source.name, ...readArmorParts(source.file, source.savedGear) };
    },
    rename(id, name) {
      if (!modelId.test(id)) return null;
      const entry = join(root, id, 'entry.json');
      let metadata;
      try {
        metadata = JSON.parse(readFileSync(entry, 'utf8'));
      } catch (error) {
        if (error.code === 'ENOENT') return null;
        throw error;
      }
      const pending = join(root, id, '.rename-' + randomUUID());
      metadata.name = name;
      try {
        writeFileSync(pending, JSON.stringify(metadata), { mode: 0o600, flag: 'wx' });
        renameSync(pending, entry);
      } finally {
        rmSync(pending, { force: true });
      }
      return { id, name, gear: metadata.gear };
    },
    async remove(id) {
      if (!modelId.test(id)) return false;
      const removed = join(root, '.deleted-' + id);
      try {
        renameSync(join(root, id), removed);
      } catch (error) {
        if (error.code === 'ENOENT') return false;
        throw error;
      }
      await rm(removed, { recursive: true, force: true }).catch((error) => {
        console.error('Could not clean up a deleted local armor set:', error.code);
      });
      return true;
    },
    file(url) {
      const id = /^\/player-models\/library\/([a-f0-9-]+)\.glb$/.exec(url)?.[1];
      if (!id || !modelId.test(id)) return null;
      return readFile(join(root, id, 'model.glb')).catch(() => null);
    },
    parts() {
      const local = [...partFiles()].flatMap(([id, { name, file }]) => {
        try { return [{ id, name, ...readArmorParts(file) }]; }
        catch { return []; }
      });
      const rigs = new Set(local.filter(source => source.gear.undersuit).map(source => source.rig));
      if (hasFemaleRig) rigs.add('rig:female');
      return [...local, ...[...wardrobe].flatMap(([id, entry]) => rigs.has(entry.rig) ? [{
        id, name: 'SC Dressing Room', catalog: 'sc-dressing-room', rig: entry.rig,
        gear: { [entry.slot]: { id: entry.id, name: entry.name } },
      }] : [])];
    },
    async assemble(input, { preview = false } = {}) {
      const name = typeof input?.name === 'string' && input.name.trim();
      const parts = input?.parts;
      if (!name || name.length > 64 || /[\x00-\x1f\x7f]/.test(name) ||
          !parts || typeof parts !== 'object' || Array.isArray(parts) ||
          Object.keys(parts).some(slot => !Object.hasOwn(armorBuildSlots, slot))) {
        throw new Error('Enter a name and choose armor pieces for the outfit.');
      }
      const files = new Map([...partFiles()].map(([id, { file }]) => [id, file]));
      let saved;
      if (input.sourceId !== undefined) {
        saved = savedSource(input.sourceId);
        if (!saved) throw new Error('The original outfit is no longer available.');
        files.set(input.sourceId, saved);
      }
      const requestedRig = wardrobe.get(parts.undersuit)?.rig;
      const fallback = requestedRig === 'rig:female' && hasFemaleRig ? femaleRigFile : [...files.values()].find(file => {
        try { return readArmorParts(file).rig === (requestedRig ?? 'rig:male'); }
        catch { return false; }
      });
      for (const [id, entry] of wardrobe) {
        if (entry.rig !== 'rig:female' || hasFemaleRig) files.set(id, entry);
      }
      for (const slot of Object.keys(armorBuildSlots)) {
        if (slot !== 'undersuit' && (parts[slot] === undefined || parts[slot] === '')) continue;
        const choice = files.get(parts[slot]);
        if (!choice || (typeof choice !== 'string' && choice !== saved && choice.slot !== slot)) {
          throw new Error('Choose an available undersuit and valid armor pieces.');
        }
      }
      if (!saved && requestedRig && !fallback) throw new Error('The selected Standing rig is unavailable.');
      const { model, gear } = assembleArmor(files, parts, fallback, input.sourceId);
      if (model.length > maxModel) throw new Error('The assembled armor set is too large for the tablet.');
      if (preview) return model;
      const id = randomUUID();
      await mkdir(root, { recursive: true, mode: 0o700 });
      const staging = await mkdtemp(join(root, '.assemble-'));
      try {
        await writeFile(join(staging, 'model.glb'), model, { mode: 0o600 });
        await writeFile(join(staging, 'entry.json'), JSON.stringify({ name, gear, assembled: true }), { mode: 0o600 });
        await rename(staging, join(root, id));
      } finally {
        await rm(staging, { force: true, recursive: true });
      }
      return { id, name, gear };
    },
    async add(request, name) {
      if (importing) throw new Error('Wait for the current armor import to finish.');
      importing = true;
      let staging;
      try {
        await mkdir(root, { recursive: true, mode: 0o700 });
        staging = await mkdtemp(join(root, '.import-'));
        const zip = join(staging, 'export.zip');
        const prepared = join(staging, 'prepared.glb');
        const model = join(staging, 'model.glb');
        const loadout = join(staging, 'loadout.json');
        await pipeline(request, createWriteStream(zip, { mode: 0o600 }));
        try {
          await run('python3', [prepare, zip, prepared, loadout], { timeout: 180_000 });
        } catch (error) {
          throw new Error(error.stderr?.match(/^Import error: (.+)$/m)?.[1] ??
            'Could not prepare the Blender export. Check that Python 3 and Pillow are installed.');
        }
        const { gear } = readDressingRoomLoadout(JSON.parse(await readFile(loadout, 'utf8')));
        try {
          await run(process.execPath, [optimizer, '-i', prepared, '-o', model,
            '-si', '0.30', '-se', '0.009', '-sp', '-slb', '-kn', '-km', '-ke', '-vp', '15'], { timeout: 180_000 });
        } catch {
          throw new Error('Could not optimize the Blender export for iPad.');
        }
        if ((await stat(model)).size > maxModel) throw new Error('The optimized armor set is too large for the tablet.');
        if (!name) {
          const entries = list();
          const signature = Object.keys(gear).sort().map(slot => gear[slot].id).join(',');
          const optimized = await readFile(model);
          for (const entry of entries) {
            if (Object.keys(entry.gear).sort().map(slot => entry.gear[slot].id).join(',') !== signature) continue;
            const existing = await readFile(join(root, entry.id, 'model.glb')).catch(() => null);
            if (existing?.equals(optimized)) {
              return { ...entry, alreadyImported: true };
            }
          }
          const names = new Set(entries.map(entry => entry.name.toLowerCase()));
          const title = (gear.armor?.name ?? gear.helmet?.name ?? Object.values(gear)[0]?.name ?? 'Armor set')
            .replace(/\b(?:Core|Torso|Helmet)\b/i, '').replace(/\s+/g, ' ').trim().slice(0, 58) || 'Armor set';
          name = title;
          for (let copy = 2; names.has(name.toLowerCase()); copy++) {
            name = (title + ' ' + copy).slice(0, 64);
          }
        }
        await Promise.all([zip, loadout, prepared].map((file) => rm(file)));
        const id = randomUUID();
        await writeFile(join(staging, 'entry.json'), JSON.stringify({ name, gear }), { mode: 0o600 });
        await rename(staging, join(root, id));
        return { id, name, gear };
      } finally {
        try { if (staging) await rm(staging, { force: true, recursive: true }); }
        finally { importing = false; }
      }
    },
  };
}
