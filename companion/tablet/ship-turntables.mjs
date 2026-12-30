import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const assetId = /^[a-z0-9][a-z0-9-]{0,63}$/;

export function shipKey(value) {
  return typeof value === 'string'
    ? value.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '') : '';
}

export function openShipTurntables(stateDir) {
  const directory = stateDir && join(stateDir, 'ship-turntables');
  const ships = new Map();
  if (directory) {
    try {
      const index = JSON.parse(readFileSync(join(directory, 'index.json'), 'utf8'));
      for (const [key, entry] of Object.entries(index ?? {})) {
        const id = typeof entry === 'string' ? entry : entry?.id;
        if (!key || key !== shipKey(key) || typeof id !== 'string' || !assetId.test(id)) continue;
        const reference = typeof entry?.reference === 'string' ? entry.reference.trim().slice(0, 80) : '';
        const source = entry?.source === 'sc-showroom' ? entry.source : '';
        ships.set(key, { id, reference, ...(source && { source }) });
      }
    } catch (error) {
      if (error.code !== 'ENOENT') console.error('Could not read the local ship silhouette index.');
    }
  }
  const previousLiberator = stateDir && join(stateDir, 'liberator-turntable.png');
  if (previousLiberator && existsSync(previousLiberator)) {
    for (const key of ['anvlliberator', 'anvilliberator', 'liberator']) {
      if (!ships.has(key)) ships.set(key, { id: 'liberator', reference: '' });
    }
  }
  const ids = new Set([...ships.values()].map(({ id }) => id));
  return {
    lookup(ship) {
      return ships.get(shipKey(ship.className)) ?? ships.get(shipKey(ship.name));
    },
    read(id) {
      if (!directory || !ids.has(id)) return null;
      try {
        const path = join(directory, id + '.png');
        const source = id === 'liberator' && previousLiberator && !existsSync(path) ? previousLiberator : path;
        return readFileSync(source);
      } catch (error) {
        if (error.code !== 'ENOENT') console.error('Could not read a local ship silhouette.');
        return null;
      }
    },
  };
}
