import { readFileSync } from 'node:fs';
import { loadTabletWindowStyles, readTabletWindowArt } from './manufacturer.mjs';

const page = readFileSync(new URL('./tablet.html', import.meta.url), 'utf8')
  .replace('ARCHVERSE_WINDOW_STYLES', () => loadTabletWindowStyles());
const scripts = new Map(['instruments.js', 'mission-brief.js', 'tablet.js'].map(file => [
  '/' + file, { type: 'text/javascript; charset=utf-8', bytes: readFileSync(new URL(file, import.meta.url)) },
]));

export function tabletPage(nonce, preview = false) {
  const html = page.replace('STYLE_NONCE', nonce);
  return preview ? html.replace('<body>', '<body data-hud-preview>') : html;
}

export function tabletStatic(path) {
  return scripts.get(path) ?? readTabletWindowArt(path);
}

export function tabletShipAsset(path, turntables, shipModels) {
  if (path === '/ship-model-viewer.js') {
    return { type: 'text/javascript; charset=utf-8', read: () => shipModels?.viewer };
  }
  const model = /^\/ship-models\/([a-z0-9]{1,64})\.glb$/.exec(path)?.[1];
  if (model) return { type: 'model/gltf-binary', read: () => shipModels?.read(model) };
  const turntable = path === '/liberator-turntable.png' ? 'liberator'
    : /^\/ship-turntables\/([a-z0-9-]{1,64})\.png$/.exec(path)?.[1];
  if (turntable) return { type: 'image/png', read: () => turntables?.read(turntable) };
  return null;
}
