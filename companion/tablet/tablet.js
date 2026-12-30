const byId = (id) => document.getElementById(id);
const set = (id, content) => {
  const node = byId(id);
  const value = String(content ?? '');
  if (node.textContent !== value) node.textContent = value;
};
const isHudPreview = document.body.hasAttribute('data-hud-preview');
const missing = '—';
const units = (value, suffix, scale = 1) =>
  Number.isFinite(value) ? Math.round(value * scale) + suffix : missing;
const enumLabel = (value, prefix) =>
  value && !value.endsWith('_UNSPECIFIED') ? value.replace(prefix, '').replaceAll('_', ' ').toLowerCase() : missing;

let layoutKey = '';
let lastLayout;
let lastLayoutPreset;
let readouts = [];
const cards = new Map([...document.querySelectorAll('[data-panel]')].map((card) => [card.dataset.panel, card]));
const canvas = byId('cards');
const hudShell = byId('hud-shell');
const playerPanel = byId('player-panel');
const playerStats = byId('player-stats');
const updatePlayer = createPlayerViewer(byId('player-model'), byId('player-model-credit'), { showAnimationStatus: false });
const shipModelCredit = byId('ship-model-credit');
const armorPicker = byId('player-armor');
const outfitDialog = byId('player-outfit-dialog');
const modelArea = playerPanel.querySelector('.player-suit-model');
let outfitName = 'Editor outfit';
let modelTap;

function openOutfitName() {
  set('player-outfit-name', outfitName);
  if (!outfitDialog.open) outfitDialog.showModal();
}
modelArea.addEventListener('pointerdown', event => {
  if (event.target.id === 'player-model' && event.isPrimary && event.button === 0) {
    modelTap = { id: event.pointerId, x: event.clientX, y: event.clientY };
  }
});
modelArea.addEventListener('pointermove', event => {
  if (modelTap?.id === event.pointerId && Math.hypot(event.clientX - modelTap.x, event.clientY - modelTap.y) > 8) {
    modelTap = undefined;
  }
});
modelArea.addEventListener('pointerup', event => {
  if (event.target.id === 'player-model' && modelTap?.id === event.pointerId &&
      Math.hypot(event.clientX - modelTap.x, event.clientY - modelTap.y) <= 8) openOutfitName();
  modelTap = undefined;
});
modelArea.addEventListener('pointercancel', () => { modelTap = undefined; });
modelArea.addEventListener('keydown', event => {
  if (event.target.id === 'player-model' && ['Enter', ' '].includes(event.key)) {
    event.preventDefault();
    openOutfitName();
  }
});
byId('player-outfit-close').addEventListener('click', () => outfitDialog.close());
let armorId = '';
let armorOptions = '';
try { armorId = localStorage.getItem('archverse-armor-set') ?? ''; } catch {}
function rememberArmor(id) {
  armorId = id;
  try {
    if (id) localStorage.setItem('archverse-armor-set', id);
    else localStorage.removeItem('archverse-armor-set');
  } catch {}
}
armorPicker.addEventListener('change', () => {
  const editorOutfit = !currentData?.tabletPreferences?.defaultArmorSetId && !armorPicker.value;
  rememberArmor(editorOutfit ? 'editor' : armorPicker.value);
  syncPlayerPanel();
});

function syncPlayerPanel() {
  playerPanel.hidden = Boolean(focused) || picker.value !== 'foot' || !currentData;
  byId('player-model-credit-row').hidden = playerPanel.hidden;
  if (playerPanel.hidden && outfitDialog.open) outfitDialog.close();
  if (!playerPanel.hidden) {
    const sets = currentData.armorSets ?? [];
    const base = currentData.outfit ?? {};
    const choices = base.arilAvailable ? [{ id: 'aril', name: 'Aril' }, ...sets] : sets;
    const defaultSet = sets.find(({ id }) => id === currentData.tabletPreferences?.defaultArmorSetId);
    const override = choices.find(({ id }) => id === armorId);
    if (!override && armorId && armorId !== 'editor' && Array.isArray(currentData.armorSets)) rememberArmor('');
    const options = JSON.stringify([defaultSet?.name, choices.map(({ id, name }) => [id, name])]);
    if (options !== armorOptions) {
      armorOptions = options;
      armorPicker.replaceChildren(
        ...(defaultSet ? [new Option('Default · ' + defaultSet.name, '')] : []),
        new Option('Editor outfit', defaultSet ? 'editor' : ''),
        ...choices.map(({ id, name }) => new Option(name, id)),
      );
    }
    armorPicker.value = override?.id ?? (defaultSet && armorId === 'editor' ? 'editor' : '');
    const selected = override ?? (armorId === 'editor' ? undefined : defaultSet);
    byId('player-armor-label').hidden = !choices.length;
    const outfit = selected ? { ...base, gear: selected.gear ?? {}, localModel: selected.id, modelName: selected.name } : base;
    outfitName = selected?.name ?? 'Editor outfit';
    if (outfitDialog.open) set('player-outfit-name', outfitName);
    updatePlayer(outfit);
  }
}
let shipCreditKey = '';
function syncShipModelCredit() {
  const credits = focused || !currentData?.ship ? [] : readouts.map(({ getCredit }) => getCredit?.()).filter(Boolean);
  const credit = credits[0];
  const key = credit ? JSON.stringify(credit) : '';
  if (key === shipCreditKey) return;
  shipCreditKey = key;
  shipModelCredit.replaceChildren();
  shipModelCredit.hidden = !credit;
  if (!credit) return;
  if (credit.reference) shipModelCredit.append('Reference hull: ' + credit.reference + ' · ');
  if (credit.href) {
    const link = document.createElement('a');
    link.href = credit.href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = credit.source;
    shipModelCredit.append(link);
  } else {
    shipModelCredit.append(credit.source);
  }
  shipModelCredit.append(' · Made by the Community · Original assets © Cloud Imperium Rights LLC and Ltd.');
}
const back = byId('back');
let focused = null;
let focusSource;
let wasHidden = false;
const briefPanel = byId('mission-brief');
const briefDetails = byId('mission-brief-details');
let briefRequest;
let briefSignature = '';
let nextBrief = 0;

