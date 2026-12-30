import test from 'node:test';
import assert from 'node:assert/strict';
import {minionFamilyRulesFor} from '../src/skills/minion-family-rules.mjs';
import {canSupport, skillForId, SUPPORTS} from '../src/skills/skill-data.mjs';
import {resolveVaalBuff} from '../src/skills/vaal-buffs.mjs';

test('summon quality follows 3.19 rows, not vendor rows', () => {
  const zombie = minionFamilyRulesFor('summon-zombie', {level: 20, quality: 20});
  assert.equal(zombie.qualityStats['minion_maximum_life_+%'], 20);
  assert.equal(zombie.qualityStats['base_number_of_zombies_allowed'], undefined);
  const skeletons = minionFamilyRulesFor('summon-skeletons', {level: 20, quality: 20});
  assert.equal(skeletons.qualityStats['damage_+%'], 20);
});

test('vaal sentinel summons link core minion supports', () => {
  const support = SUPPORTS.find(gem => gem.id === 'minion-damage');
  for (const id of ['vaal-domination', 'vaal-absolution']) {
    assert.equal(canSupport(support, skillForId(id)), true, id);
  }
});

test('vaal buff quality duration uses aligned key', () => {
  assert.equal(resolveVaalBuff('pob-vaal-immortal-call', 20, 20).duration, 0.48);
});
