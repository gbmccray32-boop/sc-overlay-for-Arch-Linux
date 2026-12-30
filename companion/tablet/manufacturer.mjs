import { readFileSync } from 'node:fs';

const manufacturers = [
  ['drake', 'DRAK', 'Drake Interplanetary'],
  ['anvil', 'ANVL', 'Anvil Aerospace'],
  ['greys', 'GLSN', 'Grey’s Market'],
  ['esperia', 'ESPR', 'Esperia'],
  ['misc', 'MISC', 'Musashi Industrial and Starflight Concern'],
  ['banu', 'BANU', 'Banu'],
  ['gatac', 'GAMA', 'Gatac Manufacture'],
  ['mirai', 'MRAI', 'Mirai'],
  ['origin', 'ORIG', 'Origin Jumpworks', 'Origin Jumpworks GmbH'],
  ['aegis', 'AEGS', 'Aegis Dynamics'],
  ['crusader', 'CRUS', 'Crusader Industries'],
  ['rsi', 'RSI', 'Roberts Space Industries'],
  ['kruger', 'KRIG', 'Kruger Intergalactic', 'Krüger Intergalactic', 'Krüger'],
  ['argo', 'ARGO', 'Argo Astronautics'],
  ['cnou', 'CNOU', 'Consolidated Outland', 'C.O.'],
];

export const tabletManufacturerThemes = manufacturers.map(([id, , name]) => ({ id, name }));

const normalize = (name) => name?.trim().toLowerCase().replace(/[.'’]/g, '').replace(/\s+/g, ' ');
const byName = new Map(manufacturers.flatMap(([id, , name, ...aliases]) =>
  [id, name, ...aliases].map((alias) => [normalize(alias), { id, name }])));
const byCode = new Map(manufacturers.map(([id, code, name]) => [code, { id, name }]));

export function manufacturerTheme(vehicle) {
  if (vehicle.type !== 'VEHICLE_TYPE_SPACESHIP') return null;
  return byName.get(normalize(vehicle.manufacturer)) ??
    byCode.get(/^([A-Z]+)_/i.exec(vehicle.class_name)?.[1].toUpperCase()) ?? null;
}

const overlay = new URL('../../overlay/', import.meta.url);

export function loadTabletWindowStyles() {
  return ['widget-theme.css', 'skins.css', 'trinkets.css']
    .map(file => readFileSync(new URL(file, overlay), 'utf8')).join('\n');
}

const windowArt = new Map([
  ...['Inter-latin', 'Inter-latin-ext', 'SpaceGrotesk-latin', 'SpaceGrotesk-latin-ext']
    .map(name => ['fonts/' + name + '.woff2', 'font/woff2']),
  ...['tape-tl', 'tape-br', 'anvil-bolt-tl', 'anvil-screw-br'].map(name => [name + '.webp', 'image/webp']),
  ...['cog-argo-tl', 'cog-argo-br', 'cog-misc-tl', 'cog-misc-br', 'greys-corner-tl', 'greys-corner-br']
    .map(name => [name + '.png', 'image/png']),
  ...manufacturers.map(([id]) => ['logos/' + id + '.png', 'image/png']),
].map(([file, type]) => ['/' + file, { file, type }]));

export function readTabletWindowArt(path) {
  const art = windowArt.get(path);
  if (!art) return null;
  try { return { type: art.type, bytes: readFileSync(new URL(art.file, overlay)) }; }
  catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}
