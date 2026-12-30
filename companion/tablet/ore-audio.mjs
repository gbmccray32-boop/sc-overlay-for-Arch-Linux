import { execFile, spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { oreCallout } from './ore-callout.mjs';

const clips = new URL('../../overlay/tts/', import.meta.url);
const validClip = /^(?:n_[a-z0-9]{1,80}|c_mightbe)$/;
const clipPath = name => fileURLToPath(new URL(name + '.ogg', clips));

export function createOreAudio() {
  const cache = new Map();
  return function audio(name) {
    if (!validClip.test(name)) return null;
    if (!cache.has(name)) {
      // MP3 also plays on Safari versions whose Web Audio decoder lacks Ogg Opus.
      const task = new Promise(resolve => {
        execFile('ffmpeg', ['-nostdin', '-v', 'error', '-i', clipPath(name), '-f', 'mp3', 'pipe:1'],
          { encoding: 'buffer', timeout: 4000, maxBuffer: 256 * 1024 },
          (error, bytes) => resolve(error ? null : bytes));
      });
      cache.set(name, task);
      if (cache.size > 64) cache.delete(cache.keys().next().value);
    }
    return cache.get(name);
  };
}

export function startHiddenOreCallouts(overlayStateFile, scanner) {
  let timer;
  let player;
  let closed = false;
  let hiddenSince = null;
  let lastRead = 0;
  let reportedPlayerError = false;

  function overlayHidden() {
    try {
      return JSON.parse(readFileSync(overlayStateFile, 'utf8')).enabled === false;
    } catch {
      return false;
    }
  }

  function play(clip) {
    return new Promise(resolve => {
      player = spawn('ffplay', ['-nodisp', '-autoexit', '-loglevel', 'error', clipPath(clip)], { stdio: 'ignore' });
      const child = player;
      const timeout = setTimeout(() => child.kill('SIGKILL'), 5000);
      child.once('error', error => {
        if (!reportedPlayerError) console.error('Background ore audio:', error.code ?? error.message);
        reportedPlayerError = true;
      });
      child.once('close', code => {
        clearTimeout(timeout);
        player = null;
        resolve(code === 0);
      });
    });
  }

  async function tick() {
    try {
      if (!overlayHidden()) {
        hiddenSince = null;
        return;
      }
      hiddenSince ??= Date.now();
      const { scan, targets } = await scanner.read();
      if (!scan?.at || scan.at < hiddenSince || scan.at <= lastRead) return;
      lastRead = scan.at;
      const callout = oreCallout(scan, targets);
      if (!callout || closed || !overlayHidden()) return;
      // Lead with the hedge only when the resource name can actually be played.
      if (!existsSync(clipPath(callout.at(-1)))) return;
      for (const clip of callout) {
        if (closed || !overlayHidden() || !(await play(clip))) return;
      }
      console.log('Background ore callout:', callout.at(-1).slice(2), 'RS', scan.signature);
    } catch {
      // The scanner can be unavailable while the desktop starts or shuts down.
    } finally {
      if (!closed) timer = setTimeout(tick, 350);
    }
  }
  void tick();
  return () => {
    closed = true;
    clearTimeout(timer);
    player?.kill();
  };
}
