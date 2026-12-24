import assert from 'node:assert/strict';
import test from 'node:test';
import {ITEM_BASES} from '../src/data/item-base-data.mjs';
import {applyBase} from '../src/items/item-bases.mjs';
import {createGame, generateItem, getStats} from '../src/core/engine.mjs';
import {makePobMod, pobMod, pobModStats, pobModText, validatePobMod} from '../src/items/pob-mods.mjs';

const MODIFIERS = [
  ['DamagePerBlockChanceInfluence1','crusader'],
  ['DamagePerBlockChanceUber1_','elder'],
];
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, actual + ' ≠ ' + expected);

function shield(state, influence, modifierId) {
  const base = ITEM_BASES.find(item => item.english === 'Splintered Tower Shield');
  assert.ok(base);
  const item = generateItem(state, 100, 'normal', 'offhand');
  applyBase(item, base, () => 0);
  item.rarity = 'rare';
  item.influences = [influence];
  const modifier = makePobMod(item, modifierId, () => 0);
  assert.ok(modifier, modifierId);
  item.prefixes.push(modifier);
  state.equipment.offhand = item;
  return {item,modifier};
}

test('两条 PoB 格挡伤害词缀是固定 1% 系数，保留 PoB 文本与装备生成', () => {
  for (const [id,influence] of MODIFIERS) {
    const definition = pobMod(id);
    assert.ok(definition, id);
    assert.deepEqual(definition.lines, ['1% increased Damage per 1% Chance to Block Attack Damage']);
    assert.deepEqual(definition.ranges, [
      {min:1,max:1,step:1},
      {min:1,max:1,step:1},
    ]);
    assert.equal(definition.mapped, true);

    const state = createGame('warrior', 781);
    const {item,modifier} = shield(state, influence, id);
    assert.deepEqual(modifier.values, [1,1]);
    assert.equal(modifier.value, .01);
    assert.deepEqual(pobModStats(modifier), {
      local:{},global:{damagePctPerBlockChance:.01},
    });
    assert.match(pobModText(modifier), /每 1% 攻击格挡率提高 1% 伤害/);
    assert.ok(validatePobMod(item, 'prefixes', modifier));
  }
});

test('装备两种来源的固定格挡伤害系数时，按封顶攻击格挡率换算伤害百分比', () => {
  for (const [index,[id,influence]] of MODIFIERS.entries()) {
    const state = createGame('warrior', 782 + index);
    state.level = 100;
    const {item} = shield(state, influence, id);
    const boosted = getStats(state);
    const control = structuredClone(state);
    control.equipment.offhand.prefixes = [];
    const baseline = getStats(control);

    assert.equal(boosted.damagePctPerBlockChance, .01, id);
    assert.equal(boosted.block, baseline.block, id);
    near(boosted.damagePct - baseline.damagePct, boosted.block * 100 * .01);
    near(boosted.globalIncrease - baseline.globalIncrease, boosted.block);
    assert.equal(item.prefixes[0].id, id);
  }
});
