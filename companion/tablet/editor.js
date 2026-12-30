import { fitGrid, snapGeometry } from './grid.mjs';

const get = (id) => document.getElementById(id);
const canvas = get('canvas');
const gridToggle = get('snap-grid');
try { gridToggle.checked = localStorage.getItem('archverse-editor-grid') !== 'off'; } catch {}
function showGrid() { canvas.classList.toggle('snap-grid', gridToggle.checked); }
gridToggle.addEventListener('change', () => {
  try { localStorage.setItem('archverse-editor-grid', gridToggle.checked ? 'on' : 'off'); } catch {}
  showGrid();
});
showGrid();

const displayName = (id) => presets[id]?.name ?? (id[0].toUpperCase() + id.slice(1));
function presetOptions() {
  get('preset').replaceChildren(...Object.keys(presets).map((id) => new Option(displayName(id), id)));
  get('preset').value = currentPreset;
}
const names = { contract: 'Tracked contract', location: 'Location', ship: 'Ship status' };
let layout;
let presets = {};
let currentPreset = 'foot';
let active = 'contract';
let assets = [];
let drag;
const selected = () => layout?.design.items.find((item) => item.id === active);
const note = (value) => { get('status').textContent = value; };
const clamp = (n, min, max) => Math.min(max, Math.max(min, Math.round(n || 0)));
const artwork = (id) => id ? 'url("/images/' + id + '.png")' : 'none';

const hudPreview = get('hud-preview');
const hudPreviewFrame = get('hud-preview-frame');
const hudPreviewFit = get('hud-preview-fit');
const hudPreviewToggle = get('show-hud-preview');
const hudPreviewTheme = get('hud-preview-theme');
const hudPreviewOrientation = get('hud-preview-orientation');
const hudPreviewEdit = get('edit-hud-preview');
let hudPreviewSession;
let hudPreviewData;
let hudPreviewTimer;
let styledDrag;

function resizeHudPreview() {
  const [width, height] = hudPreviewOrientation.value === 'portrait' ? [768, 1024] : [1024, 768];
  const scale = Math.min(1, hudPreviewFit.clientWidth / width);
  Object.assign(hudPreviewFrame.style, { width: width + 'px', height: height + 'px', transform: 'scale(' + scale + ')' });
  hudPreviewFit.style.height = Math.round(height * scale) + 'px';
}

function refreshHudPreview() {
  if (!hudPreviewSession || !hudPreviewData || !layout || styledDrag) return;
  const selectedTheme = hudPreviewTheme.value;
  const theme = selectedTheme === 'current' ? 'current'
    : hudPreviewData.themes.find(entry => entry.id === selectedTheme) ?? null;
  hudPreviewFrame.contentWindow?.postMessage({
    type: 'archverse-hud-preview', preset: currentPreset,
    draft: { ...layout, name: displayName(currentPreset) }, snapshot: hudPreviewData.snapshot, theme,
    editing: hudPreviewEdit.checked, snap: gridToggle.checked, active,
  }, location.origin);
}

async function pollHudPreview(session) {
  try {
    const response = await fetch('/api/hud-preview', { signal: session.signal });
    if (!response.ok) throw new Error();
    const data = await response.json();
    if (session.signal.aborted) return;
    hudPreviewData = data;
    if (hudPreviewTheme.options.length === 2) {
      const manufacturers = document.createElement('optgroup');
      manufacturers.label = 'Manufacturers';
      manufacturers.append(...data.themes.map(({ id, name }) => new Option(name, id)));
      hudPreviewTheme.append(manufacturers);
    }
    get('hud-preview-status').textContent = '';
    refreshHudPreview();
  } catch {
    if (!session.signal.aborted) get('hud-preview-status').textContent = 'Could not load the local HUD preview.';
  } finally {
    if (!session.signal.aborted) hudPreviewTimer = setTimeout(() => void pollHudPreview(session), 1000);
  }
}

hudPreviewFrame.addEventListener('load', () => {
  if (!hudPreviewSession) return;
  hudPreviewFrame.contentWindow.addEventListener('archverse-preview-edit', editStyledTile);
  refreshHudPreview();
});
hudPreviewEdit.addEventListener('change', () => {
  styledDrag = undefined;
  refreshHudPreview();
});
gridToggle.addEventListener('change', refreshHudPreview);
hudPreviewTheme.addEventListener('change', refreshHudPreview);
hudPreviewOrientation.addEventListener('change', resizeHudPreview);
new ResizeObserver(resizeHudPreview).observe(hudPreviewFit);
hudPreviewToggle.addEventListener('click', () => {
  const show = hudPreview.hidden;
  hudPreview.hidden = !show;
  canvas.hidden = show;
  hudPreviewToggle.setAttribute('aria-pressed', String(show));
  for (const tool of document.querySelectorAll('[data-preview-tool]')) tool.hidden = !show;
  if (show) {
    hudPreviewSession = new AbortController();
    hudPreviewFrame.src = '/hud-preview';
    resizeHudPreview();
    get('hud-preview-status').textContent = 'Loading local HUD preview…';
    void pollHudPreview(hudPreviewSession);
  } else {
    clearTimeout(hudPreviewTimer);
    hudPreviewSession.abort();
    hudPreviewSession = undefined;
    styledDrag = undefined;
    hudPreviewFrame.removeAttribute('src');
    renderCanvas();
  }
});

function itemBase(id, label, x, y, w, h) {
  return { id, label, x, y, w, h, target: null, color: '#192632', text: '#eef5fa', image: null };
}

function initialDesign(panels) {
  let x = 2, y = 2;
  return {
    color: '#10171e', image: null,
    items: panels.map(({ id, width }) => {
      const w = width === 'full' ? 96 : 47;
      if (x > 2 && w === 96) { x = 2; y += 32; }
      const card = itemBase(id, names[id], x, y, w, 30);
      x += w + 2;
      if (x > 52) { x = 2; y += 32; }
      return card;
    }),
  };
}

function paint(node, item) {
  Object.assign(node.style, {
    left: item.x + '%', top: item.y + '%', width: item.w + '%', height: item.h + '%',
    backgroundColor: item.color, color: item.text, backgroundImage: artwork(item.image),
    opacity: Math.max(0.12, (item.opacity ?? 100) / 100),
  });
}

