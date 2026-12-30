import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import grpc from '@grpc/grpc-js';
import { loadSync } from '@grpc/proto-loader';
import { manufacturerTheme } from './manufacturer.mjs';
import { openShipThemeMemory } from './ship-theme-memory.mjs';

const number = (value) => Number.isFinite(value) ? value : null;
const gaugeRatio = (gauge) => {
  const maximum = number(gauge?.max);
  const current = number(gauge?.current ?? 0);
  return maximum > 0 && current !== null ? current / maximum : null;
};
const label = (value) => typeof value === 'string' ? value.slice(0, 500) : '';

const resetDowned = new Set([
  'GAME_EVENT_TYPE_ACTOR_SPAWN', 'GAME_EVENT_TYPE_ACTOR_RESPAWN', 'GAME_EVENT_TYPE_ACTOR_DEAD',
]);

function projectPlayerPose(frame, actor, previous) {
  let downed = Boolean(frame.actor && previous?.downed);
  for (const { type } of frame.events?.events ?? []) {
    if (type === 'GAME_EVENT_TYPE_ACTOR_DOWNED') downed = true;
    if (resetDowned.has(type)) downed = false;
  }
  const playerPose = downed ? 'downed'
    : actor?.locomotion === 'ACTOR_LOCOMOTION_STATE_EVA' ? 'eva'
    : actor?.locomotion === 'ACTOR_LOCOMOTION_STATE_SEATED' ? 'seated'
    : null;
  return { downed, playerPose };
}

export function projectFrame(frame, previous) {
  const actor = frame.actor?.state;
  const tracked = actor?.tracked_contract;
  const details = tracked?.details;
  const revision = tracked ? tracked.revision ?? 0 : null;
  const contract = details ? {
    id: label(details.contract_id),
    giver: label(details.giver_name),
    title: label(details.title),
    objective: label(details.current_objective?.text),
    completed: details.objectives_completed ?? 0,
    total: details.objectives_total ?? 0,
    endsAt: details.ends_at_unix_ms === undefined ? null : number(Number(details.ends_at_unix_ms)),
  } : tracked && previous?.revision === revision ? previous.contract : null;

  const location = actor?.location?.hierarchy?.map((part) => label(part.display_name)).filter(Boolean) ?? [];
  const jurisdiction = label(actor?.location?.jurisdiction?.display_name);
  const armistice = actor?.location ? actor.location.armistice_zone ?? false : null;
  const vitals = frame.actor?.vitals;
  const environment = frame.actor?.environment;
  const onFoot = ['ACTOR_LOCOMOTION_STATE_ON_FOOT', 'ACTOR_LOCOMOTION_STATE_EVA'].includes(actor?.locomotion);
  const person = onFoot ? {
    health: gaugeRatio(vitals?.health),
    oxygen: gaugeRatio(vitals?.oxygen),
    hunger: gaugeRatio(vitals?.hunger),
    hydration: gaugeRatio(vitals?.thirst),
    heartRate: number(vitals?.heart_rate ?? (vitals ? 0 : null)),
    bodyTemperature: vitals?.body_temperature ? number(vitals.body_temperature.current ?? 0) : null,
    externalTemperature: environment ? number(environment.external_temperature ?? 0) : null,
    breathable: environment ? environment.breathable_atmosphere ?? false : null,
  } : null;
  const vehicle = frame.vehicle?.state;
  const instruments = vehicle?.flight?.instruments;
  const altitude = number(instruments?.altitude);
  const faces = vehicle?.shields?.faces;
  const shieldFaces = Array.isArray(faces) && [1, 2, 4].includes(faces.length)
    ? faces.map((value) => Number.isFinite(value) && value >= 0 && value <= 1 ? value : null)
    : null;
  const ship = vehicle ? {
    name: label(vehicle.name || vehicle.class_name),
    type: label(vehicle.type),
    className: label(vehicle.class_name),
    theme: manufacturerTheme(vehicle),
    health: number(vehicle.health),
    shields: vehicle.shields ? number(vehicle.shields.level ?? 0) : null,
    shieldFaces,
    speed: instruments ? number(instruments.speed ?? 0) : null,
    hydrogen: instruments ? number(instruments.hydrogen_fuel ?? 0) : null,
    quantum: number(instruments?.quantum_fuel),
    gear: label(vehicle.flight?.state?.gear),
    mode: label(vehicle.master_mode?.mode),
    // The SDK only supplies altitude within a planetary reference frame.
    heading: altitude === null ? null : number(instruments.heading ?? 0),
    altitude,
    verticalSpeed: instruments ? number(instruments.vertical_speed_indicator ?? 0) : null,
    boost: instruments?.boost ? number(instruments.boost.reserves ?? 0) : null,
    quantumState: label(vehicle.quantum_travel?.state),
    quantumDestination: label(vehicle.quantum_travel?.destination?.display_name),
    quantumEta: number(vehicle.quantum_travel?.eta_seconds),
  } : null;
  const resourceMode = ['ACTOR_OPERATOR_MODE_MINING', 'ACTOR_OPERATOR_MODE_SALVAGE'].includes(actor?.operator_mode);
  const piloting = actor?.crew_role === 'ACTOR_CREW_ROLE_PILOT' && vehicle?.type === 'VEHICLE_TYPE_SPACESHIP';
  const activity = resourceMode ? 'mining'
    : piloting ? 'flight'
    : actor?.locomotion === 'ACTOR_LOCOMOTION_STATE_ON_FOOT' ? 'foot'
    : null;
  const operations = {
    operatorMode: label(actor?.operator_mode),
    locomotion: label(actor?.locomotion),
    crewRole: label(actor?.crew_role),
    seat: label(actor?.seat_name),
    radarAltitude: instruments ? number(instruments.radar_altitude ?? 0) : null,
    externalTemperature: environment ? number(environment.external_temperature ?? 0) : null,
    breathable: environment ? environment.breathable_atmosphere ?? false : null,
    power: vehicle?.power ? Object.fromEntries(
      ['powerplants', 'engines', 'coolers', 'life_support', 'sensors', 'shield_generators', 'shield_emitters']
        .map(key => [key, vehicle.power[key] ?? false]),
    ) : null,
  };
  const controlState = {
    gameState: label(frame.game?.state), menuOpen: frame.game?.menu_open === true,
    doors: label(vehicle?.doors?.open_state), locks: label(vehicle?.doors?.lock_state),
    lights: vehicle ? vehicle.lights_enabled ?? false : null,
    landed: vehicle?.flight?.state ? vehicle.flight.state.is_landed ?? false : null,
    vtol: label(vehicle?.flight?.state?.vtol),
  };
  return { revision, contract, location, jurisdiction, armistice, person, ship, activity, operations, controlState,
    ...projectPlayerPose(frame, actor, previous) };
}

