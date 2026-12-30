import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { test } from 'node:test';
import { resourcePage } from './resource-page.mjs';
import { createResourceScanner } from './resource-scanner.mjs';

test('reads bounded scanner state and updates only catalog targets', async (t) => {
  let targets = ['Beryl'];
  let writes = 0;
  const server = createServer(async (req, res) => {
    if (req.url === '/mining/events') {
      res.setHeader('Content-Type', 'text/event-stream');
      res.write('\ndata: ' + JSON.stringify({ kind: 'appearance' }) + '\n\n');
      res.write('data: ' + JSON.stringify({ kind: 'state', view: {
        rocks: [{ name: 'Beryl', rarity: 'Rare' }, { name: 'Quantainium', rarity: 'Legendary' }],
        targets, scan: { signature: 6000, verdict: 'ore-or-debris', matches: [{ name: 'Beryl', count: 2 }] },
        privateValue: 'never forwarded',
      } }) + '\n\n');
    } else if (req.url === '/api/mining/target') {
      writes++;
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const { name, on } = JSON.parse(Buffer.concat(chunks));
      targets = on ? [...targets, name] : targets.filter(target => target !== name);
      res.end('{"ok":true}');
    } else {
      res.writeHead(404).end();
    }
  }).listen(0, '127.0.0.1');
  t.after(() => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); });
  await once(server, 'listening');
  const scanner = createResourceScanner('http://127.0.0.1:' + server.address().port);
  const view = await scanner.read();
  assert.deepEqual(view.targets, ['Beryl']);
  assert.equal(view.scan.verdict, 'ore-or-debris');
  assert.equal(view.scan.matches[0].count, 2);
  assert.equal(view.privateValue, undefined);
  assert.equal(await scanner.setTarget('Unknown', true), false);
  assert.equal(await scanner.setTarget('Beryl', 'false'), false);
  assert.equal(writes, 0);
  assert.equal(await scanner.setTarget('Quantainium', true), true);
  assert.deepEqual((await scanner.read()).targets, ['Beryl', 'Quantainium']);
  assert.equal(await scanner.setTarget('Beryl', false), true);
  assert.deepEqual((await scanner.read()).targets, ['Quantainium']);
  assert.equal(writes, 2);
});

test('resource target grid has no independent scrolling or height cap', () => {
  const grid = /#targets\s*\{([^}]+)\}/.exec(resourcePage('test-nonce'))?.[1];
  assert.ok(grid, 'the resource target grid is styled');
  assert.doesNotMatch(grid, /(?:^|;)\s*(?:(?:max-)?(?:height|block-size)|overflow(?:-y|-block)?)\s*:/);
});

test('resource names have a single-line layout inside their checkbox tiles', () => {
  const name = /#targets label > span\s*\{([^}]+)\}/.exec(resourcePage('test-nonce'))?.[1];
  assert.ok(name, 'the resource name is styled separately from its checkbox');
  assert.match(name, /white-space:\s*nowrap/);
  assert.match(name, /min-width:\s*0/);
});