const editableItems = () => layout.design.items.filter(item => currentPreset !== 'flight-mfd' || item.id !== 'ship');

function renderCanvas() {
  if (!hudPreview.hidden) {
    styledDrag = undefined;
    refreshHudPreview();
    return;
  }
  const design = layout.design;
  canvas.style.backgroundColor = design.color;
  canvas.style.backgroundImage = artwork(design.image);
  canvas.replaceChildren(...editableItems().map((item) => {
    const node = document.createElement('div');
    node.className = 'item';
    node.dataset.item = item.id;
    node.setAttribute('aria-selected', String(item.id === active));
    node.setAttribute('aria-disabled', String(layout.panels.some((p) => p.id === item.id && !p.visible)));
    const label = document.createElement('span');
    label.textContent = item.label;
    const handle = document.createElement('button');
    handle.type = 'button';
    handle.className = 'resize';
    handle.setAttribute('aria-label', 'Resize ' + item.label);
    handle.textContent = '↘';
    node.append(label);
    if (item.instrument && Object.hasOwn(cockpitInstruments, item.instrument)) {
      const readout = createInstrumentReadout(item.instrument);
      readout.update(cockpitInstruments[item.instrument].sample);
      node.append(readout.root);
    }
    node.append(handle);
    paint(node, item);
    return node;
  }));
}

function controls() {
  const item = selected();
  get('item').replaceChildren(...editableItems().map((entry) => new Option(entry.label || entry.id, entry.id)));
  get('item').value = active;
  for (const id of ['label', 'color', 'text', 'x', 'y', 'w', 'h']) get(id).value = item[id];
  const transparency = 100 - (item.opacity ?? 100);
  get('transparency').value = transparency;
  get('transparency-value').value = transparency + '%';
  get('action').value = item.action ?? 'toggle';
  get('action-row').hidden = !item.target;
  get('duplicate').disabled = Object.keys(presets).length >= 24;
  get('rename-preset').disabled = get('delete-preset').disabled = !currentPreset.startsWith('custom-');
  get('background').value = layout.design.color;
  get('target-row').hidden = !item.target;
  get('remove').hidden = !item.target && !item.instrument;
  get('remove').textContent = item.instrument ? 'Delete instrument' : 'Delete button';
  const mfd = currentPreset === 'flight-mfd';
  get('visible-row').hidden = Boolean(item.target || item.instrument || (mfd && item.id === 'location'));
  if (item.target) get('target').value = item.target;
  else if (!item.instrument) get('visible').checked = layout.panels.find((panel) => panel.id === item.id).visible;
  const full = layout.design.items.length >= 15;
  const used = new Set(layout.design.items.map(item => item.instrument));
  const instrumentPicker = get('instrument-kind');
  const choices = [...instrumentPicker.options];
  for (const option of choices) option.disabled = used.has(option.value);
  if (choices[instrumentPicker.selectedIndex]?.disabled || instrumentPicker.selectedIndex < 0) {
    instrumentPicker.selectedIndex = choices.findIndex(option => !option.disabled);
  }
  get('add-instrument').disabled = full || instrumentPicker.selectedIndex < 0;
  get('add').disabled = full || mfd;
  get('add').hidden = mfd;
  get('save').disabled = !layout.panels.some((panel) => panel.visible);
  get('fit-grid').disabled = false;
  hudPreviewToggle.disabled = false;
}

function render() { controls(); renderCanvas(); }
function select(id) { active = id; render(); }

function setGeometry(item, proposed, move, minimum = { w: 10, h: 8 }) {
  if (gridToggle.checked) {
    Object.assign(item, snapGeometry(item, proposed, move, minimum));
    return;
  }
  if (move) {
    item.x = clamp(proposed.x, 0, 100 - item.w);
    item.y = clamp(proposed.y, 0, 100 - item.h);
  } else {
    item.w = clamp(proposed.w, minimum.w, 100 - item.x);
    item.h = clamp(proposed.h, minimum.h, 100 - item.y);
  }
}

const isPlayerStat = item => cockpitInstruments[item.instrument]?.source === 'person';

function tileBounds(items) {
  const x = Math.min(...items.map(item => item.x));
  const y = Math.min(...items.map(item => item.y));
  return {
    x, y,
    w: Math.max(...items.map(item => item.x + item.w)) - x,
    h: Math.max(...items.map(item => item.y + item.h)) - y,
  };
}

function playerTileMinimum(items, { w, h }) {
  return {
    w: Math.max(60, Math.ceil(w * 10 / Math.min(...items.map(item => item.w)))),
    h: Math.max(35, Math.ceil(h * 8 / Math.min(...items.map(item => item.h)))),
  };
}

function placeTileGroup(items, originals, bounds, box) {
  const left = value => box.x + Math.round((value - bounds.x) * box.w / bounds.w);
  const top = value => box.y + Math.round((value - bounds.y) * box.h / bounds.h);
  items.forEach((item, index) => {
    const { x, y, w, h } = originals[index];
    Object.assign(item, { x: left(x), y: top(y), w: left(x + w) - left(x), h: top(y + h) - top(y) });
  });
}

function editStyledTile({ detail }) {
  if (hudPreview.hidden || !hudPreviewEdit.checked || detail.preset !== currentPreset || !layout) return;
  if (detail.phase === 'end') {
    styledDrag = undefined;
    refreshHudPreview();
    return;
  }

  if (detail.phase === 'start') {
    const items = layout.design.items.filter(detail.group ? isPlayerStat : item => item.id === detail.id);
    if (!items.length) return;
    const bounds = tileBounds(items);
    const minimum = detail.group ? playerTileMinimum(items, bounds) : undefined;
    styledDrag = { items, originals: items.map(item => ({ ...item })), bounds, minimum };
    if (!detail.group) {
      active = items[0].id;
      controls();
    }
    detail.accepted = true;
    return;
  }

  if (!styledDrag || !Number.isFinite(detail.dx) || !Number.isFinite(detail.dy)) return;
  const { items, originals, bounds, minimum } = styledDrag;
  if (!detail.dx && !detail.dy && !styledDrag.moved) return;
  styledDrag.moved = true;
  const { x, y, w, h } = bounds;
  const box = { ...bounds };
  setGeometry(box, { x: x + detail.dx, y: y + detail.dy, w: w + detail.dx, h: h + detail.dy }, detail.move, minimum);
  if (detail.group) {
    const hidden = new Set(layout.panels.filter(panel => !panel.visible).map(panel => panel.id));
    const overlaps = layout.design.items.some(item => !items.includes(item) && !hidden.has(item.id) &&
      item.x < box.x + box.w && item.x + item.w > box.x &&
      item.y < box.y + box.h && item.y + item.h > box.y);
    if (overlaps) return;
  }
  placeTileGroup(items, originals, bounds, box);
  const selectedItem = selected();
  for (const key of ['x', 'y', 'w', 'h']) get(key).value = selectedItem[key];
  detail.geometry = box;
}

