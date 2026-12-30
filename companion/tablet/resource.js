import { oreCallout } from './ore-callout.mjs';

const byId = id => document.getElementById(id);
const text = (id, value) => { byId(id).textContent = value; };
const pairing = byId('pairing');
const cockpit = byId('cockpit');
const picker = byId('target-picker');
const targets = byId('targets');
const filter = byId('filter');
const format = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
const measurement = (value, unit) => Number.isFinite(value) ? format.format(value) + unit : '—';
const percent = value => measurement(Number.isFinite(value) ? value * 100 : null, '%');
const enumLabel = (value, prefix) => value && !value.endsWith('_UNSPECIFIED')
  ? value.slice(prefix.length).toLowerCase().replaceAll('_', ' ').replace(/^./, first => first.toUpperCase()) : '—';
let scanner;
let saving = false;
let scanAvailable = false;
let targetError = '';
let catalogIdentity = '';
let targetRevision = 0;
let targetFitFrame;
let audioContext;
let lastSpokenScan;
let audioGeneration = 0;
let lastShipTheme;
const oreAudio = byId('ore-audio');
const AudioContextClass = window.AudioContext || window.webkitAudioContext;
const clipBuffers = new Map();
const playingClips = new Set();

function element(tag, value) {
  const item = document.createElement(tag);
  if (value != null) item.textContent = value;
  return item;
}

function readouts(list, fields) {
  const parts = fields.map(([key, value]) => {
    const row = element('div');
    row.append(element('dt', key), element('dd', value));
    return row;
  });
  list.replaceChildren(...parts);
}

function renderTelemetry(data) {
  const live = data.state === 'live' && Date.now() - data.updated < 8500;
  const states = { credentials: 'Check PC telemetry credentials', incompatible: 'Telemetry SDK is incompatible' };
  text('link-status', live ? 'CIG Telemetry live' : states[data.state] || 'Waiting for CIG telemetry');
  const op = live ? data.operations : null;
  const ship = live ? data.ship : null;
  lastShipTheme = data.shipTheme ?? ship?.theme;
  const theme = lastShipTheme?.id;
  if (theme) document.documentElement.dataset.theme = theme;
  else delete document.documentElement.dataset.theme;
  text('mode', enumLabel(op?.operatorMode, 'ACTOR_OPERATOR_MODE_'));
  readouts(byId('operations'), [
    ['Seat', op?.seat || '—'],
    ['Crew role', enumLabel(op?.crewRole, 'ACTOR_CREW_ROLE_')],
    ['Movement', enumLabel(op?.locomotion, 'ACTOR_LOCOMOTION_STATE_')],
    ['Atmosphere', op?.breathable == null ? '—' : op.breathable ? 'Breathable' : 'Unbreathable'],
    ['External temperature', measurement(op?.externalTemperature, ' °C')],
  ]);
  text('vehicle', ship?.name || '—');
  text('location', live ? [...(data.location || []), data.jurisdiction].filter(Boolean).join(' › ') : '');
  readouts(byId('vehicle-data'), [
    ['Speed', measurement(ship?.speed, ' m/s')], ['Heading', measurement(ship?.heading, '°')],
    ['Altitude', measurement(ship?.altitude, ' m')], ['Radar altitude', measurement(op?.radarAltitude, ' m')],
    ['Vertical speed', measurement(ship?.verticalSpeed, ' m/s')], ['Hull', percent(ship?.health)],
    ['Shields', percent(ship?.shields)], ['Hydrogen', percent(ship?.hydrogen)],
    ['Quantum fuel', percent(ship?.quantum)], ['Boost reserves', percent(ship?.boost)],
    ['Gear', enumLabel(ship?.gear, 'VEHICLE_COMPONENT_DEPLOYMENT_STATE_')],
    ['Master mode', enumLabel(ship?.mode, 'VEHICLE_MASTER_MODE_')],
    ['Armistice', !live || data.armistice == null ? '—' : data.armistice ? 'Active' : 'Outside zone'],
  ]);
  const power = byId('power');
  power.hidden = !op?.power;
  readouts(power.querySelector('dl'), Object.entries(op?.power || {}).map(([key, on]) =>
    [key.replaceAll('_', ' ').replace(/^./, first => first.toUpperCase()), on ? 'On' : 'Off']));
}

function scheduleTargetFit() {
  if (targetFitFrame !== undefined) return;
  targetFitFrame = requestAnimationFrame(() => {
    targetFitFrame = undefined;
    const names = [...targets.querySelectorAll('label:not([hidden]) > span')];
    for (const name of names) name.style.fontSize = '';
    const range = document.createRange();
    const sizes = names.map(name => {
      const width = name.clientWidth;
      if (!width) return '';
      range.selectNodeContents(name);
      const textWidth = range.getBoundingClientRect().width;
      if (textWidth <= width) return '';
      const originalSize = Number.parseFloat(getComputedStyle(name).fontSize);
      return (Math.floor(originalSize * (width - 1) / textWidth * 10) / 10) + 'px';
    });
    names.forEach((name, index) => { name.style.fontSize = sizes[index]; });
  });
}

