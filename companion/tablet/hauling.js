'use strict';

const $ = id => document.getElementById(id);
const storageKey = 'archverse-ipad4-hauling-options';
const fmt = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
const val = (number, suffix = '') => Number.isFinite(number) ? fmt.format(number) + suffix : '—';
let options = { ship: '', startAt: '', objective: 'auec-per-hour', hidden: [], pins: {} };
try {
  const saved = JSON.parse(localStorage.getItem(storageKey) || '{}');
  if (saved && Array.isArray(saved.hidden) && saved.pins && typeof saved.pins === 'object') options = { ...options, ...saved };
} catch {}

let currentPlan;
let request;
let polled = false;
let catalogLoaded = false;
let renamePending = false;
let lists = {};
const openContracts = new Set();
const ship = $('ship');
const start = $('start');
const objective = $('objective');
const placePicker = $('place-id');
const placeName = $('place-name');
objective.value = options.objective;

function node(tag, content, className) {
  const element = document.createElement(tag);
  if (content != null) element.textContent = content;
  if (className) element.className = className;
  return element;
}

function replaceOptions(select, values, selected) {
  const signature = JSON.stringify(values);
  if (lists[select.id] !== signature) {
    select.replaceChildren(...values.map(([value, label]) => new Option(label, value)));
    lists[select.id] = signature;
  }
  if (selected !== undefined) select.value = selected;
}

function fact(name, value) {
  const row = node('div');
  row.append(node('dt', name), node('dd', value));
  return row;
}

function stopItem(stop) {
  const row = node('li', null, 'stop');
  row.append(node('strong', stop.name || 'Unnamed stop'),
    node('div', 'Aboard after stop ' + val(stop.load, ' SCU'), 'detail'));
  const list = node('ul');
  for (const action of stop.actions) {
    list.append(node('li', (action.kind === 'pickup' ? 'Load ' : 'Deliver ') + (action.name || action.title || 'cargo')
      + (action.scu == null ? '' : ' · ' + val(action.scu, ' SCU'))));
  }
  row.append(list);
  return row;
}

function renderRoute(plan) {
  const route = $('route');
  if (!plan.trips.length) {
    route.replaceChildren(node('p', plan.contracts.length || plan.buys.length
      ? 'No route yet. Check the contracts and unrouted cargo below.' : 'Accept a hauling contract in Star Citizen to populate the route.'));
  } else route.replaceChildren(...plan.trips.map((trip, index) => {
    const tripNode = node('section', null, 'card-row');
    tripNode.append(node('h3', 'Trip ' + (index + 1)),
      node('p', 'Estimated ' + val(trip.minutes, ' min') + ' · Peak load ' + val(trip.peak, ' SCU')
        + (trip.unknownScu ? ' or more' : ''), 'detail'));
    const stops = node('ol');
    stops.append(...trip.stops.map(stopItem));
    tripNode.append(stops);
    return tripNode;
  }));
  const pending = $('unrouted');
  pending.replaceChildren(...plan.unrouted.map(item => node('p',
    [item.name, item.place, item.reason].filter(Boolean).join(' · '), 'detail')));
}

