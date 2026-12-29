import test from 'node:test';
import {existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import {TREE_NODES} from '../src/core/data.mjs';
import {POB_NODES} from '../src/data/pob-tree-data.mjs';
import {advanceGame, claimOffline, createGame, deserializeGame, getStats, perform, serializeGame} from '../src/core/engine.mjs';
import {renderCharacterSheet} from '../src/ui/character-attributes-view.mjs';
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
  // Minimum charges are a source by themselves; no orb action exists.
  assert.equal(state.charges.enabled, true);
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
  const labels = {frenzy:'狂怒球', power:'暴击球', endurance:'耐力球'};
  for (const [pobId, key] of minimumNodes) {
    const type = key === 'minPowerCharges' ? 'power' : key === 'minFrenzyCharges' ? 'frenzy' : 'endurance';
    const state = build(pobId);
    const stats = getStats(state);
    assert.equal(stats[key], 1);
    assert.equal(state.charges.minimum[type], 1);
    assert.deepEqual(state.charges.stacks[type], [0]);
    assert.equal(state.charges.sources[key], 1);
    assert.equal(state.charges.duration[type], 10);
    assert.equal(state.charges.cap[type], 3);
    assert.equal(stats.chargeCounts[type], 1);
    // Counts live on the character sheet; there is no orb card.
    const sheet = renderCharacterSheet(stats, {charges: state.charges});
    assert.match(sheet, new RegExp(`${labels[type]} 1 / 上限 3`));
    assert.doesNotMatch(sheet, /orb-panel|三色球策略|击杀后清空|跨遭遇保留/);
    // The minimum charge carries the original per-charge effect:
    // frenzy +4% attack/cast speed, power 40% increased crit chance,
    // endurance +4% elemental resistance and +4% physical reduction.
    const bare = structuredClone(state);
    bare.charges.stacks[type] = [];
    const bareStats = getStats(bare);
    const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${type}: ${a} vs ${b}`);
    if (type === 'frenzy') {
      // 4% from the charge itself plus the path's per-frenzy-charge
      // attack speed passive (pob-16213, 2%); cast speed is the base 4%.
      near(stats.attackSpeed - bareStats.attackSpeed, .06);
      near(stats.castSpeed - bareStats.castSpeed, .04);
    } else if (type === 'power') {
      // 40% increased crit chance from the charge itself, plus the
      // path's per-power-charge crit passive (pob-16954, 8%).
      near(stats.critChancePct - bareStats.critChancePct, .48);
    } else {
      near(stats.resistance - bareStats.resistance, .04);
      near(stats.reduction - bareStats.reduction, .04);
    }
    assert.equal(state.charges.enabled,true);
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