canvas.addEventListener('pointerdown', (event) => {
  const node = event.target.closest('[data-item]');
  if (!node || event.button !== 0) return;
  active = node.dataset.item;
  for (const child of canvas.children) child.setAttribute('aria-selected', String(child === node));
  controls();
  const { width, height } = canvas.getBoundingClientRect();
  drag = { node, id: event.pointerId, x: event.clientX, y: event.clientY, width, height,
    initial: { ...selected() }, move: !event.target.closest('.resize') };
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove', (event) => {
  if (drag?.id !== event.pointerId) return;
  const dx = 100 * (event.clientX - drag.x) / drag.width;
  const dy = 100 * (event.clientY - drag.y) / drag.height;
  const { x, y, w, h } = drag.initial;
  const item = selected();
  setGeometry(item, { x: x + dx, y: y + dy, w: w + dx, h: h + dy }, drag.move);
  paint(drag.node, item);
  for (const field of ['x','y','w','h']) get(field).value = item[field];
});
for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  canvas.addEventListener(event, (pointer) => { if (drag?.id === pointer.pointerId) drag = null; });
}

get('fit-grid').addEventListener('click', () => {
  if (!layout) return;
  const hidden = new Set(layout.panels.filter((panel) => !panel.visible).map((panel) => panel.id));
  const visible = layout.design.items.filter((item) => !hidden.has(item.id));
  // The styled On Foot MFD draws its vitals inside one Player Suit window.
  // Reserve that window in the packer, then map its saved readouts into it.
  const preview = !hudPreview.hidden;
  const stats = preview && currentPreset === 'foot' ? visible.filter(isPlayerStat) : [];
  const tiles = visible.filter(item => !stats.includes(item)).map(item =>
    preview && currentPreset === 'flight-mfd' && item.instrument === 'shields' && item.w >= 45 && item.h >= 35
      ? { ...item, minimum: { w: 45, h: 35 } } : item);
  let playerTile;
  if (stats.length) {
    const bounds = tileBounds(stats);
    playerTile = { ...bounds, id: Symbol('Player Suit'), minimum: playerTileMinimum(stats, bounds) };
    tiles.push(playerTile);
  }
  const fitted = fitGrid(tiles);
  if (!fitted) { note('Could not fit the visible items.'); return; }
  for (const item of visible) {
    const box = fitted.boxes.get(item.id);
    if (box) Object.assign(item, box);
  }
  if (playerTile) placeTileGroup(stats, stats, playerTile, fitted.boxes.get(playerTile.id));
  gridToggle.checked = true;
  gridToggle.dispatchEvent(new Event('change'));
  render();
  note(fitted.reduced ? 'Fitted to grid. Some items were resized to fit.' : 'Fitted visible items to the grid.');
});

get('item').addEventListener('change', ({ target }) => select(target.value));
for (const id of ['label', 'color', 'text', 'target', 'action', 'x', 'y', 'w', 'h']) {
  get(id).addEventListener('change', ({ target }) => {
    const item = selected();
    if (!item) return;
    if (['x','y','w','h'].includes(id)) setGeometry(item, { ...item, [id]: Number(target.value) }, id === 'x' || id === 'y');
    else item[id] = target.value;
    render();
  });
}
get('transparency').addEventListener('input', ({ target }) => {
  const item = selected();
  if (!item) return;
  item.opacity = 100 - Number(target.value);
  get('transparency-value').value = target.value + '%';
  renderCanvas();
});
get('visible').addEventListener('change', () => {
  layout.panels.find((panel) => panel.id === active).visible = get('visible').checked;
  render();
});
get('background').addEventListener('input', () => {
  if (!layout) return;
  layout.design.color = get('background').value;
  renderCanvas();
});
get('add').addEventListener('click', () => {
  const id = 'button-' + Date.now().toString(36);
  if (currentPreset === 'flight-mfd') return;
  layout.design.items.push({ ...itemBase(id, 'Toggle ship', 4, 84, 22, 12), target: 'ship' });
  select(id);
});
for (const [source, label] of [['person', 'On foot'], ['ship', 'Flight']]) {
  const group = document.createElement('optgroup');
  group.label = label;
  group.append(...Object.entries(cockpitInstruments)
    .filter(([, definition]) => (definition.source ?? 'ship') === source)
    .map(([kind, definition]) => new Option(definition.label, kind)));
  get('instrument-kind').append(group);
}
get('add-instrument').addEventListener('click', () => {
  const instrument = get('instrument-kind').value;
  if (!instrument || layout.design.items.some(item => item.instrument === instrument)) return;
  const id = 'instrument-' + Date.now().toString(36);
  layout.design.items.push({ ...itemBase(id, cockpitInstruments[instrument].label, 4, 70, 25, 20), instrument });
  select(id);
});
get('remove').addEventListener('click', () => {
  if (!selected()?.target && !selected()?.instrument) return;
  layout.design.items = layout.design.items.filter((item) => item.id !== active);
  select('contract');
});
function applyImage(id) {
  if (!layout) return;
  if (get('destination').value === 'background') layout.design.image = id;
  else selected().image = id;
  renderCanvas();
}
get('clear').addEventListener('click', () => applyImage(null));

