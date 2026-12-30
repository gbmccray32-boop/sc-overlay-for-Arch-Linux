'use strict';

const $ = id => document.getElementById(id);
const pairing = $('pairing');
const controls = $('controls');
const arm = $('arm');
const label = (value, prefix) => value?.startsWith(prefix) && !value.endsWith('_UNSPECIFIED')
  ? value.slice(prefix.length).toLowerCase().replaceAll('_', ' ').replace(/^./, first => first.toUpperCase()) : '—';
const onOff = value => value == null ? '—' : value ? 'On' : 'Off';
const ratio = value => Number.isFinite(value) ? Math.round(value * 100) + '%' : '—';
let state;
let armed = false;
let pending = false;
let group = '';
let actionKey = '';

function node(tag, content) {
  const element = document.createElement(tag);
  element.textContent = content;
  return element;
}

function renderStatus() {
  const ready = Boolean(state?.context && state.catalogState === 'ready' && state.actions.length);
  arm.disabled = !ready || pending;
  arm.setAttribute('aria-pressed', String(armed));
  arm.textContent = armed ? 'Disarm controls' : 'Arm controls';
  for (const button of $('buttons').children) button.disabled = !ready || !armed || pending;
  $('status').textContent = !state || state.state !== 'live' ? 'Waiting for Star Citizen telemetry.'
    : state.catalogState !== 'ready' ? 'Waiting for the game’s command list.'
    : !state.actions.length ? 'This game build returned no supported ship controls.'
    : !state.context ? 'Take the pilot seat and close game menus to enable ship controls.'
    : armed ? 'Controls armed. Each tap sends one command.' : 'CIG Telemetry live. Arm controls to use the buttons.';
}

function renderCatalog() {
  const commands = state?.actions || [];
  const groups = [...new Set(commands.map(action => action.group))];
  if (!groups.includes(group)) group = groups[0] || '';
  const key = JSON.stringify([group, commands]);
  if (key === actionKey) return;
  actionKey = key;
  $('groups').replaceChildren(...groups.map(name => {
    const button = node('button', name);
    button.type = 'button';
    button.setAttribute('aria-pressed', String(name === group));
    button.addEventListener('click', () => { group = name; renderCatalog(); renderStatus(); });
    return button;
  }));
  $('actions').hidden = !group;
  $('group-name').textContent = group;
  $('buttons').replaceChildren(...commands.filter(action => action.group === group).map(action => {
    const button = node('button', action.label);
    button.type = 'button';
    button.addEventListener('click', event => { if (event.isTrusted) void invoke(action); });
    return button;
  }));
}

function render(next) {
  if (!next?.context || next.context !== state?.context || next.catalogState !== 'ready') armed = false;
  state = next;
  if (next?.theme?.id) document.documentElement.dataset.theme = next.theme.id;
  else if (next) delete document.documentElement.dataset.theme;
  const ship = next?.ship;
  const systems = ship ? next.systems : null;
  const power = ship ? next.power : null;
  $('ship').textContent = ship?.name || '—';
  $('readouts').replaceChildren(...[
    ['Ship power', onOff(power?.powerplants)], ['Thrusters', onOff(power?.engines)],
    ['Shield generators', onOff(power?.shield_generators)], ['Weapons power', onOff(power?.weapons)],
    ['Shields', ratio(ship?.shields)], ['Hull', ratio(ship?.health)],
    ['Doors', label(systems?.doors, 'DOOR_OPEN_STATE_')], ['Locks', label(systems?.locks, 'DOOR_LOCK_STATE_')],
    ['Lights', onOff(systems?.lights)], ['Gear', label(ship?.gear, 'VEHICLE_COMPONENT_DEPLOYMENT_STATE_')],
    ['VTOL', label(systems?.vtol, 'VEHICLE_COMPONENT_DEPLOYMENT_STATE_')],
    ['Master mode', label(ship?.mode, 'VEHICLE_MASTER_MODE_')],
    ['Operator mode', label(ship ? next.operatorMode : '', 'ACTOR_OPERATOR_MODE_')],
  ].map(([name, value]) => {
    const row = node('div', '');
    row.append(node('dt', name), node('dd', value));
    return row;
  }));
  renderCatalog();
  renderStatus();
}

async function send(path, options) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4200);
  try {
    return await fetch(path, { cache: 'no-store', ...options, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

async function invoke(action) {
  if (!armed || !state?.context || pending) return;
  pending = true;
  renderStatus();
  $('result').textContent = action.label + ' · Sending…';
  try {
    const response = await send('/api/ship-command', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: action.id, context: state.context }),
    });
    const data = await response.json();
    $('result').textContent = action.label + ' · ' + (data.message || 'Command unavailable.');
    if (response.status === 401 || response.status === 403) armed = false;
  } catch {
    $('result').textContent = 'No command confirmation. Check the game before trying again.';
  } finally {
    pending = false;
    renderStatus();
  }
}

arm.addEventListener('click', () => {
  if (!state?.context || pending) return;
  armed = !armed;
  $('result').textContent = '';
  renderStatus();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { armed = false; renderStatus(); }
});
pairing.addEventListener('submit', async event => {
  event.preventDefault();
  try {
    const response = await send('/pair', {
      method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: $('key').value.trim(),
    });
    $('pair-error').textContent = response.ok ? '' : 'Pairing failed. Check the iPad3 key.';
    if (response.ok) $('key').value = '';
  } catch {
    $('pair-error').textContent = 'Could not reach ArchVerse.';
  }
});

async function poll() {
  try {
    const response = await send('/api/ship-controls');
    if (response.status === 401) {
      render(null);
      pairing.hidden = false;
      controls.hidden = arm.hidden = true;
      delete document.documentElement.dataset.theme;
      $('status').textContent = 'Pair iPad3 to continue.';
    } else if (response.ok) {
      pairing.hidden = true;
      controls.hidden = arm.hidden = false;
      render(await response.json());
    } else render(null);
  } catch { render(null); }
  setTimeout(poll, 1000);
}
void poll();