function clearMissionBrief() {
  briefRequest?.abort();
  briefRequest = undefined;
  briefSignature = '';
  nextBrief = 0;
  briefPanel.hidden = true;
  cards.get('contract').removeAttribute('data-tracker-present');
  briefDetails.replaceChildren();
}

function showMissionTracker() {
  const card = cards.get('contract');
  if (focused !== card) {
    if (!briefPanel.hidden) clearMissionBrief();
    return;
  }
  if (briefPanel.hidden) {
    set('mission-brief-status', 'Loading Mission Tracker…');
    briefPanel.hidden = false;
  }
  if (briefRequest || Date.now() < nextBrief) return;
  const controller = new AbortController();
  briefRequest = controller;
  fetch('/api/mission-tracker', { cache: 'no-store', signal: controller.signal }).then(async response =>
    response.ok ? response.json() : { state: 'unavailable' }
  ).catch(() => ({ state: 'unavailable' })).then(result => {
    if (briefRequest !== controller) return;
    briefRequest = undefined;
    nextBrief = Date.now() + 2000;
    const signature = JSON.stringify(result);
    if (signature === briefSignature) return;
    briefSignature = signature;
    const ready = result.state === 'ready' && Boolean(result.tracker);
    card.toggleAttribute('data-tracker-present', ready);
    set('mission-brief-status', ready ? '' : 'Mission Tracker is unavailable on the PC.');
    if (ready) renderMissionTracker(briefDetails, result.tracker, result.activity);
    else briefDetails.replaceChildren();
  });
}

function showCockpit(restoreFocus = true) {
  if (focused) {
    focused.classList.remove('focus-panel');
    focused.hidden = wasHidden;
  }
  focused = null;
  clearMissionBrief();
  canvas.classList.remove('focused');
  back.hidden = true;
  syncPlayerPanel();
  syncShipModelCredit();
  if (restoreFocus && focusSource?.isConnected) focusSource.focus();
  focusSource = null;
}

function focusPanel(card, source) {
  showCockpit(false);
  wasHidden = card.hidden;
  card.hidden = false;
  focused = card;
  focusSource = source;
  card.classList.add('focus-panel');
  canvas.classList.add('focused');
  back.hidden = false;
  back.focus();
  syncPlayerPanel();
  syncShipModelCredit();
  showMissionTracker();
}

back.addEventListener('click', () => showCockpit());
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && focused) showCockpit();
});
const missionCard = cards.get('contract');
const missionButton = byId('open-mission-tracker');
missionButton.addEventListener('click', () => focusPanel(missionCard, missionButton));
for (const card of cards.values()) {
  if (card === missionCard) continue;
  const expand = document.createElement('button');
  expand.type = 'button';
  expand.className = 'expand-panel';
  expand.textContent = 'Expand';
  expand.addEventListener('click', () => focusPanel(card, expand));
  card.prepend(expand);
}

const stockFills = new Set(['#192e34', '#18373d', '#10241e', '#17332e']);
const stockInk = new Set(['#d9f4e8', '#c9ffdc']);

function paint(element, item) {
  if (isHudPreview) element.dataset.previewItem = item.id;
  Object.assign(element.style, {
    left: item.x + '%', top: item.y + '%', width: item.w + '%', height: item.h + '%',
    color: stockInk.has(item.text) ? '' : 'var(--cockpit-ink, ' + item.text + ')',
    opacity: (item.opacity ?? 100) / 100,
    pointerEvents: item.opacity === 0 ? 'none' : '',
  });
  element.toggleAttribute('data-custom-fill', !stockFills.has(item.color));
  if (!stockFills.has(item.color)) element.style.setProperty('--window-fill', item.color);
  element.toggleAttribute('data-window-image', Boolean(item.image));
  if (item.image) element.style.setProperty('--window-image', 'url("/images/' + item.image + '.png")');
}

