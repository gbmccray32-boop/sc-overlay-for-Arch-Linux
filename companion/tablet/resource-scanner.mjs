import { get } from 'node:http';

const desktop = 'http://127.0.0.1:8778';
const names = (list) => Array.isArray(list) ? list.slice(0, 200) : [];
const label = (value) => typeof value === 'string' ? value.slice(0, 160) : '';
const number = (value) => Number.isFinite(value) ? value : null;
const scanVerdicts = new Set(['ore', 'ore-or-debris', 'debris', 'unknown']);

export function projectScanner(view) {
  const rocks = names(view.rocks).map(rock => ({
    name: label(rock?.name), rarity: label(rock?.rarity),
  })).filter(rock => rock.name);
  const catalog = new Set(rocks.map(rock => rock.name));
  const scan = view.scan;
  return {
    rocks,
    targets: names(view.targets).filter(name => catalog.has(name)),
    scan: scan && number(scan.signature) !== null ? {
      signature: scan.signature,
      at: number(scan.at),
      confirmed: scan.confirmed === true,
      verdict: scanVerdicts.has(scan.verdict) ? scan.verdict : 'unknown',
      matches: names(scan.matches).map(match => ({
        name: label(match?.name), rarity: label(match?.rarity), count: number(match?.count),
        contains: names(match?.contains).map(label).filter(Boolean),
      })).filter(match => match.name),
    } : null,
    jobs: names(view.jobs).map(job => ({
      material: label(job?.material), station: label(job?.station),
      yieldScu: number(job?.yieldScu), endAt: number(job?.endAt), done: job?.done === true,
    })),
  };
}

function readState(base) {
  return new Promise((resolve, reject) => {
    const request = get(base + '/mining/events', { signal: AbortSignal.timeout(1800) }, response => {
      if (response.statusCode !== 200 || !response.headers['content-type']?.startsWith('text/event-stream')) {
        request.destroy();
        reject(new Error('Scanner stream unavailable'));
        return;
      }
      response.setEncoding('utf8');
      let buffer = '';
      response.on('error', reject);
      response.on('end', () => reject(new Error('Incomplete scanner state')));
      response.on('data', chunk => {
        buffer += chunk;
        if (buffer.length > 128 * 1024) {
          reject(new Error('Scanner state exceeds size limit'));
          request.destroy();
          return;
        }
        let boundary;
        while ((boundary = buffer.indexOf('\n\n')) >= 0) {
          const event = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);
          const data = event.split('\n').filter(line => line.startsWith('data:')).map(line => line.slice(5)).join('\n');
          if (!data) continue;
          try {
            const msg = JSON.parse(data);
            if (msg.kind !== 'state' || !Array.isArray(msg.view?.rocks)) continue;
            resolve(projectScanner(msg.view));
          } catch (error) {
            reject(error);
          }
          request.destroy();
          return;
        }
      });
    });
    request.on('error', reject);
  });
}

export function createResourceScanner(base = desktop) {
  let cached;
  let expires = 0;
  let pending;
  async function read() {
    if (Date.now() < expires) return cached;
    pending ??= readState(base).then(view => {
      cached = view;
      expires = Date.now() + 800;
      return view;
    }).finally(() => { pending = undefined; });
    return pending;
  }
  return {
    read,
    async setTarget(name, on) {
      if (typeof name !== 'string' || typeof on !== 'boolean') return false;
      const state = await read();
      if (!state.rocks.some(rock => rock.name === name)) return false;
      const response = await fetch(base + '/api/mining/target', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, on }), signal: AbortSignal.timeout(1800),
        redirect: 'error',
      });
      if (!response.ok || (await response.json()).ok !== true) throw new Error('Unable to save scanner target');
      if (pending) await pending.catch(() => {});
      expires = 0;
      return true;
    },
  };
}
