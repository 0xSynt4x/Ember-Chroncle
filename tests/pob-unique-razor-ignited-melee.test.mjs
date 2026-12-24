import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame, generateItem, getStats} from '../src/core/engine.mjs';
import {applyPobUnique, POB_UNIQUES, pobUniqueStats} from '../src/items/pob-uniques.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const razor = POB_UNIQUES.find(def => def.english === 'Razor of the Seventh Sun');
const conditionalLine = razor.lines.find(line =>
  line.text === '100% increased Melee Physical Damage against Ignited Enemies');
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < .002, `${actual} != ${expected}`);

function equippedRazor() {
  const state = createGame('duelist', 7631);
  state.level = 100;
  equipGemAttributes(state);
  const weapon = generateItem(state, 100, 'unique', 'weapon', 'sword', razor.id);
  state.equipment.weapon = applyPobUnique(weapon, razor.id, () => 0);
  return state;
}

test('Razor maps its full melee physical damage condition from the PoB source line', () => {
  assert.ok(razor);
  assert.ok(conditionalLine);
  assert.equal(conditionalLine.mapped, true);
  assert.deepEqual(conditionalLine.keys, ['physicalAttackPct']);
  assert.equal(conditionalLine.label, '敌人被点燃时 · 近战物理伤害');
  assert.equal(conditionalLine.local, false);
  assert.equal(conditionalLine.scale, .01);
  assert.equal(conditionalLine.meleeOnly, true);
  assert.equal(conditionalLine.attackOnly, true);
  assert.equal(conditionalLine.condition, 'enemyIgnited');
});

test('Razor grants the bonus only to melee attacks while an ignite remains active', () => {
  const state = equippedRazor();
  state.enemy = {ailments:[{kind:'ignite', rate:10, remaining:1}]};
  assert.equal(getStats(state).physicalAttackPct, 1);

  state.enemy.ailments[0].remaining = 0;
  assert.equal(getStats(state).physicalAttackPct, 0);

  state.skillId = 'ice-shot';
  state.enemy.ailments[0].remaining = 1;
  assert.equal(pobUniqueStats(state.equipment.weapon, state, true).global.physicalAttackPct, undefined);

  state.skillId = 'cleave';
  assert.equal(pobUniqueStats(state.equipment.weapon, state, true).global.physicalAttackPct, 1);
  assert.equal(pobUniqueStats(state.equipment.weapon, state, false).global.physicalAttackPct, undefined);
});

test('Razor applies its ignited-target melee physical increase through combat stats', () => {
  const unignited = equippedRazor();
  const ignited = structuredClone(unignited);
  const enemy = {name:'燃烧测试目标', hp:1e9, maxHp:1e9, damage:0, interval:10,
    isBoss:false, actions:0, ailments:[], chill:0, chillTime:0, shock:0, shockTime:0, stun:0};
  unignited.enemy = structuredClone(enemy);
  ignited.enemy = {...enemy, ailments:[{kind:'ignite', rate:10, remaining:2}]};

  const plainStats = getStats(unignited);
  const igniteStats = getStats(ignited);
  assert.equal(plainStats.physicalAttackPct, 0);
  assert.equal(igniteStats.physicalAttackPct, 1);
  near(igniteStats.typedDamage, plainStats.typedDamage *
    (plainStats.globalIncrease + 1) / plainStats.globalIncrease);
});
