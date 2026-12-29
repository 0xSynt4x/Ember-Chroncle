// Currency income audit (user report 2026-12-28): offline settlement
// granted equipment but no currency, and vendor-sale proceeds must land
// in the same s.currency ledger the crafting page reads.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, estimateOffline, generateItem, perform} from '../src/core/engine.mjs';
import {rollCurrencyDrops} from '../src/core/systems.mjs';
import {LOOT_TUNING} from '../src/core/loot-tuning.mjs';
import {sellItems} from '../src/items/vendor.mjs';

test('offline settlement grants currency drops, not just equipment', () => {
  const s = createGame('ranger', 123);
  s.level = 50;
  s.zoneId = 12;
  s.highestZone = 12;
  for (const slot of ['weapon','body','helmet','boots','gloves','belt']) s.equipment[slot] = generateItem(s, 50, 'rare', slot);
  perform(s, 'toggle'); s.autoAdvance = false;
  const before = {...s.currency};
  const report = estimateOffline(s, 3600);
  assert.ok(report.currency > 10, `offline currency ${report.currency}`);
  assert.ok(s.currency.alteration > before.alteration, 'alteration credited');
  assert.ok(s.currency.transmute > before.transmute, 'transmute credited');
  assert.ok(s.currency.chaos > before.chaos, 'chaos credited at zone level >= 12');
});

test('vendor sale proceeds land in the crafting currency ledger', () => {
  const s = createGame('ranger', 7);
  const items = Array.from({length: 20}, () => generateItem(s, 20, 'magic'));
  const before = s.currency.alteration + (s.currency['alteration-shard'] || 0) / 20;
  const sold = sellItems(s, items);
  assert.ok(sold.text.includes('改造石'), sold.text);
  const after = s.currency.alteration + (s.currency['alteration-shard'] || 0) / 20;
  assert.ok(after > before, 'shards merged into the same ledger');
  // Manual salvage through perform credits the same ledger.
  const item = generateItem(s, 20, 'rare');
  s.inventory.push(item);
  const shardsBefore = s.currency['alteration-shard'] || 0;
  const result = perform(s, 'salvage', {id: item.id});
  assert.ok(result.ok, result.message);
  assert.ok((s.currency['alteration-shard'] || 0) !== shardsBefore
    || s.currency.alteration > 0, 'salvage credited');
});

test('per-member currency expectation at campaign levels', () => {
  const s = createGame('ranger', 999);
  const members = 100000;
  for (let i = 0; i < members; i++)
    rollCurrencyDrops(s, 20, {multiplier: 1, memberFactor: LOOT_TUNING.currencyMemberFactor});
  // Per 1000 members: alteration ~17, transmute ~12.5, chaos ~2.8,
  // regret ~1.8, gemcutter ~0.6 (design rates x member factor .9).
  const per1000 = id => s.currency[id] / 100;
  assert.ok(per1000('alteration') > 14 && per1000('alteration') < 20);
  assert.ok(per1000('transmute') > 10 && per1000('transmute') < 15);
  assert.ok(per1000('chaos') > 2 && per1000('chaos') < 3.6);
  assert.ok(per1000('regret') > 1.2 && per1000('regret') < 2.4);
  assert.ok(per1000('gemcutter') > .3 && per1000('gemcutter') < .9);
});