function renderAssets() {
  const term = get('search').value.toLowerCase().trim();
  const style = get('filter').value;
  get('assets').replaceChildren(...assets.filter((asset) =>
    (!style || asset.category === style) && (asset.label + ' ' + asset.category).includes(term)
  ).map((asset) => {
    const button = document.createElement('button');
    button.className = 'asset';
    const img = new Image();
    img.src = '/images/' + asset.id + '.png';
    img.alt = '';
    button.append(img, asset.label);
    button.addEventListener('click', () => applyImage(asset.id));
    return button;
  }));
}
for (const id of ['search','filter']) get(id).addEventListener('input', renderAssets);
get('upload').addEventListener('change', async () => {
  const file = get('upload').files[0];
  if (!file || !layout) return;
  try {
    if (file.size > 2 * 1024 * 1024) throw new Error('Choose a PNG smaller than 2 MB.');
    const decoded = await createImageBitmap(file);
    decoded.close();
    const response = await fetch('/api/images', {
      method: 'POST', headers: { 'Content-Type': 'image/png', 'X-Image-Name': file.name.replace(/[^a-zA-Z0-9 ._-]/g, '') }, body: file,
    });
    if (!response.ok) throw new Error(await response.text());
    const asset = await response.json();
    if (!assets.some(({ id }) => id === asset.id)) assets.push(asset);
    get('search').value = '';
    get('filter').value = 'imported';
    renderAssets();
    applyImage(asset.id);
    note('PNG imported locally.');
  } catch (error) {
    note(error.message || 'Could not import the PNG.');
  } finally {
    get('upload').value = '';
  }
});

get('preset').addEventListener('change', ({ target }) => {
  if (!presets[target.value]) { target.value = currentPreset; return; }
  currentPreset = target.value;
  layout = presets[currentPreset];
  layout.design ??= initialDesign(layout.panels);
  active = 'contract';
  render();
  note('Editing ' + target.selectedOptions[0].textContent + '. Save to update this preset on iPad2.');
});

get('duplicate').addEventListener('click', () => {
  get('copy-name').value = displayName(currentPreset) + ' copy';
  get('copy-error').textContent = '';
  get('copy-dialog').showModal();
  get('copy-name').select();
});
get('copy-cancel').addEventListener('click', () => get('copy-dialog').close());
get('copy-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  get('copy-save').disabled = true;
  try {
    const response = await fetch('/api/presets', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source: currentPreset, name: get('copy-name').value, layout }),
    });
    if (!response.ok) throw new Error(await response.text());
    const copy = await response.json();
    currentPreset = copy.id;
    layout = presets[copy.id] = copy.layout;
    presetOptions();
    get('copy-dialog').close();
    render();
    note('Copy saved. Choose ' + copy.layout.name + ' on iPad2.');
  } catch (error) {
    get('copy-error').textContent = error.message;
  } finally {
    get('copy-save').disabled = false;
  }
});
const renameDialog = get('rename-dialog');
const renameName = get('rename-name');
const renameError = get('rename-error');
const renameSave = get('rename-save');
const renameCancel = get('rename-cancel');
get('rename-preset').addEventListener('click', () => {
  renameName.value = displayName(currentPreset);
  renameError.textContent = '';
  renameDialog.showModal();
  renameName.select();
});
renameCancel.addEventListener('click', () => renameDialog.close());
renameDialog.addEventListener('cancel', (event) => {
  if (renameSave.disabled) event.preventDefault();
});
get('rename-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  renameSave.disabled = renameCancel.disabled = true;
  try {
    const response = await fetch('/api/presets?preset=' + encodeURIComponent(currentPreset), {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: renameName.value }),
    });
    if (!response.ok) throw new Error(await response.text());
    const renamed = await response.json();
    layout.name = renamed.name;
    presets[currentPreset].name = renamed.name;
    presetOptions();
    renameDialog.close();
    note('Renamed to “' + renamed.name + '”. The paired iPad updates automatically.');
  } catch (error) {
    renameError.textContent = error.message || 'Could not rename the preset.';
  } finally {
    renameSave.disabled = renameCancel.disabled = false;
  }
});

const deleteDialog = get('delete-dialog');
const deleteConfirm = get('delete-confirm');
const deleteCancel = get('delete-cancel');
get('delete-preset').addEventListener('click', () => {
  get('delete-message').textContent = 'Remove “' + displayName(currentPreset) + '” from the editor and iPad2?';
  get('delete-error').textContent = '';
  deleteDialog.showModal();
});
deleteCancel.addEventListener('click', () => deleteDialog.close());
deleteDialog.addEventListener('cancel', (event) => {
  if (deleteConfirm.disabled) event.preventDefault();
});
get('delete-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  deleteConfirm.disabled = deleteCancel.disabled = true;
  const id = currentPreset;
  const name = displayName(id);
  try {
    const response = await fetch('/api/presets?preset=' + encodeURIComponent(id), { method: 'DELETE' });
    if (!response.ok && response.status !== 404) throw new Error(await response.text());
    delete presets[id];
    currentPreset = 'foot';
    layout = presets[currentPreset];
    layout.design ??= initialDesign(layout.panels);
    active = 'contract';
    presetOptions();
    deleteDialog.close();
    render();
    get('preset').focus();
    note('Removed “' + name + '”. The paired iPad updates automatically.');
  } catch (error) {
    get('delete-error').textContent = error.message || 'Could not delete the preset.';
  } finally {
    deleteConfirm.disabled = deleteCancel.disabled = false;
  }
});

get('save').addEventListener('click', async () => {
  get('save').disabled = true;
  styledDrag = undefined;
  get('preset').disabled = true;
  document.querySelector('main').inert = true;
  get('add').disabled = get('add-instrument').disabled = true;
  get('duplicate').disabled = get('rename-preset').disabled = get('delete-preset').disabled = true;
  note('Saving…');
  try {
    const response = await fetch('/api/layout?preset=' + currentPreset, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(layout),
    });
    if (!response.ok) throw new Error(await response.text());
    layout = await response.json();
    presets[currentPreset] = layout;
    note('Saved. The paired iPad updates automatically.');
  } catch (error) {
    note(error.message || 'Could not save the layout.');
  } finally {
    document.querySelector('main').inert = false;
    get('preset').disabled = false;
    render();
  }
});

Promise.all(['/api/presets', '/api/images'].map(async (path) => {
  const response = await fetch(path);
  if (!response.ok) throw new Error('Could not load the tablet designer.');
  return response.json();
})).then(([saved, library]) => {
  presets = saved;
  presetOptions();
  layout = presets[currentPreset];
  layout.design ??= initialDesign(layout.panels);
  assets = library;
  render();
  renderAssets();
  note('Drag an item to move it. Drag its corner to resize.');
}).catch((error) => note(error.message));

