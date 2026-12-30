import { readFileSync } from 'node:fs';
import { shipKey } from './ship-turntables.mjs';

const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const catalog = readJson('./flight-schematic-catalog.json');
const byName = new Map();
for (const [name, maker, style, dimensions] of catalog) {
  const id = shipKey(name);
  const [length, width, height] = dimensions ?? [];
  const profile = { id, style, ...(dimensions && { size: { length, width, height } }) };
  byName.set(id, profile);
  byName.set(shipKey(maker) + id, profile);
}

const byClass = new Map([
  ['crusspiritc1', byName.get('c1spirit')],
  ['crusc1spirit', byName.get('c1spirit')],
  ['crusspiritc1civilian', byName.get('c1spirit')],
  ['crusspirita1', byName.get('a1spirit')],
]);

// ArchVerse already carries telemetry class aliases for many cargo-capable variants.
const cargoShips = new Map();
try {
  for (const [name, ship] of Object.entries(readJson('../../data/ships.json').ships)) {
    cargoShips.set(shipKey(name), ship);
  }
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
const makers = /^(?:aegis(?: dynamics)?|anvil(?: aerospace)?|crusader(?: industries)?|drake(?: interplanetary)?|rsi|argo|origin|misc|mirai|esperia|gatac|consolidated outland|tumbril|banu|aopoa|kruger|greycat)\s+/i;
const variant = /(?:_bis\d{4}|_(?:paint|livery|collector|exec|tier)(?:_.*)?)$/i;

function byDisplayName(name) {
  const clean = name?.trim().replace(makers, '').replace(/\s+(?:Wikelo.*|\d{4} Best In Show Edition)$/i, '');
  return byName.get(shipKey(name)) ?? byName.get(shipKey(clean));
}

export function shipSchematic(ship) {
  if (!ship || ship.type !== 'VEHICLE_TYPE_SPACESHIP') return null;
  const className = ship.className ?? '';
  const classKey = shipKey(className);
  if (/^crus_(?:spirit_c1|c1_spirit)(?:_|$)/i.test(className)) return byName.get('c1spirit');
  const cargo = cargoShips.get(classKey) ?? cargoShips.get(shipKey(className.replace(variant, '')));
  const profile = byClass.get(classKey) ?? byName.get(classKey) ?? byName.get(shipKey(className.replace(variant, '')))
    ?? byDisplayName(ship.name) ?? byDisplayName(cargo?.displayName);
  if (profile) return profile;

  const id = shipKey(className.replace(variant, '') || ship.name);
  if (!id) return null;
  const style = cargo?.totalScu >= 96 ? 'freight' : 'explorer';
  return { id, style };
}