function positionPlayerTile(layout, presetId) {
  playerStats.replaceChildren();
  playerPanel.removeAttribute('style');
  canvas.after(playerPanel);
  if (presetId !== 'foot' || !layout.design) return;
  const items = layout.design.items;
  const stats = items.filter(({ instrument }) => cockpitInstruments[instrument]?.source === 'person');
  if (!stats.length) return;
  const x = Math.min(...stats.map((item) => item.x));
  const y = Math.min(...stats.map((item) => item.y));
  const right = Math.max(...stats.map((item) => item.x + item.w));
  const bottom = Math.max(...stats.map((item) => item.y + item.h));
  const hiddenPanels = new Set(layout.panels.filter((panel) => !panel.visible).map((panel) => panel.id));
  const overlaps = items.some((item) => !stats.includes(item) && !hiddenPanels.has(item.id) &&
    item.x < right && item.x + item.w > x && item.y < bottom && item.y + item.h > y);
  if (overlaps || right - x < 60 || bottom - y < 35) return;
  Object.assign(playerPanel.style, { left: x + '%', top: y + '%', width: (right - x) + '%', height: (bottom - y) + '%' });
  canvas.append(playerPanel);
}

const systemInstruments = ['speed', 'hull', 'shields', 'hydrogen', 'quantum', 'gear', 'master-mode'];
const navigationInstruments = ['heading', 'altitude', 'vertical-speed', 'quantum-state'];

function flightField(list, label, field) {
  const row = document.createElement('div');
  row.dataset.flightField = field;
  const title = document.createElement('dt');
  title.textContent = label;
  const value = document.createElement('dd');
  row.append(title, value);
  list.append(row);
  return value;
}

function addFlightInstruments(list, kinds, standalone) {
  for (const kind of kinds) {
    if (standalone.has(kind)) continue;
    const definition = cockpitInstruments[kind];
    const stat = createInstrumentReadout(kind);
    const cell = flightField(list, definition.label, definition.field);
    cell.parentElement.dataset.flightStat = kind;
    cell.append(stat.root);
    readouts.push({ field: definition.field, source: 'ship', update: stat.update });
  }
}

function renderInlineFlight(layoutItems, isMfd, standalone) {
  const nav = byId('mfd-navigation');
  const systems = byId('mfd-systems');
  nav.hidden = systems.hidden = true;
  nav.replaceChildren();
  const systemList = systems.querySelector('dl');
  systemList.replaceChildren();
  if (!isMfd) return;
  nav.hidden = false;
  addFlightInstruments(nav, navigationInstruments, standalone);
  for (const [label, field] of [['Destination', 'quantumDestination'], ['ETA', 'quantumEta']]) {
    const value = flightField(nav, label, field);
    readouts.push({ field, source: 'ship', update: raw => { value.textContent =
      field === 'quantumEta' ? units(raw, ' s') : raw || missing; } });
  }
  if (!layoutItems.some(item => item.instrument === 'shields' && item.opacity !== 0)) {
    systems.hidden = false;
    addFlightInstruments(systemList, systemInstruments, standalone);
    readouts.push({ field: 'name', source: 'ship', update: name => set('mfd-ship-name', name || 'No spacecraft telemetry') });
  }
}