const modelSizeControl = get('ship-model-size');
const modelSizeValue = get('ship-model-size-value');
const modelSizeStatus = get('ship-model-size-status');
const defaultArmorControl = get('default-armor-set');
const defaultArmorStatus = get('default-armor-status');
let tabletPreferences;
let armorSetsReady = false;

function updateDefaultArmorControl() {
  if (!tabletPreferences || !armorSetsReady) return;
  const id = tabletPreferences.defaultArmorSetId;
  defaultArmorControl.value = [...defaultArmorControl.options].some(option => option.value === id) ? id : '';
  defaultArmorControl.disabled = false;
}

async function saveTabletPreference(key, value, control, status) {
  control.disabled = true;
  status.textContent = 'Saving…';
  try {
    const response = await fetch('/api/tablet-preferences', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ [key]: value }),
    });
    if (!response.ok) throw new Error(await response.text() || 'Could not save the tablet preference.');
    const saved = await response.json();
    tabletPreferences[key] = saved[key];
    status.textContent = 'Saved to iPad2.';
  } catch (error) {
    status.textContent = error.message;
  } finally {
    control.disabled = false;
  }
}

fetch('/api/tablet-preferences').then(response => {
  if (!response.ok) throw new Error();
  return response.json();
}).then(saved => {
  tabletPreferences = saved;
  modelSizeControl.value = saved.shipModelSize;
  modelSizeValue.value = saved.shipModelSize + '%';
  modelSizeControl.disabled = false;
  updateDefaultArmorControl();
}).catch(() => {
  modelSizeStatus.textContent = defaultArmorStatus.textContent = 'Could not load tablet preferences.';
});

modelSizeControl.addEventListener('input', () => { modelSizeValue.value = modelSizeControl.value + '%'; });
modelSizeControl.addEventListener('change', async () => {
  await saveTabletPreference('shipModelSize', modelSizeControl.valueAsNumber, modelSizeControl, modelSizeStatus);
  modelSizeControl.value = tabletPreferences.shipModelSize;
  modelSizeValue.value = modelSizeControl.value + '%';
});
defaultArmorControl.addEventListener('change', async () => {
  await saveTabletPreference('defaultArmorSetId', defaultArmorControl.value, defaultArmorControl, defaultArmorStatus);
  updateDefaultArmorControl();
});

const armorSetName = get('armor-set-name');
const armorSetZip = get('armor-set-zip');
const armorSetImport = get('import-armor-set');
const armorSetStatus = get('armor-set-status');
const armorSetList = get('armor-set-list');

const armorDialog = get('edit-armor-set');
const renameArmorName = get('rename-armor-name');
const armorEditError = get('edit-armor-error');
const armorEditCancel = get('edit-armor-cancel');
const armorEditSubmit = get('edit-armor-submit');
let armorEdit;

function showArmorSet(entry) {
  const item = document.createElement('li');
  const name = document.createElement('span');
  const defaultOption = new Option(entry.name, entry.id);
  defaultArmorControl.add(defaultOption);
  const updateName = (next) => {
    entry = next;
    name.textContent = entry.name;
    defaultOption.text = entry.name;
    for (const button of buttons) button.setAttribute('aria-label', button.textContent + ' ' + entry.name);
  };
  const load = document.createElement('button');
  load.type = 'button';
  load.textContent = 'Load into editor';
  load.addEventListener('click', () => void loadSavedOutfit(entry.id));
  const actions = ['Rename', 'Delete'].map((action) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = action;
    button.addEventListener('click', () => {
      const deleting = action === 'Delete';
      armorEdit = { entry, item, updateName, deleting };
      get('edit-armor-title').textContent = action + ' armor set';
      get('rename-armor-label').hidden = deleting;
      renameArmorName.required = !deleting;
      renameArmorName.value = entry.name;
      const message = get('delete-armor-message');
      message.hidden = !deleting;
      message.textContent = 'Delete “' + entry.name + '” from this PC and iPad2?';
      armorEditError.textContent = '';
      armorEditSubmit.textContent = deleting ? 'Delete set' : 'Save name';
      armorDialog.showModal();
      if (deleting) armorEditCancel.focus();
      else renameArmorName.select();
    });
    return button;
  });
  const buttons = [load, ...actions];
  updateName(entry);
  item.append(name, ...buttons);
  armorSetList.append(item);
}

armorEditCancel.addEventListener('click', () => armorDialog.close());
armorDialog.addEventListener('cancel', (event) => {
  if (armorEditSubmit.disabled) event.preventDefault();
});
get('edit-armor-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const { entry, item, updateName, deleting } = armorEdit;
  armorEditSubmit.disabled = armorEditCancel.disabled = true;
  armorEditError.textContent = '';
  try {
    const query = new URLSearchParams({ id: entry.id });
    if (!deleting) query.set('name', renameArmorName.value);
    const response = await fetch('/api/armor-sets?' + query, { method: deleting ? 'DELETE' : 'PATCH' });
    if (!response.ok && response.status !== 404) throw new Error(await response.text());
    if (response.status === 404 || deleting) {
      item.remove();
      [...defaultArmorControl.options].find(option => option.value === entry.id)?.remove();
      updateDefaultArmorControl();
      armorSetStatus.textContent = response.status === 404 ? 'This armor set is already gone.' : 'Deleted “' + entry.name + '”.';
      armorDialog.close();
      (armorSetList.querySelector('button') ?? armorSetImport).focus();
    } else {
      const renamed = await response.json();
      updateName(renamed);
      armorSetStatus.textContent = 'Renamed to “' + renamed.name + '”.';
      armorDialog.close();
    }
  } catch (error) {
    armorEditError.textContent = error.message || 'Could not update the armor set.';
  } finally {
    armorEditSubmit.disabled = armorEditCancel.disabled = false;
  }
});

fetch('/api/armor-sets').then((response) => {
  if (!response.ok) throw new Error();
  return response.json();
}).then((sets) => {
  sets.forEach(showArmorSet);
  armorSetsReady = true;
  updateDefaultArmorControl();
  armorSetImport.disabled = false;
}).catch(() => { armorSetStatus.textContent = 'The local armor set library is unavailable.'; });

armorSetZip.addEventListener('change', () => {
  armorSetName.disabled = armorSetZip.files.length > 1;
});