function renderContracts(plan) {
  const root = $('contracts');
  const identity = JSON.stringify(plan.contracts);
  if (lists.contracts === identity || root.contains(document.activeElement)) return;
  lists.contracts = identity;
  if (!plan.contracts.length) {
    root.replaceChildren(node('p', 'No active hauling contracts.'));
    return;
  }
  root.replaceChildren(...plan.contracts.map(contract => {
    const details = node('details', null, 'card-row');
    details.open = openContracts.has(contract.id);
    details.addEventListener('toggle', () => details.open ? openContracts.add(contract.id) : openContracts.delete(contract.id));
    const amount = contract.source === 'range' && contract.min != null && contract.max != null
      ? val(contract.min) + '–' + val(contract.max, ' SCU') : val(contract.scu, ' SCU');
    details.append(node('summary', (contract.title || 'Hauling contract') + ' · ' + amount
      + (contract.tracked ? ' · Tracked' : '') + (contract.hidden ? ' · Excluded' : '')));
    if (contract.giver) details.append(node('p', contract.giver, 'detail'));
    const settings = node('div', null, 'contract-controls');
    const include = node('input');
    include.type = 'checkbox';
    include.checked = !options.hidden.includes(contract.id);
    const includeLabel = node('label');
    includeLabel.append(include, ' Include in route');
    include.addEventListener('change', () => {
      const hidden = new Set(options.hidden);
      if (include.checked) hidden.delete(contract.id); else hidden.add(contract.id);
      options.hidden = [...hidden];
      saveOptions();
      void refresh(true);
    });
    const quantity = node('input');
    quantity.type = 'number'; quantity.min = '1'; quantity.max = '100000'; quantity.step = '1';
    quantity.value = options.pins[contract.id] ?? '';
    quantity.placeholder = 'Auto';
    quantity.setAttribute('aria-label', 'Confirmed SCU');
    const amountLabel = node('label');
    amountLabel.append('Confirmed SCU ', quantity);
    quantity.addEventListener('change', () => {
      if (!quantity.reportValidity()) return;
      if (quantity.value) options.pins[contract.id] = Number(quantity.value);
      else delete options.pins[contract.id];
      saveOptions();
      void refresh(true);
    });
    settings.append(includeLabel, amountLabel);
    details.append(settings);
    const legs = node('ul');
    for (const leg of contract.legs) {
      const unit = leg.unit === 'boxes' || leg.unit === 'items' ? leg.unit : 'SCU';
      legs.append(node('li', [leg.commodity, leg.destination, val(leg.delivered) + ' / ' + val(leg.scu, ' ' + unit),
        'Pickup ' + (leg.pickup || 'pending'), 'Delivery ' + (leg.dropoff || 'pending'), leg.boxes].filter(Boolean).join(' · ')));
    }
    details.append(legs);
    return details;
  }));
}

function renderPlan(plan, theme) {
  if (theme?.id) document.documentElement.dataset.theme = theme.id;
  else delete document.documentElement.dataset.theme;
  currentPlan = plan;
  $('facts').replaceChildren(
    fact('Ship', plan.ship?.name || 'Awaiting ship'), fact('Capacity', val(plan.ship?.capacity, ' SCU')),
    fact('To move', val(plan.totals.scu, ' SCU')), fact('Contracts', val(plan.totals.contracts)),
    fact('Estimated run', val(plan.totals.minutes, ' min')),
    fact(plan.rate?.projected ? 'Projected earnings' : 'Earned per hour', val(plan.rate?.auec, ' aUEC/h')));
  const places = Object.entries(plan.locationNames).sort((a, b) => a[1].localeCompare(b[1]));
  const startSelection = polled ? start.value : options.startAt;
  replaceOptions(start, [['', plan.startLabel ? 'Auto · ' + plan.startLabel : 'Auto-detect'], ...places],
    places.some(([id]) => id === startSelection) ? startSelection : '');
  renderRoute(plan);
  renderContracts(plan);
  const cargo = $('cargo');
  const aboard = plan.aboard == null ? null : Math.max(0, plan.aboard - (plan.onPad ?? 0));
  cargo.replaceChildren(node('p', 'In the hold ' + val(aboard, ' SCU') + ' · On the pad ' + val(plan.onPad, ' SCU')));
  if (plan.pack) cargo.append(node('p', plan.pack.fits ? 'Planned cargo fits' : val(plan.pack.unplaced) + ' boxes do not fit', 'detail'));
  for (const grid of plan.ship?.grids ?? []) cargo.append(node('p', grid.name + ' · ' + val(grid.used) + ' / ' + val(grid.capacity, ' SCU'), 'card-row'));
  $('trade-panel').hidden = !plan.buys.length;
  $('buys').replaceChildren(...plan.buys.map(buy => node('li', [buy.name, buy.from + ' → ' + buy.to,
    buy.scu == null ? 'Quantity pending' : val(buy.scu, ' SCU'), buy.reason].filter(Boolean).join(' · '))));
  $('places-panel').hidden = !plan.unnamed.length;
  const placeOptions = plan.unnamed.map(place => [place.id, place.name + (place.role ? ' · ' + place.role : '')]);
  const priorId = placePicker.value;
  replaceOptions(placePicker, placeOptions, placeOptions.some(([id]) => id === priorId) ? priorId : placeOptions[0]?.[0] ?? '');
  if (placePicker.value !== priorId || (document.activeElement !== placeName && !placeName.dataset.dirty)) showPlace();
  polled = true;
}

