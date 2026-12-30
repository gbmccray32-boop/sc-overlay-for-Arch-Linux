import { randomUUID } from 'node:crypto';
import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tabletManufacturerThemes } from './manufacturer.mjs';

const themes = new Map(tabletManufacturerThemes.map(theme => [theme.id, theme]));
const identity = value => typeof value === 'string' ? value.trim().toLowerCase().slice(0, 500) : '';

export function openShipThemeMemory(directory) {
  const file = directory && join(directory, 'last-ship-theme.json');
  let last = { ship: '', themeId: null };
  if (file) {
    try {
      const saved = JSON.parse(readFileSync(file, 'utf8'));
      last = { ship: identity(saved?.ship), themeId: themes.has(saved?.themeId) ? saved.themeId : null };
    } catch (error) {
      if (error.code !== 'ENOENT') console.warn('Could not read the last MFD ship theme.');
    }
  }

  return {
    read: () => themes.get(last.themeId) ?? null,
    observe(ship) {
      if (ship?.type !== 'VEHICLE_TYPE_SPACESHIP') return;
      const key = identity(ship.className) || identity(ship.name);
      if (!key) return;
      const themeId = themes.has(ship.theme?.id) ? ship.theme.id : key === last.ship ? last.themeId : null;
      if (key === last.ship && themeId === last.themeId) return;
      last = { ship: key, themeId };
      if (!file) return;
      const temporary = file + '.' + randomUUID() + '.tmp';
      try {
        try {
          writeFileSync(temporary, JSON.stringify(last) + '\n', { mode: 0o600, flag: 'wx' });
          renameSync(temporary, file);
        } finally {
          rmSync(temporary, { force: true });
        }
      } catch (error) {
        console.warn('Could not save the last MFD ship theme:', error.code ?? 'storage error');
      }
    },
  };
}
