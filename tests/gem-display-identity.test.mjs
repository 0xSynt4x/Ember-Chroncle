// Gem catalogue merge cleanup (task C): display identity priority and
// the merged catalogue's Chinese-name/description override order locked
// as behaviour. Split from the icon tests so each test process imports
// only one heavy data graph.
import assert from 'node:assert/strict';
import test from 'node:test';
import {gemDisplayModel} from '../src/ui/gem-display.mjs';

test('gem display identity: override beats catalogue default', () => {
  const plain = gemDisplayModel('soul-drain');
  assert.equal(plain.name, '灵体撕裂');
  const overridden = gemDisplayModel('soul-drain', {
    name: '覆盖名', description: '覆盖描述', tags: ['火焰'],
  });
  assert.equal(overridden.name, '覆盖名');
  assert.equal(overridden.description, '覆盖描述');
  assert.deepEqual(overridden.tags, ['火焰']);
  // Empty override tags fall back to the catalogue tags.
  assert.deepEqual(gemDisplayModel('soul-drain', {tags: []}).tags, plain.tags);
  // Ancestral totems resolve through the same identity priority.
  const totem = gemDisplayModel('pob-ancestral-warchief');
  assert.ok(totem.name);
  assert.equal(gemDisplayModel('pob-ancestral-warchief', {name: '覆盖图腾'}).name, '覆盖图腾');
  assert.deepEqual(
    gemDisplayModel('pob-ancestral-warchief', {tags: []}).tags, totem.tags);
});