function applyLayout(layout, presetId) {
  if (!layout || (layout === lastLayout && presetId === lastLayoutPreset)) return;
  lastLayout = layout;
  lastLayoutPreset = presetId;
  const key = JSON.stringify([presetId, layout.panels, layout.design]);
  if (key === layoutKey) return;
  showCockpit(false);
  for (const readout of readouts) readout.dispose?.();
  readouts = [];
  canvas.querySelectorAll('[data-layout-button], [data-instrument]').forEach((button) => button.remove());
  positionPlayerTile(layout, presetId);
  canvas.classList.toggle('designed', Boolean(layout.design));
  const isMfd = presetId === 'flight-mfd';
  const isFootMfd = presetId === 'foot';
  canvas.classList.toggle('flight-mfd', isMfd);
  hudShell.classList.toggle('mfd', isMfd || isFootMfd);
  hudShell.classList.toggle('on-foot-mfd', isFootMfd);
  canvas.style.backgroundColor = 'var(--cockpit-background, ' + (layout.design?.color ?? 'transparent') + ')';
  canvas.style.backgroundImage = layout.design?.image ? 'url("/images/' + layout.design.image + '.png")' : '';
  for (const panel of layout.panels) {
    const card = cards.get(panel.id);
    if (!card) continue;
    card.hidden = isMfd && panel.id !== 'contract' ? panel.id === 'ship' : !panel.visible;
    card.dataset.width = panel.width;
    card.removeAttribute('style');
    card.removeAttribute('data-window-image');
    card.removeAttribute('data-custom-fill');
    if (isHudPreview) card.removeAttribute('data-preview-item');
    card.querySelector('h2').textContent = { contract: 'Tracked contract', location: 'Location', ship: 'Ship status' }[panel.id];
    canvas.append(card);
  }
  const seen = new Set();
  const items = (layout.design?.items ?? []).filter(item => {
    if (!item.instrument) return !isMfd || !item.target;
    if (seen.has(item.instrument)) return false;
    seen.add(item.instrument);
    return true;
  });
  const standalone = new Set(items.filter(item => item.instrument && item.opacity !== 0).map(item => item.instrument));
  renderInlineFlight(items, isMfd, standalone);
  if (isFootMfd) {
    for (const [kind, definition] of Object.entries(cockpitInstruments)) {
      if (definition.source === 'person' && !items.some((item) => item.instrument === kind)) {
        items.push({ id: 'instrument-' + kind, instrument: kind, label: definition.label });
      }
    }
  }
  for (const item of items) {
    const card = cards.get(item.id);
    if (card) {
      paint(card, item);
      if (isMfd && item.id === 'location' && item.opacity === 0) {
        card.style.opacity = '';
        card.style.pointerEvents = '';
      }
      card.querySelector('h2').textContent = item.label;
    } else if (Object.hasOwn(cockpitInstruments, item.instrument)) {
      const instrument = document.createElement('article');
      instrument.className = 'instrument tablet-window wpanel';
      instrument.dataset.instrument = item.instrument;
      const title = document.createElement('h2');
      title.textContent = item.label;
      const { field, source = 'ship' } = cockpitInstruments[item.instrument];
      const readout = createInstrumentReadout(item.instrument, isMfd || (isFootMfd && source === 'person'));
      instrument.append(title, readout.root);
      readouts.push({ field, source, update: readout.update, dispose: readout.dispose, getCredit: readout.getCredit });
      if (isMfd && item.instrument === 'shields' && item.opacity !== 0) {
        instrument.classList.add('primary-shields');
        const shipName = document.createElement('p');
        shipName.className = 'shield-ship-name';
        instrument.append(shipName);
        const stats = document.createElement('dl');
        stats.className = 'shield-flight-stats';
        addFlightInstruments(stats, systemInstruments, standalone);
        stats.style.setProperty('--system-columns', Math.min(4, Math.max(1, stats.childElementCount)));
        stats.hidden = !stats.childElementCount;
        instrument.append(stats);
        readouts.push({ field: 'name', source: 'ship', update: (name, ship) => {
          const source = readout.root.querySelector('.shield-display')?.dataset.modelSource;
          const hasMesh = source === 'sc-showroom';
          const profile = ship?.className && shieldProfile(ship.className);
          const generated = !hasMesh && (ship?.schematic?.id === 'c1spirit' ||
            ((ship?.className || ship?.schematic) && (!profile || profile[2]?.endsWith('-schematic'))));
          shipName.textContent = name ? name + (generated ? ' · Generated schematic' : '') : 'No spacecraft telemetry';
        } });
      }
      if (isFootMfd && source === 'person') {
        if (item.color) {
          paint(instrument, item);
          for (const property of ['left', 'top', 'width', 'height']) instrument.style[property] = '';
        }
        playerStats.append(instrument);
      } else {
        paint(instrument, item);
        canvas.append(instrument);
      }
    } else if (cards.has(item.target)) {
      const button = document.createElement('button');
      const target = cards.get(item.target);
      button.className = 'tablet-window wpanel';
      button.dataset.layoutButton = item.id;
      button.type = 'button';
      button.textContent = item.label;
      if (item.action !== 'focus') button.setAttribute('aria-pressed', String(!target.hidden));
      button.addEventListener('click', () => {
        if (item.action === 'focus') { focusPanel(target, button); return; }
        target.hidden = !target.hidden;
        canvas.querySelectorAll('[data-layout-button]').forEach((control) => {
          if (control.dataset.target === item.target && control.hasAttribute('aria-pressed')) control.setAttribute('aria-pressed', String(!target.hidden));
        });
      });
      button.dataset.target = item.target;
      paint(button, item);
      canvas.append(button);
    }
  }
  layoutKey = key;
}

