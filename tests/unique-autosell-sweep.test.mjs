// 传奇档位自动出售补卖：判定只在掉落瞬间跑，设置改严/旧存档里
// 设置生效前掉的低档传奇会堆在行囊（批量出售又不卖传奇）。
// 改设置与读档时按当前设置补卖未动过的掉落传奇。
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, generateItem, perform, serializeGame, deserializeGame}
  from '../src/core/engine.mjs';
import {autoSellDecision} from '../src/items/loot-filter.mjs';

// 已知档位件（dropLevel 均 <=10）：T5/T4/T3/T2。
const T5 = 'pob/unique/axe/The Screaming Eagle';
const T4 = 'pob/unique/sword/The Goddess Bound';
const T3 = 'pob/unique/sword/Oni-Goroshi';
const T2 = "pob/unique/helmet/Asenath's Mark";

function drop(s, uniqueId, patch = {}) {
  const item = generateItem(s, 20, 'unique', undefined, undefined, uniqueId);
  item.drop = true; // 掉落后未动过
  Object.assign(item, patch);
  s.inventory.push(item);
  return item;
}

test('改设置卖 T3 及以下：补卖行囊里已有的 T3/T4/T5，T2 留下', () => {
  const s = createGame('ranger', 11);
  assert.equal(s.autoSellTier, -1); // 默认传奇全留（2026-12-30），改设置才补卖
  const t3 = drop(s, T3), t4 = drop(s, T4), t5 = drop(s, T5), t2 = drop(s, T2);
  const result = perform(s, 'autoSellTier', {tier: 3});
  assert.equal(result.ok, true);
  assert.match(result.message, /补卖行囊中 3 件/);
  assert.deepEqual(s.inventory.map(i => i.id), [t2.id]);
  assert.ok(![t3, t4, t5].some(i => s.inventory.includes(i)));
});

test('补卖不动锁定、动过（drop=false）与仓库里的传奇', () => {
  const s = createGame('ranger', 12);
  const locked = drop(s, T3, {protected: true});
  const moved = drop(s, T3, {drop: false});
  const stashed = drop(s, T3); s.inventory.pop(); s.stash.push(stashed);
  perform(s, 'autoSellTier', {tier: 3});
  assert.deepEqual(s.inventory.map(i => i.id), [locked.id, moved.id]);
  assert.deepEqual(s.stash.map(i => i.id), [stashed.id]);
});

test('读档补卖旧存档传奇，设置本身存取不丢', () => {
  const s = createGame('ranger', 13);
  perform(s, 'autoSellTier', {tier: 3});
  drop(s, T3); drop(s, T5);
  const t2 = drop(s, T2);
  const back = deserializeGame(serializeGame(s));
  assert.equal(back.autoSellTier, 3);
  assert.deepEqual(back.inventory.map(i => i.id), [t2.id]);
});

test('补卖不看过滤器 Show，锁定留下，Hide 仍受 T2 保护', () => {
  const s = createGame('ranger', 14);
  perform(s, 'autoSellTier', {tier: 3});
  perform(s, 'lootFilter', {action: 'import', text: 'Show\n    Rarity Unique'});
  const sold = drop(s, T3);
  const locked = drop(s, T3, {protected: true});
  perform(s, 'autoSellTier', {tier: 3});
  assert.deepEqual(s.inventory.map(i => i.id), [locked.id]);
  assert.ok(!s.inventory.includes(sold));

  const s2 = createGame('ranger', 15);
  perform(s2, 'lootFilter', {action: 'import', text: 'Hide\n    Rarity Unique'});
  const t2 = drop(s2, T2), t3 = drop(s2, T3);
  perform(s2, 'autoSellTier', {tier: 3});
  assert.deepEqual(s2.inventory.map(i => i.id), [t2.id]);
  assert.ok(!s2.inventory.includes(t3));
});

test('关闭档位出售不补卖；新掉落判定 T3 边界', () => {
  const s = createGame('ranger', 16);
  const t3 = drop(s, T3);
  perform(s, 'autoSellTier', {tier: -1});
  assert.deepEqual(s.inventory.map(i => i.id), [t3.id]);
  s.autoSellTier = 3;
  assert.equal(autoSellDecision(s, t3), true);
  s.autoSellTier = 4;
  assert.equal(autoSellDecision(s, t3), false);
});

test('默认传奇全留：T5 不自动卖，过滤器 Hide 口径不动', () => {
  const s = createGame('ranger', 17);
  assert.equal(s.autoSellTier, -1);
  const t5 = drop(s, T5);
  assert.equal(autoSellDecision(s, t5), false);
  perform(s, 'lootFilter', {action: 'import', text: 'Hide\n    Rarity Unique'});
  assert.equal(autoSellDecision(s, t5), true, '过滤器 Hide 仍独立卖，未改过滤器');
});