function renderTargets() {
  const identity = JSON.stringify(scanner?.rocks || []);
  if (identity !== catalogIdentity) {
    catalogIdentity = identity;
    targets.replaceChildren(...(scanner?.rocks || []).map(rock => {
      const option = element('label');
      const box = element('input');
      box.type = 'checkbox';
      box.value = rock.name;
      option.append(box, element('span', rock.name));
      option.title = rock.rarity;
      return option;
    }));
    scheduleTargetFit();
  }
  const selected = new Set(scanner?.targets);
  const query = filter.value.trim().toLowerCase();
  let visible = 0;
  for (const option of targets.children) {
    const box = option.firstElementChild;
    option.hidden = !box.value.toLowerCase().includes(query);
    if (!option.hidden) visible++;
    box.checked = selected.has(box.value);
    option.classList.toggle('selected', box.checked);
  }
  picker.disabled = saving || !scanAvailable;
  text('target-status', targetError || (saving ? 'Saving target…' : !scanAvailable ? 'Desktop scanner unavailable.'
    : !visible ? 'No matching resources.' : selected.size ? 'Watching ' + [...selected].join(', ') : 'No targets selected.'));
}

function setOreAudio(on) {
  oreAudio.setAttribute('aria-pressed', String(on));
  text('ore-audio', on ? 'Ore callouts on' : 'Ore callouts muted');
}
oreAudio.addEventListener('click', async () => {
  const generation = ++audioGeneration;
  if (oreAudio.getAttribute('aria-pressed') === 'true') {
    setOreAudio(false);
    for (const clip of playingClips) clip.stop();
    return;
  }
  try {
    audioContext ??= new AudioContextClass();
    await audioContext.resume();
    if (generation !== audioGeneration) return;
    lastSpokenScan = scanner?.scan?.at;
    setOreAudio(true);
  } catch {
    setOreAudio(false);
  }
});

async function announceOre(scan, selected) {
  if (!scan?.at || scan.at === lastSpokenScan) return;
  lastSpokenScan = scan.at;
  if (oreAudio.getAttribute('aria-pressed') !== 'true') return;
  const clips = oreCallout(scan, selected);
  if (!clips) return;
  const generation = ++audioGeneration;
  const buffers = await Promise.all(clips.map(clip => {
    if (!clipBuffers.has(clip)) {
      const load = fetch('/ore-audio/' + clip + '.mp3').then(response => {
        if (!response.ok) throw new Error('Ore voice unavailable');
        return response.arrayBuffer();
      }).then(bytes => audioContext.decodeAudioData(bytes)).catch(() => {
        clipBuffers.delete(clip);
        return null;
      });
      clipBuffers.set(clip, load);
    }
    return clipBuffers.get(clip);
  }));
  if (generation !== audioGeneration || audioContext.state !== 'running' || buffers.some(buffer => !buffer)) return;
  for (const clip of playingClips) clip.stop();
  let start = audioContext.currentTime + 0.03;
  for (const buffer of buffers) {
    const clip = audioContext.createBufferSource();
    clip.buffer = buffer;
    clip.connect(audioContext.destination);
    playingClips.add(clip);
    clip.onended = () => { playingClips.delete(clip); clip.disconnect(); };
    clip.start(start);
    start += buffer.duration;
  }
}

function renderScanner() {
  oreAudio.disabled = !scanAvailable;
  renderTargets();
  const scan = scanAvailable ? scanner?.scan : null;
  void announceOre(scan, scanner?.targets);
  text('signature', measurement(scan?.signature, ''));
  const descriptions = { ore: 'Ore signature', 'ore-or-debris': 'Possible ore or debris', debris: 'Possible debris or other non-ore contact', unknown: 'Unclassified signature' };
  text('verdict', !scanAvailable ? 'Desktop scanner unavailable' : scan ? descriptions[scan.verdict] : 'Waiting for a scan…');
  const age = scan?.at ? Math.max(0, Math.floor((Date.now() - scan.at) / 1000)) : null;
  byId('contact-age').dataset.old = String(age === null || age >= 30);
  text('contact-age', scan ? (age === null ? 'Scan time unavailable' : age >= 30 ? 'Last scan · ' + age + ' s ago' : age + ' s ago')
    + (scan.confirmed ? ' · Scan glyph detected' : ' · OCR estimate') : '');
  const watched = new Set(scanner?.targets);
  const matches = byId('matches');
  const candidates = [...(scan?.matches || [])].sort((a, b) => Number(watched.has(b.name)) - Number(watched.has(a.name)));
  matches.hidden = !candidates.length;
  matches.replaceChildren(...candidates.map(match => {
    const hit = watched.has(match.name);
    const row = element('li', match.name + (match.count == null ? '' : ' ×' + match.count)
      + (match.rarity ? ' · ' + match.rarity : '') + (hit ? ' · Target' : '')
      + (match.contains.length ? ' · May contain ' + match.contains.join(', ') : ''));
    row.classList.toggle('target-hit', hit);
    return row;
  }));
  const jobs = byId('jobs');
  const entries = scanAvailable ? scanner?.jobs || [] : [];
  jobs.hidden = !entries.length;
  text('refinery-status', !scanAvailable ? 'Scanner unavailable.' : entries.length ? '' : 'No tracked refinery jobs.');
  jobs.replaceChildren(...entries.map(job => {
    const minutes = Number.isFinite(job.endAt) ? Math.max(0, Math.ceil((job.endAt - Date.now()) / 60000)) : null;
    return element('li', [job.material || 'Unknown material', job.station, job.yieldScu == null ? '' : measurement(job.yieldScu, ' SCU'),
      job.done || minutes === 0 ? 'Ready' : minutes == null ? '' : minutes + ' min left'].filter(Boolean).join(' · '));
  }));
}

