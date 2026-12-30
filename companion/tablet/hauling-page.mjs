import { readFileSync } from 'node:fs';
import { loadTabletWindowStyles } from './manufacturer.mjs';

const page = readFileSync(new URL('./hauling.html', import.meta.url), 'utf8')
  .replace('ARCHVERSE_WINDOW_STYLES', () => loadTabletWindowStyles());
const script = readFileSync(new URL('./hauling.js', import.meta.url));

export const haulingPage = nonce => page.replace('STYLE_NONCE', nonce);

export function haulingStatic(path) {
  if (path === '/hauling.js') return { type: 'text/javascript; charset=utf-8', bytes: script };
  return null;
}