let currentData;
const picker = byId('preset');
const modes = { foot: 'On foot', flight: 'Flying', mining: 'Mining & salvage' };
const defaults = { foot: 'foot', flight: 'flight-mfd', mining: 'flight-mfd' };
const retired = ['military', 'civilian', 'industrial'];
let preferred = 'foot';
let activityPresets = { ...defaults };
let lastActivity = null;
let manual = false;
let presetKey = '';
try {
  preferred = localStorage.getItem('archverse-cockpit') ?? preferred;
  if (preferred === 'flying') preferred = 'flight-mfd';
  else if (retired.includes(preferred)) preferred = 'foot';
  const saved = JSON.parse(localStorage.getItem('archverse-activity-presets') ?? '{}');
  for (const mode of Object.keys(modes)) {
    if (typeof saved?.[mode] === 'string') {
      const previous = saved[mode];
      const legacyFlight = previous === 'flying' || (mode === 'mining' && previous === 'foot');
      activityPresets[mode] = legacyFlight ? 'flight-mfd'
        : retired.includes(previous) ? defaults[mode] ?? 'flight-mfd' : previous;
    }
  }
} catch {}

function updatePresets(presets) {
  const entries = Object.entries(presets).map(([id, layout]) => [id, layout.name ?? id[0].toUpperCase() + id.slice(1)]);
  const key = JSON.stringify(entries);
  if (key === presetKey) return;
  picker.replaceChildren(...entries.map(([id, name]) => new Option(name, id)));
  for (const mode of Object.keys(modes)) {
    const control = byId('activity-' + mode);
    const choices = mode === 'mining' ? entries.filter(([id]) => id !== 'foot') : entries;
    control.replaceChildren(new Option('Keep current cockpit', ''), ...choices.map(([id, name]) => new Option(name, id)));
    control.value = Object.hasOwn(presets, activityPresets[mode] ?? '') ? activityPresets[mode] : '';
  }
  presetKey = key;
}

function rememberPreset(id) {
  preferred = id;
  if (!isHudPreview) {
    try { localStorage.setItem('archverse-cockpit', id); } catch {}
  }
}

for (const mode of Object.keys(modes)) {
  byId('activity-' + mode).addEventListener('change', ({ target }) => {
    activityPresets[mode] = target.value;
    try { localStorage.setItem('archverse-activity-presets', JSON.stringify(activityPresets)); } catch {}
    if (currentData?.activity === mode) manual = false;
    if (currentData) render(currentData);
  });
}

picker.addEventListener('change', () => {
  manual = true;
  rememberPreset(picker.value);
  if (currentData) render(currentData);
});

byId('follow-activity').addEventListener('click', () => {
  manual = false;
  if (currentData) render(currentData);
});

const themeButton = byId('manufacturer-theme');
const themeStatus = byId('manufacturer-status');
let followShipTheme = false;
try { followShipTheme = localStorage.getItem('archverse-follow-ship-theme') === 'true'; } catch {}

function applyManufacturerTheme(shipTheme, paired, mfd = false, previewTheme) {
  const follows = isHudPreview || mfd || followShipTheme;
  const theme = isHudPreview ? previewTheme : paired && follows ? shipTheme : null;
  const brand = byId('hud-brand');
  if (theme) {
    if (document.documentElement.dataset.theme !== theme.id) document.documentElement.dataset.theme = theme.id;
    const logo = brand.firstElementChild;
    const path = '/logos/' + theme.id + '.png';
    if (logo.getAttribute('src') !== path) logo.src = path;
  } else if (document.documentElement.dataset.theme) delete document.documentElement.dataset.theme;
  brand.hidden = !theme;
  themeButton.hidden = !paired || mfd;
  themeButton.setAttribute('aria-pressed', String(isHudPreview ? Boolean(theme) : followShipTheme));
  themeStatus.hidden = !paired || !follows;
  const message = theme?.name ?? (mfd ? 'Ship theme · Waiting for a matching ship' : 'Using cockpit colors');
  if (themeStatus.textContent !== message) themeStatus.textContent = message;
}

themeButton.addEventListener('click', () => {
  followShipTheme = !followShipTheme;
  try { localStorage.setItem('archverse-follow-ship-theme', String(followShipTheme)); } catch {}
  if (currentData) render(currentData);
});