armorSetImport.addEventListener('click', async () => {
  const files = [...armorSetZip.files];
  const name = files.length === 1 ? armorSetName.value.trim() : '';
  if (!files.length) {
    armorSetStatus.textContent = 'Choose one or more Blender export ZIPs.';
    return;
  }
  const errors = get('armor-import-errors');
  errors.replaceChildren();
  errors.hidden = true;
  armorSetImport.disabled = armorSetZip.disabled = armorSetName.disabled = true;
  const added = [];
  let skipped = 0;
  for (const [index, file] of files.entries()) {
    armorSetStatus.textContent = 'Preparing ' + (index + 1) + ' of ' + files.length + ' · ' + file.name;
    try {
      if (!/\.zip$/i.test(file.name) || file.size > 512 * 1024 * 1024) {
        throw new Error('Choose a ZIP under 512 MB.');
      }
      const response = await fetch('/api/armor-sets?' + new URLSearchParams({ name }), {
        method: 'POST', headers: { 'Content-Type': 'application/zip' }, body: file,
      });
      if (!response.ok) throw new Error(await response.text() || 'Could not import the armor set.');
      const entry = await response.json();
      if (entry.alreadyImported) skipped++;
      else {
        showArmorSet(entry);
        added.push(entry.name);
      }
    } catch (error) {
      const item = document.createElement('li');
      item.textContent = file.name + ' · ' + error.message;
      errors.append(item);
      errors.hidden = false;
    }
  }
  const failed = errors.children.length;
  if (files.length === 1 && added.length) {
    armorSetStatus.textContent = added[0] + ' is ready in the On Foot MFD armor picker.';
  } else {
    armorSetStatus.textContent = added.length + ' imported · ' + skipped + ' already in library · ' + failed + ' failed';
  }
  armorSetZip.value = '';
  if (!failed) armorSetName.value = '';
  armorSetImport.disabled = armorSetZip.disabled = armorSetName.disabled = false;
});

const builder = get('armor-builder-form');
const builderName = get('armor-builder-name');
const builderStatus = get('armor-builder-status');
const builderSave = get('armor-builder-save');
const builderFields = get('armor-builder-fields');
const builderSection = get('outfit-editor');
const builderSlots = { undersuit: 'Undersuit', helmet: 'Helmet', armor: 'Torso',
  arms: 'Arms', legs: 'Legs', backpack: 'Backpack' };
const builderControls = Object.entries(builderSlots).map(([slot, caption]) => {
  const label = document.createElement('label');
  const control = document.createElement('select');
  control.id = 'armor-builder-' + slot;
  control.setAttribute('aria-label', caption);
  control.required = slot === 'undersuit';
  control.disabled = true;
  label.append(caption, control);
  get('armor-builder-slots').append(label);
  return [slot, control];
});

let builderSources = [];
const builderFilter = get('armor-builder-filter');
const builderRig = get('armor-builder-rig');
let builderBusy = false;
let loadedArmor;
function updateBuilderSave() {
  builderFields.disabled = builderBusy;
  builderSave.disabled = builderBusy || !get('armor-builder-undersuit').value || !builderName.value.trim();
}
function showBuilderPieces() {
  const search = builderFilter.value.trim().toLowerCase();
  const sources = builderSources.filter(source => source.rig === builderRig.value);
  for (const [slot, control] of builderControls) {
    const previous = control.value;
    const choices = sources.filter(source => source.gear[slot] &&
      (source.id === previous || source.gear[slot].name.toLowerCase().includes(search)));
    const original = loadedArmor?.rig === builderRig.value && loadedArmor.gear[slot];
    const options = choices.map(source => new Option(source.gear[slot].name, source.id));
    if (original) options.unshift(new Option(original.name + ' · saved', loadedArmor.id));
    control.replaceChildren(new Option(slot === 'undersuit' ? 'Choose an undersuit' : 'None', ''), ...options);
    if (options.some(option => option.value === previous)) control.value = previous;
    control.disabled = !options.length && !previous;
  }
  updateBuilderSave();
}
builderFilter.addEventListener('input', showBuilderPieces);
builderRig.addEventListener('change', () => {
  builderFilter.value = '';
  showBuilderPieces();
  queueStandingPreview();
});
for (const [, control] of builderControls) control.addEventListener('change', queueStandingPreview);
builder.addEventListener('input', updateBuilderSave);

async function loadBuilder() {
  builderStatus.textContent = 'Loading local SC Dressing Room pieces…';
  try {
    const response = await fetch('/api/armor-parts');
    if (!response.ok) throw new Error('Could not load the local armor pieces.');
    builderSources = (await response.json()).filter(source => source.catalog === 'sc-dressing-room');
    const name = source => Object.values(source.gear)[0].name;
    builderSources.sort((a, b) => name(a).localeCompare(name(b)));
    const rigs = [...new Set(builderSources.filter(source => source.gear.undersuit).map(source => source.rig))];
    builderRig.replaceChildren(...['rig:male', 'rig:female'].filter(rig => rigs.includes(rig)).map(rig => new Option(
      rig === 'rig:male' ? 'Male' : 'Female', rig)));
    builderRig.disabled = rigs.length < 2;
    builderFilter.disabled = !rigs.length;
    showBuilderPieces();
    builderStatus.textContent = rigs.length ? '' : 'The local SC Dressing Room catalog is unavailable.';
  } catch (error) {
    builderStatus.textContent = error.message;
  }
}

async function loadSavedOutfit(id) {
  if (builderBusy) return;
  cancelStandingPreview();
  builderBusy = true;
  builderSection.scrollIntoView({ block: 'start' });
  builderStatus.textContent = 'Loading the saved outfit…';
  updateBuilderSave();
  await builderLoad;
  try {
    const response = await fetch('/api/armor-sets?' + new URLSearchParams({ id }));
    if (!response.ok) throw new Error(await response.text());
    loadedArmor = await response.json();
    if (![...builderRig.options].some(option => option.value === loadedArmor.rig)) {
      builderRig.add(new Option(loadedArmor.rig === 'rig:female' ? 'Female' : 'Male', loadedArmor.rig));
    }
    builderRig.disabled = builderRig.options.length < 2;
    builderRig.value = loadedArmor.rig;
    builderFilter.value = '';
    showBuilderPieces();
    for (const [slot, control] of builderControls) control.value = loadedArmor.gear[slot] ? loadedArmor.id : '';
    builderName.value = loadedArmor.name.slice(0, 59) + ' copy';
    builderSave.textContent = 'Save as new outfit to iPad2';
    drawOutfit({ localModel: loadedArmor.id, modelName: loadedArmor.name });
    builderStatus.textContent = loadedArmor.gear.undersuit ? 'Loaded ' + loadedArmor.name + '.'
      : 'Loaded ' + loadedArmor.name + '. Choose an undersuit to make a copy.';
  } catch (error) {
    builderStatus.textContent = error.message;
  } finally {
    builderBusy = false;
    updateBuilderSave();
    builderName.focus({ preventScroll: true });
  }
}

