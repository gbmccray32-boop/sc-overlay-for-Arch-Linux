import { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';
import { shipKey } from './ship-turntables.mjs';

const modelId = /^[a-z0-9]{1,64}$/;
const manufacturer = /^(?:aegis(?: dynamics)?|anvil(?: aerospace)?|crusader(?: industries)?|drake(?: interplanetary)?|roberts space industries|rsi|argo(?: astronautics)?|origin(?: jumpworks)?|misc|mirai|esperia|gatac|consolidated outland|tumbril|banu|aopoa|kruger|greycat)\s+/i;

export function openShipModels(stateDir) {
  if (!stateDir) return null;
  const directory = join(stateDir, 'ship-models');
  let index;
  try {
    index = JSON.parse(readFileSync(join(directory, 'index.json'), 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') console.error('Could not read the local Showroom model index.');
    return null;
  }
  const ids = new Set(Object.keys(index.models ?? {}).filter(id =>
    modelId.test(id) && existsSync(join(directory, id + '.glb'))));
  if (!ids.size) return null;
  const aliases = new Map(Object.entries(index.aliases ?? {}).filter(([key, id]) => modelId.test(key) && ids.has(id)));
  const fleetYardsAliases = new Map(Object.entries(index.fleetYardsAliases ?? {}).filter(([key, id]) => modelId.test(key) && ids.has(id)));
  const viewer = buildSync({
    entryPoints: [fileURLToPath(new URL('./ship-model-viewer.mjs', import.meta.url))],
    bundle: true, minify: true, format: 'esm', target: 'safari16', write: false, legalComments: 'inline',
  }).outputFiles[0].contents;
  return {
    viewer,
    lookup(ship, schematic) {
      const classKey = shipKey(ship.className);
      const name = ship.name?.replace(manufacturer, '');
      const fleetYards = fleetYardsAliases.get(shipKey(name)) ?? fleetYardsAliases.get(classKey);
      if (fleetYards) return fleetYards;
      // The 600i Explorer and Touring can share the generic ORIG_600i class.
      if (classKey === 'orig600i' && shipKey(name) === '600iexplorer') {
        const explorer = aliases.get('600iexplorer') ?? '600iexplorer';
        if (ids.has(explorer)) return explorer;
      }
      for (const key of [ship.className, ship.name, name, schematic?.id]) {
        const normalized = shipKey(key);
        const id = aliases.get(normalized) ?? normalized;
        if (ids.has(id)) return id;
      }
      return null;
    },
    fleetYardsSlug(id) {
      const slug = index.fleetYards?.[id] ?? (id === 'fleetyardsliberator' ? 'anvl-liberator' : null);
      return typeof slug === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ? slug : null;
    },
    read(id) {
      return ids.has(id) ? readFile(join(directory, id + '.glb')).catch(() => null) : null;
    },
  };
}
