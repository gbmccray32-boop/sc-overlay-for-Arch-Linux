import assert from 'node:assert/strict';
import { test } from 'node:test';
import { oreCallout } from './ore-callout.mjs';

const ore = { verdict: 'ore', matches: [{ name: 'Bexalite' }, { name: 'Torite' }] };

test('ore callouts prioritize selected resource names and hedge ambiguous contacts', () => {
  assert.deepEqual(oreCallout(ore, ['Torite']), ['n_torite']);
  assert.deepEqual(oreCallout(ore, []), ['n_bexalite']);
  assert.deepEqual(oreCallout({ ...ore, verdict: 'ore-or-debris' }, ['Torite']), ['c_mightbe', 'n_torite']);
  assert.equal(oreCallout({ ...ore, verdict: 'debris' }, ['Torite']), null);
  assert.equal(oreCallout(null, []), null);
});