function showPlace() {
  placeName.value = currentPlan?.unnamed.find(place => place.id === placePicker.value)?.custom || '';
  delete placeName.dataset.dirty;
}
placePicker.addEventListener('change', showPlace);
placeName.addEventListener('input', () => { placeName.dataset.dirty = 'true'; });

async function loadCatalog() {
  if (catalogLoaded) return;
  try {
    const response = await fetch('/api/hauling/catalog', { signal: AbortSignal.timeout(5500) });
    if (!response.ok) return;
    const { ships } = await response.json();
    replaceOptions(ship, [['', 'Use desktop ship or auto-detect'],
      ...ships.map(entry => [entry.id, entry.name + ' · ' + val(entry.capacity, ' SCU')])], options.ship);
    if (ship.selectedIndex < 0) ship.value = '';
    catalogLoaded = true;
  } catch {}
}

function saveOptions() {
  try { localStorage.setItem(storageKey, JSON.stringify(options)); } catch {}
}

async function refresh(force = false) {
  if (document.hidden || (request && !force)) return;
  request?.abort();
  const controller = new AbortController();
  request = controller;
  const timeout = setTimeout(() => controller.abort(), 5500);
  try {
    const { ship: pickedShip, ...rest } = options;
    const response = await fetch('/api/hauling/plan', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...rest, ...(pickedShip && { ship: pickedShip }) }), signal: controller.signal,
    });
    if (request !== controller) return;
    if (response.status === 401) {
      $('status').textContent = 'Return to Mining & Salvage to pair this iPad.';
      $('dashboard').hidden = true;
      return;
    }
    if (!response.ok) throw new Error('Desktop planner unavailable');
    const { plan, theme } = await response.json();
    if (request !== controller) return;
    renderPlan(plan, theme);
    $('dashboard').hidden = false;
    $('status').textContent = 'Connected to the desktop Hauling widget';
    void loadCatalog();
  } catch {
    if (request === controller) $('status').textContent = currentPlan
      ? 'Desktop planner unavailable. Showing the last route.' : 'Waiting for the desktop Hauling widget…';
  } finally {
    clearTimeout(timeout);
    if (request === controller) request = null;
  }
}

$('options').addEventListener('submit', event => {
  event.preventDefault();
  options = { ...options, ship: ship.value, startAt: start.value, objective: objective.value };
  saveOptions();
  void refresh(true);
});

$('place').addEventListener('submit', async event => {
  event.preventDefault();
  if (renamePending || !placePicker.value) return;
  renamePending = true;
  $('result').textContent = 'Saving to the desktop widget…';
  try {
    const result = await fetch('/api/hauling/place', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: placePicker.value, name: placeName.value }), signal: AbortSignal.timeout(7500),
    });
    if (!result.ok) throw new Error('Stop name rejected');
    delete placeName.dataset.dirty;
    $('result').textContent = 'Saved to the desktop Hauling widget.';
    void refresh(true);
  } catch {
    $('result').textContent = 'Could not save the stop name. Try again once the desktop planner is available.';
  } finally {
    renamePending = false;
  }
});

document.addEventListener('visibilitychange', () => { if (!document.hidden) void refresh(true); });
window.addEventListener('pageshow', () => { void refresh(); });
setInterval(() => { void refresh(); }, 4200);
void refresh();