function outfitDraft(name) {
  return {
    name,
    sourceId: loadedArmor?.rig === builderRig.value ? loadedArmor.id : undefined,
    parts: Object.fromEntries(builderControls.map(([slot, control]) => [slot, control.value])),
  };
}

let previewTimer;
let previewRequest;
function cancelStandingPreview() {
  clearTimeout(previewTimer);
  previewRequest?.abort();
  previewRequest = undefined;
}

function queueStandingPreview() {
  cancelStandingPreview();
  updateBuilderSave();
  const draft = outfitDraft('Outfit preview');
  if (!draft.parts.undersuit) {
    builderStatus.textContent = 'Choose an undersuit to update the Standing preview.';
    return;
  }
  const request = new AbortController();
  previewRequest = request;
  builderStatus.textContent = 'Updating the Standing preview…';
  previewTimer = setTimeout(async () => {
    try {
      const response = await fetch('/api/armor-sets/preview', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft), signal: request.signal,
      });
      if (!response.ok) throw new Error(await response.text());
      const previewModel = await response.arrayBuffer();
      if (request.signal.aborted) return;
      drawOutfit({ previewModel, modelName: draft.name });
      builderStatus.textContent = 'Standing preview · Unsaved outfit';
    } catch (error) {
      if (!request.signal.aborted) builderStatus.textContent = error.message;
    } finally {
      if (previewRequest === request) previewRequest = undefined;
    }
  }, 160);
}

builder.addEventListener('submit', event => event.preventDefault());
builderSave.addEventListener('click', async () => {
  if (builderSave.disabled || !builder.reportValidity()) return;
  cancelStandingPreview();
  builderBusy = true;
  updateBuilderSave();
  builderStatus.textContent = 'Saving the outfit…';
  try {
    const response = await fetch('/api/armor-sets/assemble', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(outfitDraft(builderName.value.trim())),
    });
    if (!response.ok) throw new Error(await response.text());
    const entry = await response.json();
    showArmorSet(entry);
    updateDefaultArmorControl();
    drawOutfit({ localModel: entry.id, modelName: entry.name });
    builderStatus.textContent = entry.name + ' is ready in the On Foot MFD armor picker.';
  } catch (error) {
    builderStatus.textContent = error.message;
  } finally {
    builderBusy = false;
    updateBuilderSave();
  }
});

const outfitSlots = ['helmet', 'armor', 'boots', 'backpack'];
const outfitStyles = [['standard', 'Standard'], ['stealth', 'Stealth'], ['rescue', 'Rescue'], ['industrial', 'Industrial EVA'], ['none', 'Unequipped']];
const drawOutfit = createPlayerViewer(get('outfit-model'), get('outfit-model-credit'), { showAnimationStatus: false });
const builderLoad = loadBuilder();
let arilAvailable = false;
let arilStandingAvailable = false;
const previewOutfit = (outfit) => {
  cancelStandingPreview();
  drawOutfit({ ...outfit, arilAvailable, arilStandingAvailable });
};
const outfitControls = outfitSlots.map((slot) => [slot, get('outfit-' + slot)]);
const outfitSave = get('save-outfit');
const outfitImport = get('import-outfit');
const chooseIndustrial = get('equip-industrial');
chooseIndustrial.addEventListener('click', () => {
  for (const [, control] of outfitControls) control.value = 'industrial';
  previewOutfit(readOutfit());
  outfitStatus('Unsaved outfit changes');
});
let equippedGear = {};
let outfitReady = false;
const gearLabels = { helmet: 'Helmet', armor: 'Core armor', arms: 'Arms', legs: 'Legs', boots: 'Footwear', backpack: 'Backpack' };
const readOutfit = () => ({
  ...Object.fromEntries(outfitControls.map(([slot, control]) => [slot, control.value])),
  gear: equippedGear,
});
function showEquippedGear() {
  get('equipped-gear').replaceChildren(...Object.entries(equippedGear).map(([slot, entry]) => {
    const row = document.createElement('li');
    const clear = document.createElement('button');
    clear.type = 'button';
    clear.textContent = 'Remove';
    clear.setAttribute('aria-label', 'Remove ' + entry.name);
    clear.addEventListener('click', () => {
      delete equippedGear[slot];
      showEquippedGear();
      previewOutfit(readOutfit());
      outfitStatus('Unsaved outfit changes');
    });
    row.append(gearLabels[slot] + ' · ' + entry.name + ' ', clear);
    return row;
  }));
}
function outfitStatus(message) { get('outfit-status').textContent = message; }

for (const [, control] of outfitControls) {
  control.replaceChildren(...outfitStyles.map(([id, label]) => new Option(label, id)));
  control.disabled = true;
  control.addEventListener('change', () => {
    previewOutfit(readOutfit());
    outfitStatus('Unsaved outfit changes');
  });
}
fetch('/api/outfit').then((response) => {
  if (!response.ok) throw new Error('Could not load the outfit.');
  return response.json();
}).then((outfit) => {
  for (const [slot, control] of outfitControls) {
    control.value = outfit[slot];
    control.disabled = false;
  }
  chooseIndustrial.disabled = false;
  equippedGear = outfit.gear ?? {};
  arilAvailable = outfit.arilAvailable === true;
  arilStandingAvailable = outfit.arilStandingAvailable === true;
  outfitReady = true;
  showEquippedGear();
  if (!builderBusy && !previewRequest && !loadedArmor && !get('armor-builder-undersuit').value) previewOutfit(outfit);
  outfitSave.disabled = outfitImport.disabled = false;
}).catch(() => outfitStatus('Could not load the outfit.'));

