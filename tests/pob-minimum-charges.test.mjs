import test from 'node:test';
import {existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import {TREE_NODES} from '../src/core/data.mjs';
import {POB_NODES} from '../src/data/pob-tree-data.mjs';
import {advanceGame, claimOffline, createGame, deserializeGame, getStats, perform, serializeGame} from '../src/core/engine.mjs';
import {orbView} from '../src/ui/orb-view.mjs';
import {readTree} from '../tools/import-pob-tree.mjs';

const minimumNodes = [
  [9261, 'minPowerCharges', 'Power'],
  [64882, 'minEnduranceCharges', 'Endurance'],
  [58921, 'minFrenzyCharges', 'Frenzy'],
];

function act(state, action, payload) {
  const result = perform(state, action, payload);
  assert.ok(result.ok, result.message);
}

function build(pobId) {
  const state = createGame('scion', 3017);
  state.level = 100;
  act(state, 'allocate-path', {nodeId:`pob-${pobId}`});
  act(state, 'orb', {id:'retain'});
  return state;
}

test('PoB minimum charge notables map to live minimum charge stats', (t) => {
  if (!existsSync(new URL('../PathOfBuilding-dev/src/TreeData/3_29/tree.lua', import.meta.url))) { t.skip('local PoB source snapshot not present'); return; }
  const source = readTree();
  for (const [pobId, key, type] of minimumNodes) {
    const translated = POB_NODES.find(node => node.pobId === pobId);
    const runtime = TREE_NODES.find(node => node.pobId === pobId);
    assert.ok(source.nodes[pobId].stats.includes(`+1 to Minimum ${type} Charges`));
    assert.equal(translated.stats[key], 1);
    assert.equal(translated.unsupported, undefined);
    assert.equal(runtime.stats[key], 1);
  }
});

test('minimum charge passives unlock orbs and count for per-charge stats', () => {
  for (const [pobId, key] of minimumNodes) {
    const state = build(pobId);
    const stats = getStats(state);
    assert.equal(stats[key], 1);
    assert.equal(state.charges.minimum[key.replace('min', '').replace('Charges', '').toLowerCase()], 1);
    assert.equal(state.charges.stacks[
      key === 'minPowerCharges' ? 'power' : key === 'minFrenzyCharges' ? 'frenzy' : 'endurance'
    ][0], 0);
    assert.match(orbView(state, stats.mechanicAccess), /天赋最低 1 层/);
    assert.doesNotMatch(orbView(state, stats.mechanicAccess), /0 秒后掉层/);
    const withMinimum = stats.damagePct;
    assert.equal(state.charges.enabled,true);
    assert.equal(getStats(state).damagePct,withMinimum);
  }
});

test('minimum charges survive save reload and offline combat with live parity', () => {
  const state = build(9261);
  state.running = true;
  state.autoFlask = false;
  advanceGame(state, 0.25);
  Object.assign(state.enemy, {hp:1e9, maxHp:1e9, interval:10, damage:0});
  const save = serializeGame(state);
  const loaded = deserializeGame(save);
  assert.equal(loaded.charges.stacks.power[0], 0);
  const offline = deserializeGame(save);
  const online = deserializeGame(save);
  claimOffline(offline, 5);
  advanceGame(online, 5);
  assert.deepEqual(offline.charges, online.charges);
  assert.deepEqual(offline.charges.stacks.power.slice(0, offline.charges.minimum.power), [0]);
});
