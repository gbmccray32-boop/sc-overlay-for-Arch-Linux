import { readFileSync } from 'node:fs';
import { loadTabletWindowStyles, readTabletWindowArt } from './manufacturer.mjs';

const page = readFileSync(new URL('./resource.html', import.meta.url), 'utf8')
  .replace('ARCHVERSE_WINDOW_STYLES', () => loadTabletWindowStyles());
const scripts = new Map(['resource.js', 'ore-callout.mjs'].map(file =>
  ['/' + file, { type: 'text/javascript; charset=utf-8', bytes: readFileSync(new URL(file, import.meta.url)) }]));

export function resourcePage(nonce) {
  return page.replace('STYLE_NONCE', nonce);
}

export function resourceStatic(path) {
  return scripts.get(path) ?? readTabletWindowArt(path);
}