export function sdkService(sdkDir) {
  const definitions = loadSync(join(sdkDir, 'sc/game/telemetry/v1/api.proto'), {
    includeDirs: [sdkDir], keepCase: true, longs: String, enums: String,
  });
  return grpc.loadPackageDefinition(definitions).sc.game.telemetry.v1.GameTelemetryService;
}

export function startTelemetry(Service, passphrase, endpoint = '127.0.0.1:2942', shipThemes = openShipThemeMemory()) {
  const client = new Service(endpoint, grpc.credentials.createInsecure(), {
    'grpc.max_receive_message_length': 1024 * 1024,
  });
  const metadata = new grpc.Metadata();
  metadata.set('authorization', 'Bearer ' + passphrase);
  let state = 'waiting';
  let latest = null;
  let sequence = null;
  let updated = 0;
  let stream;
  let watchdog;
  let retry;
  let closed = false;
  let pilotContext = null;
  let pilotKey = null;
  const listeners = new Set();
  const notify = () => { for (const listener of listeners) listener(); };

  function disconnect(next) {
    clearTimeout(watchdog);
    latest = null;
    sequence = null;
    updated = 0;
    state = next;
    pilotContext = pilotKey = null;
    notify();
  }

  function connect() {
    if (closed) return;
    stream = client.TelemetryStream({}, metadata);
    function armWatchdog() {
      clearTimeout(watchdog);
      watchdog = setTimeout(() => {
        disconnect('waiting');
        stream.cancel();
      }, 8000);
    }
    armWatchdog();
    stream.on('data', (frame) => {
      const current = frame.header?.sequence ?? '0';
      if (current === sequence) return;
      sequence = current;
      latest = projectFrame(frame, latest);
      shipThemes.observe(latest.ship);
      const { ship, operations, controlState } = latest;
      const atControls = ship?.type === 'VEHICLE_TYPE_SPACESHIP' && (ship.className || ship.name)
        && operations.crewRole === 'ACTOR_CREW_ROLE_PILOT' && operations.locomotion === 'ACTOR_LOCOMOTION_STATE_SEATED'
        && controlState.gameState === 'GAME_STATE_IN_GAME' && !controlState.menuOpen && !latest.downed;
      const key = atControls ? JSON.stringify([ship.className || ship.name, operations.seat]) : null;
      if (key !== pilotKey) {
        pilotKey = key;
        pilotContext = key ? randomUUID() : null;
      }
      updated = Date.now();
      state = 'live';
      armWatchdog();
      notify();
    });
    stream.on('error', () => {}); // The status event controls retry and credential errors.
    stream.once('status', ({ code }) => {
      if (closed) return;
      const denied = code === grpc.status.UNAUTHENTICATED || code === grpc.status.PERMISSION_DENIED;
      disconnect(denied ? 'credentials' : code === grpc.status.UNIMPLEMENTED ? 'incompatible' : 'waiting');
      if (state === 'waiting') retry = setTimeout(connect, 3000);
    });
  }

  connect();
  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    snapshot() {
      return { state, updated, contract: latest?.contract ?? null, location: latest?.location ?? [], jurisdiction: latest?.jurisdiction ?? '', armistice: latest?.armistice ?? null, person: latest?.person ?? null, ship: latest?.ship ?? null, shipTheme: shipThemes.read(), activity: latest?.activity ?? null, operations: latest?.operations ?? null, playerPose: latest?.playerPose ?? null };
    },
    controlSnapshot() {
      const ship = latest?.ship;
      return { state, updated, context: pilotContext, theme: shipThemes.read(),
        ship: ship ? { name: ship.name, mode: ship.mode, gear: ship.gear, shields: ship.shields, health: ship.health } : null,
        operatorMode: latest?.operations.operatorMode ?? '', power: latest?.operations.power ?? null,
        systems: latest?.controlState ?? null };
    },
    close() {
      closed = true;
      listeners.clear();
      clearTimeout(retry);
      clearTimeout(watchdog);
      stream?.cancel();
      client.close();
    },
  };
}
