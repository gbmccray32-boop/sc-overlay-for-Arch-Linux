import { readFileSync } from 'node:fs';
import { loadTabletWindowStyles, readTabletWindowArt } from './manufacturer.mjs';

const page = readFileSync(new URL('./ship-controls.html', import.meta.url), 'utf8')
  .replace('ARCHVERSE_WINDOW_STYLES', () => loadTabletWindowStyles());
const script = readFileSync(new URL('./ship-controls.js', import.meta.url));

export function shipControlsPage(nonce) {
  return page.replace('STYLE_NONCE', nonce);
}

export function shipControlsStatic(path) {
  return path === '/ship-controls.js' ? { type: 'text/javascript; charset=utf-8', bytes: script } : readTabletWindowArt(path);
}
