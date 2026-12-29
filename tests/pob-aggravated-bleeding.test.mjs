import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, getStats, perform} from '../src/core/engine.mjs';
import {POB_NODES} from '../src/data/pob-tree-data.mjs';
import {ASCENDANCY_TREES} from '../src/data/ascendancy-data.mjs';
import {MASTERY_TYPES} from '../src/data/pob-mastery-data.mjs';
import {eldritchPool} from '../src/items/pob-eldritch.mjs';

// Aggravated Bleeding is a 3.25 mechanic. The 3.19 tree, masteries and
// ascendancies carry no aggravate source, so the old 57651/12215 crit
// nodes must stay absent rather than be approximated.
test('3.19 passive data has no aggravate-bleeding source', () => {
  for (const id of [57651, 12215]) {
    assert.equal(POB_NODES.some(node => node.pobId === id), false, `#${id}`);
  }
  for (const node of POB_NODES) {
    assert.doesNotMatch(JSON.stringify(node), /Aggravat|加剧流血/);
  }
  for (const tree of Object.values(ASCENDANCY_TREES)) {
    for (const node of tree) {
      assert.equal(node.stats?.aggravateBleedChance, undefined);
      assert.equal(node.stats?.aggravateBleedOnCritChance, undefined);
    }
  }
  for (const type of Object.values(MASTERY_TYPES)) {
    for (const effect of type.effects) {
      assert.doesNotMatch((effect.lines || []).join(' '), /Aggravat/);
      assert.equal(effect.stats?.aggravateBleedChance, undefined);
      assert.equal(effect.stats?.aggravateBleedOnCritChance, undefined);
    }
  }
});

test('Bloodletting keeps its 3.19 bleed lines without aggravate', () => {
  const node = POB_NODES.find(entry => entry.pobId === 26294);
  assert.equal(node.pobName, 'Bloodletting');
  assert.equal(node.stats.bleedDotMultiplier, .15);
  assert.deepEqual(node.conditions, [
    {combat:'enemyBleeding', tags:['攻击'], stats:{attackPct:.4}},
  ]);
  const s = createGame('duelist', 8127);
  s.level = 100;
  const result = perform(s, 'allocate-path', {nodeId:'pob-26294'});
  assert.ok(result.ok, result.message);
  const stats = getStats(s);
  assert.equal(stats.bleedDotMultiplier, .15);
  assert.equal(stats.bleedChance, .4);
  assert.equal(stats.aggravateBleedChance || 0, 0);
  assert.equal(stats.aggravateBleedOnCritChance || 0, 0);
  assert.deepEqual(stats.passiveCombatChecks, [
    {condition:'enemyBleeding', active:false},
  ]);
});

test('eldritch aggravate families never roll (cleaned 2026-12-29)', () => {
  for (let rank = 1; rank <= 6; rank++) {
    for (const def of eldritchPool('gloves', 'ichor', rank)) {
      assert.doesNotMatch(def.text, /Aggravat/);
    }
  }
});