function render(data) {
  currentData = data;
  const live = data.state === 'live' && Date.now() - data.updated < 8500;
  const activity = live && Object.hasOwn(modes, data.activity) ? data.activity : null;
  if (activity) {
    if (lastActivity && lastActivity !== activity) manual = false;
    lastActivity = activity;
  }
  byId('preset-control').hidden = !data.presets;
  byId('activity-options').hidden = !data.presets;
  if (data.presets) {
    updatePresets(data.presets);
    const automatic = activity ? activityPresets[activity] : null;
    const hasAutomatic = automatic && Object.hasOwn(data.presets, automatic);
    if (!Object.hasOwn(data.presets, preferred)) {
      manual = false;
      rememberPreset(hasAutomatic ? automatic : 'foot');
    }
    if (!manual && hasAutomatic && automatic !== preferred) rememberPreset(automatic);
    picker.value = preferred;
    byId('follow-activity').disabled = !manual || !hasAutomatic;
    const activityLabel = activity === 'mining'
      ? (data.operations?.operatorMode === 'ACTOR_OPERATOR_MODE_SALVAGE' ? 'Salvage' : 'Mining') : modes[activity];
    set('activity-status', activity ? '· ' + activityLabel + (manual ? ' · Manual' : '') : '');
  }
  applyLayout(data.presets?.[picker.value] ?? data.layout, picker.value);
  syncPlayerPanel();
  set('status', data.previewSample ? 'Sample telemetry' : live ? 'Live telemetry' : ({
    credentials: 'Check the game telemetry passphrase on your PC',
    incompatible: 'This game build does not support the selected SDK',
  }[data.state] || 'Waiting for Star Citizen telemetry'));
  const contract = live ? data.contract : null;
  showMissionTracker();
  set('contract', contract?.title || (live ? 'No tracked contract' : missing));
  set('objective', contract?.objective || '');
  set('progress', contract?.total ? contract.completed + ' / ' + contract.total + ' objectives' : '');
  const seconds = contract?.endsAt ? Math.max(0, Math.ceil((contract.endsAt - Date.now()) / 1000)) : null;
  set('timer', seconds === null ? '' : Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0') + ' remaining');
  set('location', (live && data.location.join(' / ')) || missing);
  const vehicle = live ? data.ship : null;
  const mfd = picker.value === 'flight-mfd';
  const ship = mfd && vehicle?.type !== 'VEHICLE_TYPE_SPACESHIP' ? null : vehicle;
  applyManufacturerTheme(data.shipTheme ?? ship?.theme, data.state !== 'offline' || paired,
    mfd || picker.value === 'foot', data.previewTheme);
  const sources = { ship, person: live ? data.person : null };
  for (const { source, field, update } of readouts) {
    update(sources[source]?.[field], sources[source], data.tabletPreferences?.shipModelSize);
  }
  syncShipModelCredit();
  const locationContext = live ? [data.jurisdiction, data.armistice ? 'Armistice zone' : ''].filter(Boolean).join(' · ') : '';
  set('location-context', locationContext);
  byId('location-context').hidden = !locationContext;
  const showFlight = ship && !mfd && readouts.some(({ source }) => source === 'ship');
  const drive = enumLabel(ship?.quantumState, 'QUANTUM_TRAVEL_STATE_');
  const flightContext = showFlight ? [
    ship.name,
    Number.isFinite(ship.heading) && 'HDG ' + units(ship.heading, '°'),
    Number.isFinite(ship.altitude) && 'ALT ' + units(ship.altitude, ' m'),
    Number.isFinite(ship.verticalSpeed) && 'V/S ' + units(ship.verticalSpeed, ' m/s'),
    drive !== missing && 'QT ' + drive,
    ship.quantumDestination,
    Number.isFinite(ship.quantumEta) && units(ship.quantumEta, ' s'),
  ].filter(Boolean).join(' · ') : '';
  set('flight-context', flightContext);
  byId('flight-context').hidden = !flightContext;
  if (mfd) return;
  set('ship', ship?.name || (live ? 'No vehicle telemetry' : missing));
  byId('instruments').hidden = !ship;
  if (!ship) return;
  set('speed', units(ship.speed, ' m/s'));
  for (const field of ['health', 'shields', 'hydrogen', 'quantum']) set(field, units(ship[field], '%', 100));
  set('gear', enumLabel(ship.gear, 'VEHICLE_COMPONENT_DEPLOYMENT_STATE_'));
  set('mode', enumLabel(ship.mode, 'VEHICLE_MASTER_MODE_'));
}

const wakeButton = byId('keep-awake');
const wakeStatus = byId('wake-status');
const canKeepAwake = typeof navigator.wakeLock?.request === 'function';
let keepAwake = false;
let paired = false;
let pageActive = true;
let pendingWake = false;
let wakeLock;
try { keepAwake = canKeepAwake && localStorage.getItem('archverse-keep-awake') === 'true'; } catch {}

const shouldHoldWake = () => paired && keepAwake && pageActive && document.visibilityState === 'visible';

async function syncWakeLock() {
  wakeButton.hidden = !paired;
  wakeButton.disabled = !canKeepAwake;
  wakeButton.setAttribute('aria-pressed', String(keepAwake));
  wakeStatus.hidden = !paired;
  if (!shouldHoldWake()) {
    const previous = wakeLock;
    wakeLock = undefined;
    if (previous) await previous.release().catch(() => {});
    if (!shouldHoldWake()) {
      wakeStatus.textContent = paired && !canKeepAwake ? 'Use Auto-Lock settings on this device.' : '';
    }
    return;
  }
  if (pendingWake || (wakeLock && !wakeLock.released)) return;
  pendingWake = true;
  wakeStatus.textContent = 'Requesting screen wake lock…';
  try {
    const lock = await navigator.wakeLock.request('screen');
    if (!shouldHoldWake()) {
      await lock.release();
      return;
    }
    wakeLock = lock;
    wakeStatus.textContent = 'Screen awake';
    lock.addEventListener('release', () => {
      if (wakeLock !== lock) return;
      wakeLock = undefined;
      wakeStatus.textContent = shouldHoldWake() ? 'Screen wake lock paused.' : '';
    });
  } catch {
    if (shouldHoldWake()) wakeStatus.textContent = 'Safari could not keep the screen awake.';
  } finally {
    pendingWake = false;
  }
}

function setPaired(value) {
  if (paired === value) return;
  paired = value;
  void syncWakeLock();
}

wakeButton.addEventListener('click', () => {
  keepAwake = !keepAwake;
  try { localStorage.setItem('archverse-keep-awake', String(keepAwake)); } catch {}
  void syncWakeLock();
});
document.addEventListener('visibilitychange', () => { void syncWakeLock(); });
window.addEventListener('pagehide', () => { pageActive = false; void syncWakeLock(); });
window.addEventListener('pageshow', () => { pageActive = true; void syncWakeLock(); });

let pairing = false;
let liveStream;
let streamSettings;
let latestStreamFrame;
let lastStreamFrame = 0;

function showPaired(data) {
  render(data);
  setPaired(true);
  byId('pairing').hidden = true;
  byId('cards').hidden = false;
  byId('hud-shell').hidden = false;
}

function closeTelemetryStream() {
  liveStream?.close();
  liveStream = undefined;
  streamSettings = undefined;
  latestStreamFrame = undefined;
  lastStreamFrame = 0;
}

function openTelemetryStream() {
  if (liveStream || !pageActive || typeof EventSource !== 'function') return;
  const stream = new EventSource('/api/telemetry/stream');
  liveStream = stream;
  stream.addEventListener('settings', event => {
    if (liveStream === stream) streamSettings = JSON.parse(event.data);
  });
  stream.addEventListener('telemetry', event => {
    if (liveStream !== stream || !streamSettings) return;
    latestStreamFrame = JSON.parse(event.data);
    lastStreamFrame = performance.now();
    if (!document.hidden) showPaired({ ...streamSettings, ...latestStreamFrame });
  });
}

async function poll() {
  try {
    if (lastStreamFrame && performance.now() - lastStreamFrame < 1800) return;
    const streamedAtStart = lastStreamFrame;
    const response = await fetch('/api/telemetry', { cache: 'no-store', signal: AbortSignal.timeout(4000) });
    if (response.status === 401) {
      closeTelemetryStream();
      setPaired(false);
      currentData = undefined;
      syncPlayerPanel();
      syncShipModelCredit();
      clearMissionBrief();
      applyManufacturerTheme(null, false);
      byId('pairing').hidden = false;
      byId('preset-control').hidden = true;
      byId('activity-options').hidden = true;
      byId('cards').hidden = true;
      byId('hud-shell').hidden = true;
      set('status', 'Pair your iPad');
    } else if (response.ok) {
      const data = await response.json();
      if (streamedAtStart === lastStreamFrame) showPaired(data);
      openTelemetryStream();
    } else {
      throw new Error('Telemetry unavailable');
    }
  } catch {
    if (!lastStreamFrame || performance.now() - lastStreamFrame >= 1800) {
      render({ state: 'offline', presets: currentData?.presets, layout: currentData?.layout, outfit: currentData?.outfit,
        armorSets: currentData?.armorSets, tabletPreferences: currentData?.tabletPreferences });
      set('status', 'Connection to ArchVerse lost');
    }
  } finally {
    setTimeout(poll, 1000);
  }
}
window.addEventListener('pagehide', closeTelemetryStream);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && streamSettings && latestStreamFrame) showPaired({ ...streamSettings, ...latestStreamFrame });
});
byId('pairing').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (pairing) return;
  pairing = true;
  try {
    const response = await fetch('/pair', {
      method: 'POST', headers: { 'Content-Type': 'text/plain' },
      body: byId('key').value.trim(), signal: AbortSignal.timeout(4000),
    });
    set('pairError', response.ok ? '' : 'Pairing failed. Check the key on your PC.');
    if (response.ok) byId('key').value = '';
  } catch {
    set('pairError', 'Could not connect to ArchVerse.');
  } finally {
    pairing = false;
  }
});
function installHudPreviewEditing() {
  const layer = document.createElement('div');
  layer.className = 'preview-edit-layer';
  layer.hidden = true;
  canvas.append(layer);
  const tiles = new Map();
  let gesture;
  let activePreset;
  let editLayerKey;
  const applyBox = (node, { x, y, w, h }) => Object.assign(node.style, {
    left: x + '%', top: y + '%', width: w + '%', height: h + '%',
  });
  function requestEdit(detail) {
    window.dispatchEvent(new CustomEvent('archverse-preview-edit', { detail }));
  }

  layer.addEventListener('pointerdown', event => {
    const target = event.target.closest('[data-preview-handle]');
    if (!target || event.button !== 0 || gesture) return;
    const box = target.parentElement;
    const { tile, group } = tiles.get(box.dataset.editTile);
    const details = { phase: 'start', preset: activePreset, id: tile.dataset.previewItem, group };
    requestEdit(details);
    if (!details.accepted) return;
    event.preventDefault();
    const { width, height } = canvas.getBoundingClientRect();
    gesture = { ...details, pointer: event.pointerId, x: event.clientX, y: event.clientY,
      width, height, box, tile, move: target.dataset.previewHandle === 'move' };
    for (const entry of tiles.values()) entry.box.toggleAttribute('data-selected', entry.box === box);
    layer.dataset.dragging = gesture.move ? 'move' : 'resize';
    layer.setPointerCapture(event.pointerId);
  });
  layer.addEventListener('pointermove', event => {
    if (gesture?.pointer !== event.pointerId) return;
    const { id, group, preset, move, x, y, width, height, tile, box } = gesture;
    const detail = { phase: 'move', id, group, preset, move,
      dx: 100 * (event.clientX - x) / width, dy: 100 * (event.clientY - y) / height };
    requestEdit(detail);
    if (detail.geometry) {
      applyBox(tile, detail.geometry);
      applyBox(box, detail.geometry);
    }
  });
  for (const eventName of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    layer.addEventListener(eventName, event => {
      if (event.pointerId !== gesture?.pointer) return;
      const { preset } = gesture;
      gesture = undefined;
      delete layer.dataset.dragging;
      requestEdit({ phase: 'end', preset });
    });
  }

  return ({ editing, snap, active, preset }) => {
    activePreset = preset;
    layer.hidden = !editing;
    if (!editing) {
      editLayerKey = undefined;
      return;
    }
    if (gesture) return;
    if (focused) showCockpit(false);
    layer.classList.toggle('snap-grid', snap);
    const key = JSON.stringify([layoutKey, active, playerPanel.hidden]);
    if (key === editLayerKey) return;
    editLayerKey = key;
    const removed = new Set(tiles.keys());
    for (const tile of canvas.children) {
      const group = tile === playerPanel;
      if (tile.hidden || (!group && !tile.dataset.previewItem)) continue;
      const id = group ? 'player-suit' : tile.dataset.previewItem;
      const previous = tiles.get(id);
      const box = previous?.box ?? document.createElement('div');
      const name = tile.querySelector('h2')?.textContent || tile.textContent;
      if (!previous) {
        box.className = 'preview-edit-box';
        box.dataset.editTile = id;
        for (const action of ['Move', 'Resize']) {
          const handle = document.createElement('span');
          handle.dataset.previewHandle = action.toLowerCase();
          handle.setAttribute('aria-hidden', 'true');
          if (action === 'Resize') handle.textContent = '↘';
          box.append(handle);
        }
        layer.append(box);
      }
      box.firstElementChild.title = 'Move ' + name;
      box.lastElementChild.title = 'Resize ' + name;
      box.toggleAttribute('data-selected', !group && id === active);
      for (const key of ['left', 'top', 'width', 'height']) box.style[key] = tile.style[key];
      tiles.set(id, { tile, group, box });
      removed.delete(id);
    }
    for (const id of removed) {
      tiles.get(id).box.remove();
      tiles.delete(id);
    }
  };
}

