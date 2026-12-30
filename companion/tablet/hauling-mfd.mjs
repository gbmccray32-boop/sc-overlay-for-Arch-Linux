const desktop = 'http://127.0.0.1:8778';
const objectives = new Set(['auec-per-hour', 'fewest-stops']);
const optionKeys = new Set(['objective', 'ship', 'startAt', 'hidden', 'pins']);
const unsafeKeys = new Set(['__proto__', 'prototype', 'constructor']);
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const rows = (value, limit = 100) => Array.isArray(value) ? value.slice(0, limit) : [];
const text = value => typeof value === 'string' ? value.slice(0, 200) : '';
const number = value => Number.isFinite(value) ? value : null;
const identifier = value => typeof value === 'string' && value.length > 0 && value.length <= 200
  && !/[\u0000-\u001f\u007f]/.test(value) && !unsafeKeys.has(value);

export function validateHaulingOptions(input) {
  if (!isRecord(input) || Object.keys(input).some(key => !optionKeys.has(key))) return null;
  const { objective = 'auec-per-hour', ship, startAt = '', hidden = [], pins = {} } = input;
  if (!objectives.has(objective) || (ship !== undefined && ship !== '' && !identifier(ship))
      || (startAt !== '' && !identifier(startAt)) || !Array.isArray(hidden) || hidden.length > 100
      || !hidden.every(identifier) || !isRecord(pins) || Object.keys(pins).length > 100) return null;
  if (Object.entries(pins).some(([id, scu]) => !identifier(id) || !Number.isInteger(scu) || scu < 1 || scu > 100000)) return null;
  return { objective, ...(ship !== undefined && { ship }), startAt, hidden, pins };
}

export function projectHaulingPlan(plan) {
  const locationNames = Object.fromEntries(Object.entries(isRecord(plan.locationNames) ? plan.locationNames : {})
    .filter(([id, name]) => identifier(id) && typeof name === 'string').slice(0, 400).map(([id, name]) => [id, text(name)]));
  const ship = plan.ship;
  const totals = plan.totals;
  const rates = plan.rates;
  const rate = rates?.actual ?? rates?.projected;
  return {
    ship: ship ? {
      name: text(ship.displayName || ship.className), capacity: number(ship.totalScu), source: text(ship.source),
      grids: rows(ship.grids, 30).map(grid => ({ name: text(grid.name), capacity: number(grid.capacityScu), used: number(grid.usedScu) })),
    } : null,
    totals: { scu: number(totals?.scu), contracts: number(totals?.liveContracts), minutes: number(totals?.totalMinutes) },
    aboard: number(plan.aboardScu), onPad: number(plan.onPadScu),
    rate: rate ? { auec: number(rate.auecPerHour), projected: !rates.actual } : null,
    pack: plan.pack ? { fits: plan.pack.fits === true, unplaced: rows(plan.pack.unplaced, 10000).length } : null,
    startLabel: text(plan.startResolved?.detectedLabel || locationNames[plan.startResolved?.detected] || plan.startResolved?.detectedToken),
    locationNames,
    contracts: rows(plan.contracts).filter(contract => !contract.ended && identifier(contract.missionId)).map(contract => ({
      id: contract.missionId, title: text(contract.title || contract.contractKey), giver: text(contract.giver),
      scu: number(contract.scu), min: number(contract.minScu), max: number(contract.maxScu), source: text(contract.source),
      tracked: contract.trackedNow === true, hidden: contract.hidden === true,
      legs: rows(contract.legs, 30).map(leg => ({
        commodity: text(leg.commodity), destination: text(leg.destination || locationNames[leg.toLocation]),
        scu: number(leg.scu), unit: text(leg.unit), delivered: number(leg.delivered),
        pickup: text(leg.pickupState), dropoff: text(leg.dropoffState), boxes: text(leg.boxLabel),
      })),
    })),
    trips: rows(plan.trips, 30).map(trip => ({
      minutes: number(trip.totalMinutes), peak: number(trip.peakScu), unknownScu: trip.unknownScu === true,
      stops: rows(trip.stops).map(stop => ({
        name: text(stop.name), load: number(stop.loadAfterScu), minutes: number(stop.minutes),
        actions: rows(stop.actions, 30).map(action => ({
          title: text(action.title), name: text(action.commodity), scu: number(action.scu), kind: text(action.kind),
        })),
      })),
    })),
    buys: rows(plan.buys).map(buy => ({
      name: text(buy.commodity), from: text(buy.from?.terminal), to: text(buy.to?.terminal),
      scu: number(buy.scu), routed: buy.routed === true, reason: text(buy.reason),
    })),
    unrouted: rows(plan.unrouted).map(item => ({ name: text(item.title), place: text(item.destination), reason: text(item.reason) })),
    unnamed: rows(plan.unnamedPlaces).filter(place => identifier(place.locationId)).map(place => ({
      id: place.locationId, name: text(place.label), custom: text(place.yours), role: text(place.role),
    })),
  };
}

export function createHaulingMfd(base = desktop) {
  let catalogCache;
  let catalogUntil = 0;
  let pendingCatalog;

  async function call(path, body) {
    const response = await fetch(base + path, {
      signal: AbortSignal.timeout(3000), redirect: 'error',
      ...(body !== undefined && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    });
    if (!response.ok) throw new Error('Desktop hauling service returned ' + response.status);
    const chunks = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > 2 * 1024 * 1024) throw new Error('Hauling response exceeds size limit');
      chunks.push(chunk);
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  }

  function catalog() {
    if (Date.now() < catalogUntil) return Promise.resolve(catalogCache);
    pendingCatalog ??= call('/api/ships?names=1').then(value => {
      const names = new Set();
      catalogCache = rows(value.ships, 250).filter(ship => {
        const name = text(ship.displayName || ship.className).toLowerCase();
        if (!name || !identifier(ship.className) || names.has(name)) return false;
        names.add(name);
        return true;
      }).map(ship => ({ id: ship.className, name: text(ship.displayName || ship.className), capacity: number(ship.totalScu) }));
      catalogUntil = Date.now() + 60000;
      return catalogCache;
    }).finally(() => { pendingCatalog = undefined; });
    return pendingCatalog;
  }

  async function plan(options) {
    const result = await call('/api/hauling/plan', options);
    if (result.ok !== true || !Array.isArray(result.contracts) || !Array.isArray(result.trips)) {
      throw new Error('Invalid desktop hauling plan');
    }
    return projectHaulingPlan(result);
  }

  return {
    catalog, plan,
    async rename(input) {
      if (!isRecord(input) || Object.keys(input).length !== 2 || !identifier(input.id)
          || typeof input.name !== 'string' || input.name.length > 80) return false;
      const current = await plan({});
      if (!current.unnamed.some(place => place.id === input.id)) return false;
      const result = await call('/api/hauling/place', { locationId: input.id, name: input.name.trim() });
      return result.ok === true;
    },
  };
}