outfitImport.addEventListener('change', async () => {
  const file = outfitImport.files[0];
  outfitImport.value = '';
  if (!file || !outfitReady) return;
  if (file.size > 64 * 1024) {
    outfitStatus('Choose a Dressing Room loadout JSON file under 64 KB.');
    return;
  }
  outfitImport.disabled = outfitSave.disabled = true;
  try {
    const response = await fetch('/api/outfit/import', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: file,
    });
    if (!response.ok) throw new Error(await response.text() || 'Could not import the loadout.');
    const { gear, skipped } = await response.json();
    equippedGear = gear;
    showEquippedGear();
    previewOutfit(readOutfit());
    const count = Object.keys(gear).length;
    const ignored = skipped ? ' Skipped ' + skipped + ' unsupported ' + (skipped === 1 ? 'entry.' : 'entries.') : '';
    outfitStatus('Imported ' + count + (count === 1 ? ' gear item.' : ' gear items.') + ignored + ' Save outfit to apply it on the iPad.');
  } catch (error) {
    outfitStatus(error.message || 'Could not import the loadout.');
  } finally {
    outfitImport.disabled = outfitSave.disabled = false;
  }
});

outfitSave.addEventListener('click', async () => {
  outfitSave.disabled = outfitImport.disabled = true;
  chooseIndustrial.disabled = true;
  for (const id of ['gear-catalog', 'equipped-gear']) get(id).inert = true;
  for (const [, control] of outfitControls) control.disabled = true;
  try {
    const response = await fetch('/api/outfit', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(readOutfit()),
    });
    if (!response.ok) throw new Error('Could not save the outfit.');
    outfitStatus('Outfit saved locally and sent to the paired iPad.');
  } catch (error) {
    outfitStatus(error.message);
  } finally {
    outfitSave.disabled = outfitImport.disabled = false;
    chooseIndustrial.disabled = false;
    for (const id of ['gear-catalog', 'equipped-gear']) get(id).inert = false;
    for (const [, control] of outfitControls) control.disabled = false;
  }
});

const gearCatalog = get('gear-catalog');
const gearSlot = get('gear-slot');
const gearSearch = get('gear-search');
const gearPrev = get('gear-prev');
const gearNext = get('gear-next');
let gearPage = 1;
let catalogRequest;
let gearDebounce;
gearSlot.replaceChildren(...Object.entries(gearLabels).map(([id, label]) => new Option(label, id)));

function gearCard(item, slot) {
  const card = document.createElement('article');
  card.className = 'gear-card';
  const thumb = document.createElement('div');
  const fallback = document.createElement('a');
  fallback.href = 'https://subliminal.gg/api/fab-img/' + encodeURIComponent(item.id);
  fallback.target = '_blank';
  fallback.rel = 'noopener noreferrer';
  fallback.textContent = 'Look up image';
  fallback.title = 'Open the item image on Subliminal’s site, if available';
  if (item.image) {
    const img = document.createElement('img');
    img.alt = item.name;
    img.loading = 'lazy';
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('error', () => thumb.replaceChildren(fallback), { once: true });
    img.src = item.image;
    thumb.append(img);
  } else thumb.append(fallback);
  const content = document.createElement('div');
  const title = document.createElement('strong');
  title.textContent = item.name;
  const stats = document.createElement('p');
  const protection = (value, type) => value === null ? null : type + ' ' + new Intl.NumberFormat(undefined, {
    style: 'percent', maximumFractionDigits: 1, signDisplay: 'exceptZero',
  }).format(value) + ' damage';
  stats.textContent = [
    item.maker, item.type, item.mass === null ? null : item.mass + ' kg',
    protection(item.physical, 'Physical'), protection(item.energy, 'Energy'),
    item.minTemp === null || item.maxTemp === null ? null : item.minTemp + ' to ' + item.maxTemp + ' °C',
  ].filter(Boolean).join(' · ');
  const select = document.createElement('button');
  select.type = 'button';
  select.textContent = 'Use in outfit';
  select.setAttribute('aria-label', 'Use ' + item.name + ' in outfit');
  select.addEventListener('click', () => {
    if (!outfitReady) return;
    const weight = item.type?.toLowerCase().match(/\b(light|medium|heavy)\b/)?.[1];
    equippedGear[slot] = { id: item.id, name: item.name, ...(weight && { weight }) };
    showEquippedGear();
    previewOutfit(readOutfit());
    outfitStatus('Unsaved outfit changes');
  });
  content.append(title, stats, select);
  card.append(thumb, content);
  return card;
}

async function loadGear() {
  catalogRequest?.abort();
  const request = new AbortController();
  catalogRequest = request;
  const slot = gearSlot.value;
  const filters = new URLSearchParams({ slot, page: gearPage, q: gearSearch.value.trim() });
  gearPrev.disabled = gearNext.disabled = true;
  get('gear-status').textContent = 'Loading armor…';
  get('gear-results').replaceChildren();
  try {
    const response = await fetch('/api/armor-catalog?' + filters, { signal: request.signal });
    if (!response.ok) throw new Error(await response.text());
    const { items, more } = await response.json();
    if (catalogRequest !== request) return;
    get('gear-results').replaceChildren(...items.map((item) => gearCard(item, slot)));
    get('gear-status').textContent = items.length ? 'Page ' + gearPage : 'No matching gear.';
    gearPrev.disabled = gearPage === 1;
    gearNext.disabled = !more;
  } catch (error) {
    if (!request.signal.aborted) {
      get('gear-status').textContent = error.message || 'Could not load armor.';
      gearPrev.disabled = gearPage === 1;
    }
  }
}
gearCatalog.addEventListener('toggle', () => {
  if (gearCatalog.open) void loadGear();
  else catalogRequest?.abort();
});
gearSlot.addEventListener('change', () => { clearTimeout(gearDebounce); gearPage = 1; void loadGear(); });
gearSearch.addEventListener('input', () => {
  clearTimeout(gearDebounce);
  catalogRequest?.abort();
  get('gear-results').replaceChildren();
  gearPrev.disabled = gearNext.disabled = true;
  gearPage = 1;
  gearDebounce = setTimeout(loadGear, 300);
});
gearPrev.addEventListener('click', () => { gearPage--; void loadGear(); });
gearNext.addEventListener('click', () => { gearPage++; void loadGear(); });
