import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const MAX_PNG = 2 * 1024 * 1024;
const builtins = [
  ...['military', 'civilian', 'industrial'].flatMap((category) =>
    ['button', 'panel'].map((kind) => ({ id: category + '-' + kind, label: category + ' ' + kind, category, kind }))),
  { id: 'nebula', label: 'Red nebula space', category: 'space', kind: 'background' },
  { id: 'starfield', label: 'Dark starfield space', category: 'space', kind: 'background' },
];

export function createAssets(stateDir) {
  const uploads = stateDir ? join(stateDir, 'images') : null;
  if (uploads) mkdirSync(uploads, { mode: 0o700, recursive: true });
  return {
    list() {
      return [...builtins, ...(uploads ? readdirSync(uploads).filter((name) => /^upload-[a-z0-9-]+\.png$/.test(name)).map((name) => ({
        id: name.slice(0, -4), label: name.slice(7, -17).replaceAll('-', ' '), category: 'imported', kind: 'image',
      })) : [])];
    },
    read(id) {
      if (builtins.some((entry) => entry.id === id)) return readFileSync(new URL('./assets/' + id + '.png', import.meta.url));
      if (!uploads || !/^upload-[a-z0-9-]{1,75}$/.test(id)) return null;
      try { return readFileSync(join(uploads, id + '.png')); }
      catch (error) { if (error.code === 'ENOENT') return null; throw error; }
    },
    add(bytes, name) {
      const width = bytes.length >= 45 ? bytes.readUInt32BE(16) : 0;
      const height = bytes.length >= 45 ? bytes.readUInt32BE(20) : 0;
      if (!uploads || bytes.length > MAX_PNG || bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a' ||
          bytes.subarray(8, 16).toString('hex') !== '0000000d49484452' ||
          bytes.subarray(-12).toString('hex') !== '0000000049454e44ae426082' ||
          !width || !height || width > 4096 || height > 4096 || width * height > 8_400_000) {
        throw new Error('Choose a PNG up to 2 MB and 4096 pixels per side.');
      }
      const slug = (name || 'image').toLowerCase().replace(/\.png$/i, '').replace(/[^a-z0-9]+/g, '-').slice(0, 35) || 'image';
      const id = 'upload-' + slug + '-' + createHash('sha256').update(bytes).digest('hex').slice(0, 12);
      const path = join(uploads, id + '.png');
      if (!existsSync(path)) {
        if (readdirSync(uploads).length >= 32) throw new Error('The local library already has 32 imported images.');
        writeFileSync(path, bytes, { mode: 0o600, flag: 'wx' });
      }
      return this.list().find((entry) => entry.id === id);
    },
  };
}
