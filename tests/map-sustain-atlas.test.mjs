import test from 'node:test';
import assert from 'node:assert/strict';
import {mapDropTier, packLeadSeconds, LOOT_TUNING} from '../src/core/loot-tuning.mjs';
import {HARVEST_CRAFTS, harvestRemoveAddCost} from '../src/game/league-panels.mjs';

const seq = values => { let i = 0; return () => values[Math.min(i++, values.length - 1)]; };

test('map drop tier caps by monster rarity (3.19)', () => {
  // No tier-down, voidstone upgrade succeeds: normal caps at same tier.
  assert.equal(mapDropTier({tier: 10, rarity: 'normal', voidstones: 4,
    roll: seq([.9, 0, 0])}), 10);
  assert.equal(mapDropTier({tier: 10, rarity: 'magic', voidstones: 4,
    roll: seq([.9, 0, 0])}), 11);
  assert.equal(mapDropTier({tier: 10, isBoss: true, voidstones: 4,
    roll: seq([.9, 0, 0, 0])}), 12);
  assert.equal(mapDropTier({tier: 16, isBoss: true, voidstones: 4,
    roll: seq([.9, 0, 0, 0])}), 16);
});

test('voidstone + completion upgrade chance stacks with overflow', () => {
  // 2 voidstones (50%) + 60 completions (60%) = 110%: first upgrade
  // guaranteed, second at 10% (roll 0 succeeds) -> +2 within boss cap.
  assert.equal(mapDropTier({tier: 10, isBoss: true, voidstones: 2,
    completions: 60, roll: seq([.9, .9, 0, 0])}), 12);
  // Tier-down 30% applies before upgrades.
  assert.equal(mapDropTier({tier: 10, rarity: 'rare', roll: seq([0, .9])}), 9);
});

test('packLead coefficients come from loot-tuning', () => {
  assert.equal(packLeadSeconds({movementSpeed: .4, interval: 2}),
    .4 * LOOT_TUNING.packLead.movement);
  assert.equal(packLeadSeconds({movementSpeed: 10, interval: .4}), .2);
  assert.equal(packLeadSeconds({movementSpeed: -1, interval: 1}), 0);
});

test('harvest 3.19: no augment, remove-add costs by tag group', () => {
  assert.ok(!HARVEST_CRAFTS.some(c => c.id === 'augment'));
  assert.deepEqual(harvestRemoveAddCost('fire'), {wild: 15000});
  assert.deepEqual(harvestRemoveAddCost('life'), {primal: 17500});
  assert.deepEqual(harvestRemoveAddCost('speed'), {vivid: 20000});
});
