import { randomUUID } from 'node:crypto';
import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const defaults = { shipModelSize: 200, defaultArmorSetId: '' };

function validate(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).some(key => !Object.hasOwn(defaults, key))) {
    throw new Error('Invalid tablet preferences.');
  }
  if (Object.hasOwn(input, 'shipModelSize') &&
      (!Number.isInteger(input.shipModelSize) || input.shipModelSize < 50 || input.shipModelSize > 200)) {
    throw new Error('Choose a ship model size from 50% to 200%.');
  }
  if (Object.hasOwn(input, 'defaultArmorSetId') &&
      (typeof input.defaultArmorSetId !== 'string' || input.defaultArmorSetId.length > 36)) {
    throw new Error('Choose an imported armor set or the editor outfit.');
  }
  return input;
}

export function openTabletPreferences(directory, hasArmorSet = () => false) {
  const file = directory && join(directory, 'tablet-preferences.json');
  let saved = { ...defaults };
  if (file) {
    try {
      saved = { ...defaults, ...validate(JSON.parse(readFileSync(file, 'utf8'))) };
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }

  function read() {
    const { shipModelSize, defaultArmorSetId } = saved;
    return { shipModelSize, defaultArmorSetId: hasArmorSet(defaultArmorSetId) ? defaultArmorSetId : '' };
  }

  return {
    read,
    save(input) {
      const patch = validate(input);
      if (patch.defaultArmorSetId && !hasArmorSet(patch.defaultArmorSetId)) {
        throw new Error('That imported armor set is no longer available.');
      }
      const next = { ...read(), ...patch };
      if (file) {
        const temporary = file + '.' + randomUUID() + '.tmp';
        try {
          writeFileSync(temporary, JSON.stringify(next) + '\n', { mode: 0o600, flag: 'wx' });
          renameSync(temporary, file);
        } finally {
          rmSync(temporary, { force: true });
        }
      }
      saved = next;
      return next;
    },
  };
}
