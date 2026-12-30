// 自动出售全走过滤器（2026-12-30）：无稀有度/传奇档位出售设置；
// 启用/导入过滤器补卖行囊未动过存量，读档不补卖，Show 保留。
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, generateItem, perform, serializeGame, deserializeGame}
  from '../src/core/engine.mjs';
import {autoSellDecision} from '../src/items/loot-filter.mjs';

const T5 = 'pob/unique/axe/The Screaming Eagle';
const T4 = 'pob/unique/sword/The Goddess Bound';
const T3 = 'pob/unique/sword/Oni-Goroshi';
const T2 = "pob/unique/helmet/Asenath's Mark";

function drop(s, uniqueId, patch = {}) {
  const item = generateItem(s, 20, 'unique', undefined, undefined, uniqueId);
  item.drop = true;
  Object.assign(item, patch);
  s.inventory.push(item);
  return item;
}

test('无出售设置：新建角色无字段，旧动作拒绝', () => {
  const s = createGame('ranger', 11);
  assert.equal('autoSalvage' in s, false);
  assert.equal('autoSellTier' in s, false);
  assert.equal(perform(s, 'autoSalvage', {mode: 'rare'}).ok, false);
  assert.equal(perform(s, 'autoSellTier', {tier: 3}).ok, false);
});

test('启用过滤器 Hide 补卖存量，T2 保护与锁定留下', () => {
  const s = createGame('ranger', 12);
  const t3 = drop(s, T3), t4 = drop(s, T4), t5 = drop(s, T5);
  const t2 = drop(s, T2), locked = drop(s, T3, {protected: true});
  const moved = drop(s, T3, {drop: false});
  const stashed = drop(s, T3); s.inventory.pop(); s.stash.push(stashed);
  const result = perform(s, 'lootFilter',
    {action: 'import', text: 'Hide\n    Rarity Unique'});
  assert.equal(result.ok, true);
  assert.match(result.message, /补卖行囊中 3 件/);
  assert.deepEqual(s.inventory.map(i => i.id), [t2.id, locked.id, moved.id]);
  assert.deepEqual(s.stash.map(i => i.id), [stashed.id]);
  assert.ok(![t3, t4, t5].some(i => s.inventory.includes(i)));
});

test('Show 保留传奇，读档不补卖，旧出售字段删除', () => {
  const s = createGame('ranger', 13);
  perform(s, 'lootFilter', {action: 'import', text: 'Show\n    Rarity Unique'});
  const t3 = drop(s, T3), t5 = drop(s, T5);
  assert.equal(autoSellDecision(s, t3), false);
  const raw = JSON.parse(serializeGame(s));
  raw.autoSalvage = 'rare'; raw.autoSellTier = 3;
  const back = deserializeGame(JSON.stringify(raw));
  assert.equal('autoSalvage' in back, false);
  assert.equal('autoSellTier' in back, false);
  assert.deepEqual(back.inventory.map(i => i.id), [t3.id, t5.id]);
});

test('未启用过滤器全保留，Hide 才卖', () => {
  const s = createGame('ranger', 14);
  const t5 = drop(s, T5);
  assert.equal(autoSellDecision(s, t5), false);
  perform(s, 'lootFilter', {action: 'import', text: 'Hide\n    Rarity Unique'});
  assert.equal(autoSellDecision(s, t5), true);
  perform(s, 'lootFilter', {action: 'toggle', enabled: false});
  assert.equal(autoSellDecision(s, t5), false);
});