async function get(path) {
  const response = await fetch(path, { cache: 'no-store' });
  return { status: response.status, data: response.ok ? await response.json() : null };
}

async function refreshScanner() {
  if (saving) return;
  const revision = targetRevision;
  const result = await get('/api/scanner').catch(() => null);
  if (saving || revision !== targetRevision) return;
  scanAvailable = Boolean(result?.data);
  if (scanAvailable) scanner = result.data;
  renderScanner();
}

filter.addEventListener('input', () => {
  renderTargets();
  scheduleTargetFit();
});
const targetResizeObserver = new ResizeObserver(scheduleTargetFit);
targetResizeObserver.observe(targets);
void document.fonts.ready.then(scheduleTargetFit);
targets.addEventListener('change', async event => {
  if (!scanAvailable || saving || !event.target.matches('input[type="checkbox"]')) return;
  const { value: name, checked: on } = event.target;
  saving = true;
  targetRevision++;
  targetError = '';
  picker.disabled = true;
  text('target-status', 'Saving target…');
  try {
    const response = await fetch('/api/scanner/target', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, on }),
    });
    if (!response.ok) throw new Error('Target update rejected');
    const selected = new Set(scanner.targets);
    if (on) selected.add(name);
    else selected.delete(name);
    scanner.targets = [...selected];
  } catch {
    targetError = 'Could not save the target. Try again.';
  } finally {
    saving = false;
    renderScanner();
    await refreshScanner();
  }
});

async function tick() {
  const result = await get('/api/telemetry').catch(() => null);
  if (result?.status === 401) {
    pairing.hidden = false;
    cockpit.hidden = true;
    byId('open-hauling').hidden = true;
    oreAudio.hidden = true;
    lastShipTheme = undefined;
    delete document.documentElement.dataset.theme;
    text('link-status', 'Pair this iPad to continue');
  } else if (result?.data) {
    pairing.hidden = true;
    cockpit.hidden = false;
    byId('open-hauling').hidden = false;
    oreAudio.hidden = !AudioContextClass;
    renderTelemetry(result.data);
    await refreshScanner();
  } else {
    // A dropped dashboard request clears readings. Keep the known palette until a new snapshot arrives.
    renderTelemetry({ shipTheme: lastShipTheme });
    scanAvailable = false;
    renderScanner();
  }
  setTimeout(tick, 1100);
}

pairing.addEventListener('submit', async event => {
  event.preventDefault();
  const key = byId('key');
  try {
    const response = await fetch('/pair', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: key.value.trim() });
    text('pair-error', response.ok ? '' : 'Pairing failed. Check the iPad4 key.');
    if (response.ok) key.value = '';
  } catch {
    text('pair-error', 'Could not reach ArchVerse.');
  }
});

const awake = byId('awake');
let wakeLock;
let wakePending = false;
async function syncAwake() {
  const wanted = awake.getAttribute('aria-pressed') === 'true';
  if (!wanted) return wakeLock?.release();
  if (document.hidden || wakePending || (wakeLock && !wakeLock.released)) return;
  wakePending = true;
  try {
    wakeLock = await navigator.wakeLock.request('screen');
    if (awake.getAttribute('aria-pressed') !== 'true') await wakeLock.release();
  } catch {
    awake.setAttribute('aria-pressed', 'false');
  } finally {
    wakePending = false;
  }
}
if (navigator.wakeLock) {
  awake.hidden = false;
  awake.addEventListener('click', () => {
    awake.setAttribute('aria-pressed', String(awake.getAttribute('aria-pressed') !== 'true'));
    void syncAwake();
  });
  document.addEventListener('visibilitychange', syncAwake);
}
void tick();
