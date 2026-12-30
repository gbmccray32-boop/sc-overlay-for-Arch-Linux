import grpc from '@grpc/grpc-js';

const groups = {
  'Doors & locks': {
    v_open_all_doors: 'Open all doors', v_close_all_doors: 'Close all doors',
    v_lock_all_doors: 'Lock doors', v_unlock_all_doors: 'Unlock doors',
    v_lock_all_ports: 'Lock item ports', v_unlock_all_ports: 'Unlock item ports',
  },
  Power: {
    v_power_set_on: 'Ship power on', v_power_set_off: 'Ship power off',
    v_power_set_thrusters_on: 'Thrusters on', v_power_set_thrusters_off: 'Thrusters off',
    v_power_set_shields_on: 'Shields on', v_power_set_shields_off: 'Shields off',
    v_power_set_weapons_on: 'Weapons power on', v_power_set_weapons_off: 'Weapons power off',
  },
  Lighting: { v_lights_on: 'Exterior lights on', v_lights_off: 'Exterior lights off' },
  Flight: {
    v_deploy_landing_system: 'Deploy landing gear', v_retract_landing_system: 'Retract landing gear',
    v_vtol_on: 'VTOL on', v_vtol_off: 'VTOL off',
    v_transform_deploy: 'Deploy ship configuration', v_transform_retract: 'Retract ship configuration',
    v_master_mode_set_scm: 'SCM master mode', v_master_mode_set_nav: 'NAV master mode',
    v_atc_request: 'Request ATC', v_atc_loading_area_request: 'Request loading area',
  },
  'Flight assists': {
    v_ifcs_speed_limiter_on: 'Speed limiter on', v_ifcs_speed_limiter_off: 'Speed limiter off',
    v_ifcs_speed_limiter_up: 'Raise speed limit', v_ifcs_speed_limiter_down: 'Lower speed limit',
    v_ifcs_gsafe_on: 'G-safe on', v_ifcs_gsafe_off: 'G-safe off',
    v_ifcs_gravity_compensation_on: 'Gravity compensation on', v_ifcs_gravity_compensation_off: 'Gravity compensation off',
    v_ifcs_vector_decoupling_on: 'Decoupled flight on', v_ifcs_vector_decoupling_off: 'Decoupled flight off',
    v_ifcs_proximity_assist_on: 'Proximity assist on', v_ifcs_proximity_assist_off: 'Proximity assist off',
  },
  'Operator modes': {
    v_set_flight_mode: 'Flight mode', v_set_scan_mode: 'Scanning mode', v_set_mining_mode: 'Mining mode',
    v_set_salvage_mode: 'Salvage mode', v_set_guns_mode: 'Combat mode',
    v_set_refuel_mode: 'Refuel mode', v_set_quantum_mode: 'Quantum mode',
  },
  'Scanning & industrial': {
    v_invoke_ping: 'Ping radar', v_scanning_trigger_scan: 'Scan contact',
    v_inc_scan_focus_level: 'Increase scan focus', v_dec_scan_focus_level: 'Decrease scan focus',
    v_toggle_mining_laser_type: 'Change mining tool mode',
    v_salvage_increase_beam_spacing: 'Increase salvage beam spacing',
    v_salvage_decrease_beam_spacing: 'Decrease salvage beam spacing',
    v_salvage_reset_gimbal: 'Center salvage gimbal',
  },
};

const supported = new Map(Object.entries(groups).flatMap(([group, entries]) =>
  Object.entries(entries).map(([id, label]) => [id, { id, group, label }])));
const catalogLifetime = 30000;
const resultMessages = {
  OK: 'Game accepted the command.',
  UNKNOWN_ACTION: 'This game build no longer offers that command.',
  MAP_INACTIVE: 'This command is unavailable in the current ship or mode.',
  RATE_LIMITED: 'The game rate limited that command. Try again in a moment.',
  FILTERED: 'The game blocked that command in the current situation.',
  FAILED: 'The game could not apply that command.',
};

export function openShipActionRpc(Service, passphrase, endpoint = '127.0.0.1:2942') {
  const client = new Service(endpoint, grpc.credentials.createInsecure(), { 'grpc.max_receive_message_length': 256 * 1024 });
  const metadata = new grpc.Metadata();
  metadata.set('authorization', 'Bearer ' + passphrase);
  const call = (method, args) => new Promise((resolve, reject) => {
    client[method](args, metadata, { deadline: Date.now() + 1800 }, (error, data) => error ? reject(error) : resolve(data));
  });
  return {
    list: async () => (await call('ListTriggerableActions', {})).actions ?? [],
    trigger: id => call('TriggerGameAction', { action_name: id }),
    close: () => client.close(),
  };
}

export function createShipControls(snapshot, rpc, now = Date.now) {
  let allowed = new Set();
  let refreshAt = 0;
  let pending;
  let catalogState = 'waiting';
  let busy = false;
  let last = -Infinity;

  async function refreshCatalog() {
    if (now() < refreshAt) return;
    pending ??= rpc.list().then(actions => {
      allowed = new Set(actions.map(action => action.action_name).filter(id => supported.has(id)));
      catalogState = 'ready';
      refreshAt = now() + catalogLifetime;
    }).catch(() => {
      allowed = new Set();
      catalogState = 'unavailable';
      refreshAt = now() + 3000;
    }).finally(() => { pending = undefined; });
    await pending;
  }

  function freshContext(state) {
    return state.state === 'live' && now() - state.updated < 1600 ? state.context : null;
  }

  return {
    async read() {
      await refreshCatalog();
      const state = snapshot();
      return { ...state, context: freshContext(state), catalogState,
        actions: [...supported.values()].filter(action => allowed.has(action.id)) };
    },
    async invoke(input) {
      const action = supported.get(input?.id);
      if (!action || typeof input?.context !== 'string' || Object.keys(input).length !== 2) {
        return { status: 400, message: 'Unknown ship command.' };
      }
      if (!allowed.has(action.id) || catalogState !== 'ready' || now() >= refreshAt) {
        return { status: 409, message: 'The game’s command list is refreshing.' };
      }
      if (freshContext(snapshot()) !== input.context) {
        return { status: 409, message: 'Pilot-seat telemetry changed. Re-arm the controls from the current seat.' };
      }
      if (busy || now() - last < 225) return { status: 429, message: 'Wait for the previous command to finish.' };
      last = now();
      busy = true;
      try {
        const result = await rpc.trigger(action.id);
        const code = String(result.status).replace(/^TRIGGER_GAME_ACTION_STATUS_/, '');
        if (code === 'UNKNOWN_ACTION') refreshAt = 0;
        return { status: code === 'OK' ? 200 : code === 'RATE_LIMITED' ? 429 : 409,
          message: resultMessages[code] ?? 'Star Citizen returned an unrecognized result.' };
      } catch (error) {
        if (error.code === grpc.status.PERMISSION_DENIED) {
          return { status: 403, message: 'Enable Game Telemetry Actions in Star Citizen and close the settings menu.' };
        }
        return { status: 503, message: 'The game did not confirm the command. Check the live state before trying again.' };
      } finally {
        busy = false;
      }
    },
  };
}