if (isHudPreview) {
  const updatePreviewEditing = installHudPreviewEditing();
  for (const id of ['preset', 'manufacturer-theme', 'keep-awake', 'activity-foot', 'activity-flight', 'activity-mining']) {
    byId(id).disabled = true;
  }
  wakeButton.hidden = false;
  window.addEventListener('message', ({ origin, source, data }) => {
    if (source !== window.parent || origin !== location.origin || data?.type !== 'archverse-hud-preview') return;
    const { preset, draft, snapshot, theme } = data;
    if (!draft?.panels || typeof preset !== 'string') return;
    const live = snapshot?.state === 'live' && Date.now() - snapshot.updated < 8500;
    const sample = { ship: { type: 'VEHICLE_TYPE_SPACESHIP', name: 'Preview ship',
      shieldFaces: [1, .85, .72, 1] }, person: {} };
    for (const { source = 'ship', field, sample: value } of Object.values(cockpitInstruments)) {
      sample[source][field] = value;
    }
    preferred = preset;
    manual = true;
    render({
      ...snapshot,
      ...(!live && { ...sample, location: ['Stanton', 'Area18'],
        contract: { title: 'Supply run', objective: 'Deliver the cargo', completed: 1, total: 2 },
        state: 'live', updated: Date.now(), previewSample: true }),
      activity: null,
      presets: { [preset]: draft },
      previewTheme: theme === 'current' ? (snapshot?.shipTheme ?? (live ? snapshot.ship?.theme : null)) : theme,
    });
    byId('follow-activity').disabled = true;
    byId('cards').hidden = false;
    byId('hud-shell').hidden = false;
    updatePreviewEditing(data);
  });
} else poll();
