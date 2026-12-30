const normalize = (value) => typeof value === 'string'
  ? value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase() : '';
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

export function matchMissionBrief(contract, tracker) {
  const id = normalize(contract?.id);
  const key = normalize(tracker?.contractKey);
  if (!contract?.title || !key || tracker.completed) return null;
  if (id === key) return tracker;

  // The SDK may send a different kind of identifier than the tracker dataset.
  // Fall back only when the tracked title and the tracker’s unique active match agree.
  const active = Array.isArray(tracker.missions) ? tracker.missions : [];
  const matches = active.filter((mission) => normalize(mission.title) === normalize(contract.title));
  if ((uuid.test(id) && uuid.test(key)) || active.some((mission) => id && normalize(mission.contractKey) === id)) return null;
  if (matches.length !== 1 || normalize(matches[0].contractKey) !== key ||
      normalize(tracker.title) !== normalize(contract.title)) return null;
  if (contract.giver && tracker.giver && normalize(contract.giver) !== normalize(tracker.giver)) return null;
  return tracker;
}

async function readDesktopMission(port, path) {
  try {
    const response = await fetch('http://127.0.0.1:' + port + path, {
      signal: AbortSignal.timeout(1800), redirect: 'error',
    });
    if (response.ok) return await response.json();
  } catch { /* The desktop tracker may be starting or offline. */ }
  return null;
}

function projectActivity(view) {
  const { earnings = {}, recentBlueprints = [], recentMissions = [], collectedTotal, prefs } = view;
  const {
    missions, aUECTotal, aUECEstimated, aUECModelled, aUECFrom,
    repLastHr, repPace, aUECLastHr, aUECPace,
  } = earnings;
  return {
    session: { missions, aUECTotal, aUECEstimated, aUECModelled, aUECFrom, repLastHr, repPace, aUECLastHr, aUECPace },
    blueprints: recentBlueprints.map(({ name, at, item }) => ({
      name, at, ...(typeof item === 'string' && uuid.test(item) && { image: '/mission-art/' + item.toLowerCase() }),
    })),
    missions: recentMissions.map(({ title, at, aUEC }) => ({ title, at, aUEC })),
    collectedTotal,
    timeRelative: prefs?.timeRelative !== false,
  };
}

export function createMissionTrackerReader(port = 8778) {
  return async () => {
    const [tracker, desktopView] = await Promise.all([
      readDesktopMission(port, '/api/missions/tablet'),
      readDesktopMission(port, '/api/missions'),
    ]);
    if (!tracker && !desktopView) return { state: 'unavailable' };
    return { state: 'ready', tracker: tracker ?? {}, activity: desktopView ? projectActivity(desktopView) : null };
  };
}

// Serve the same two public artwork sources as the desktop, through the tablet's origin.
// Only a validated item UUID forms the request. Player history and credentials stay on the PC.
const maxImageBytes = 2 * 1024 * 1024;
const artTypes = new Set(['image/webp', 'image/png', 'image/jpeg', 'image/avif', 'image/gif']);
const artPath = /^\/mission-art\/([0-9a-f-]+)$/;
export function blueprintImageId(path) {
  const id = artPath.exec(path)?.[1];
  return id && uuid.test(id) ? id : null;
}

export function createBlueprintImageReader(fetchImage = fetch) {
  const cache = new Map();
  async function load(id) {
    const site = 'https://subliminal.gg';
    for (const url of [site + '/api/fab-img/' + id, site + '/sc/items/' + id + '.webp']) {
      try {
        const signal = AbortSignal.timeout(4500);
        let response = await fetchImage(url, { signal, redirect: 'manual' });
        if ([301, 302, 303, 307, 308].includes(response.status)) {
          const location = response.headers.get('location');
          await response.body?.cancel();
          if (!location) continue;
          const cdn = new URL(location, url);
          if (cdn.origin !== 'https://sc-armory-cdn.subliminal.gg' || cdn.username || cdn.password ||
              !cdn.pathname.startsWith('/items/')) continue;
          response = await fetchImage(cdn, { signal, redirect: 'error' });
        }
        const type = response.headers.get('content-type')?.split(';', 1)[0];
        if (!response.ok || !artTypes.has(type) || Number(response.headers.get('content-length')) > maxImageBytes) {
          await response.body?.cancel();
          continue;
        }
        const chunks = [];
        let size = 0;
        for await (const chunk of response.body) {
          size += chunk.length;
          if (size > maxImageBytes) break;
          chunks.push(chunk);
        }
        if (size && size <= maxImageBytes) return { type, bytes: Buffer.concat(chunks, size) };
      } catch { /* Try the desktop's fallback render when the capture is unavailable. */ }
    }
    return null;
  }
  return async (id) => {
    if (typeof id !== 'string' || !uuid.test(id)) return null;
    const existing = cache.get(id);
    if (existing && existing.expires > Date.now()) return existing.result;
    cache.delete(id);
    if (cache.size >= 20) cache.delete(cache.keys().next().value);
    const entry = { expires: Infinity, result: load(id) };
    cache.set(id, entry);
    const image = await entry.result;
    entry.expires = Date.now() + (image ? 60 * 60_000 : 60_000);
    return image;
  };
}

export function createMissionBriefReader(port = 8778) {
  return async (contract) => {
    const tracker = await readDesktopMission(port, '/api/missions/tablet');
    if (!tracker) return { state: 'unavailable' };
    const match = matchMissionBrief(contract, tracker);
    if (!match) return { state: 'unmatched' };
    const { missions, contractKey, ...brief } = match;
    return { state: 'matched', brief };
  };
}
