import { randomUUID } from 'node:crypto';
import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { armorSlotForType, armorSlots, itemUuid } from './armor-catalog.mjs';

export const playerModel = readFileSync(new URL('./player.glb', import.meta.url));
export const playerViewer = readFileSync(new URL('./player.js', import.meta.url));

export function openLocalAril(directory) {
  if (!directory) return null;
  try {
    const model = readFileSync(join(directory, 'player-models', 'aril.glb'));
    const viewer = readFileSync(join(directory, 'player-models', 'aril-viewer.js'));
    if (model.subarray(0, 4).toString() !== 'glTF' || !viewer.length) return null;
    let standing;
    try {
      const clip = readFileSync(join(directory, 'player-models', 'aril-standing.glb'));
      if (clip.subarray(0, 4).toString() === 'glTF') standing = clip;
    } catch (error) {
      if (error.code !== 'ENOENT') console.error('Could not read the local Standing clip.');
    }
    return { model, viewer, standing };
  } catch (error) {
    if (error.code !== 'ENOENT') console.error('Could not read the local Aril model.');
    return null;
  }
}

export function localArilOutfitFlags(aril) {
  return aril ? { arilAvailable: true, ...(aril.standing && { arilStandingAvailable: true }) } : {};
}

const arilFiles = {
  '/player-models/aril.glb': ['model', 'model/gltf-binary'],
  '/player-models/aril-viewer.js': ['viewer', 'text/javascript; charset=utf-8'],
  '/player-models/aril-standing.glb': ['standing', 'model/gltf-binary'],
};

export function localArilFile(path, aril) {
  if (!Object.hasOwn(arilFiles, path)) return null;
  const [key, type] = arilFiles[path];
  return { type, bytes: aril?.[key] };
}

const defaults = { helmet: 'standard', armor: 'standard', boots: 'standard', backpack: 'standard' };
const poses = new Set(['standing', 'prone', 'crouching', 'aiming']);
const weights = new Set(['light', 'medium', 'heavy']);
const styles = new Set(['standard', 'stealth', 'rescue', 'industrial', 'none']);

export const maxDressingRoomLoadout = 64 * 1024;

export function readDressingRoomLoadout(loadout) {
  if (loadout?.app !== 'sc-dressing-room' || loadout.kind !== 'loadout' ||
      loadout.version !== 3 || !Array.isArray(loadout.slots)) {
    throw new Error('Choose a version 3 SC Dressing Room loadout JSON file.');
  }

  const gear = {};
  let skipped = Array.isArray(loadout.attachments) ? loadout.attachments.length : 0;
  for (const item of loadout.slots) {
    const slot = armorSlotForType(item?.slot);
    if (!slot) {
      skipped++;
      continue;
    }
    if (Object.hasOwn(gear, slot) || typeof item.id !== 'string' || !itemUuid.test(item.id) ||
        typeof item.name !== 'string' || !item.name.trim() || item.name.trim().length > 160) {
      throw new Error('The loadout has an invalid or duplicate armor slot.');
    }
    gear[slot] = { id: item.id.toLowerCase(), name: item.name.trim() };
  }
  if (!Object.keys(gear).length) throw new Error('This loadout has no gear in slots supported by ArchVerse.');
  return { gear, skipped };
}

function validate(outfit) {
  if (!outfit || Object.keys(outfit).some((key) => key !== 'gear' && key !== 'pose' && !Object.hasOwn(defaults, key)) ||
      Object.keys(defaults).some((slot) => !styles.has(outfit[slot]))) {
    throw new Error('Choose a valid style for each gear slot.');
  }
  const next = Object.fromEntries(Object.keys(defaults).map((slot) => [slot, outfit[slot]]));
  if (outfit.pose !== undefined) {
    if (!poses.has(outfit.pose)) throw new Error('Invalid player pose.');
    next.pose = outfit.pose;
  }
  if (outfit.gear !== undefined) {
    const gear = outfit.gear;
    if (!gear || typeof gear !== 'object' || Array.isArray(gear)) throw new Error('Invalid gear selection.');
    next.gear = {};
    for (const [slot, entry] of Object.entries(gear)) {
      if (!armorSlots.includes(slot) || !entry || typeof entry.id !== 'string' || !itemUuid.test(entry.id) ||
          typeof entry.name !== 'string' || !entry.name.trim() || entry.name.length > 160) {
        throw new Error('Invalid gear selection.');
      }
      next.gear[slot] = { id: entry.id, name: entry.name };
      if (weights.has(entry.weight)) next.gear[slot].weight = entry.weight;
    }
  }
  return next;
}

export function openOutfit(directory) {
  let current = { ...defaults };
  const file = directory && join(directory, 'player-outfit.json');
  if (file) {
    try { current = validate(JSON.parse(readFileSync(file, 'utf8'))); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  return {
    read: () => current,
    save(input) {
      const next = validate(input);
      if (file) {
        const temporary = file + '.' + randomUUID() + '.tmp';
        try {
          writeFileSync(temporary, JSON.stringify(next) + '\n', { mode: 0o600, flag: 'wx' });
          renameSync(temporary, file);
        } finally {
          rmSync(temporary, { force: true });
        }
      }
      current = next;
      return current;
    },
  };
}
