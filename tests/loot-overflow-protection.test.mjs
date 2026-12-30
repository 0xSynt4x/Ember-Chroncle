// 满包溢出保护补测（2026-12-31 用户拍板）：Show/T2 保护装备满包
// 不卖。基础 Show 旧件/新件与 T2 未启用过滤器场景见
// drop-experience.test.mjs，这里补 T2 Hide、非保护仍卖、旧件存量
// ctx 与离线 batch 同口径。
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, generateItem, storeDrop, createLootBatch,
  lootReplacementTarget} from '../src/core/engine.mjs';
import {parseLootFilter} from '../src/items/loot-filter.mjs';

function setFilter(s, text, enabled = true) {
  s.lootFilter = {enabled, text, preset: null, copyOf: null,
    customId: null, name: null, parsed: parseLootFilter(text)};
}
const dropped = item => { item.drop = true; return item; };

test('新 T2 传奇被过滤器 Hide 时满包不卖：不进包、计数与日志口径', () => {
  const s = createGame('ranger', 201);
  setFilter(s, 'Hide\n\tRarity Unique');
  const filler = dropped(generateItem(s, 1, 'normal', 'gloves'));
  s.inventoryLimit = 1; s.inventory = [filler];
  const currency = {...s.currency};
  const kaom = generateItem(s, 86, 'unique', 'weapon', 'axe',
    "pob/unique/axe/Kaom's Primacy"); // T2，filterProtect 默认开
  assert.equal(storeDrop(s, kaom, true), 'discarded');
  assert.deepEqual(s.inventory, [filler], '未进包');
  assert.deepEqual(s.currency, currency, '未出售，无出售收益');
  assert.deepEqual(
    (({drops, uniques, retained, salvaged, replacements, protected: p}) =>
      ({drops, uniques, retained, salvaged, replacements, protected: p}))(s.lootStats),
    {drops: 1, uniques: 1, retained: 0, salvaged: 0, replacements: 0, protected: 1},
    '只记 drops/uniques/protected，不记 retained/salvaged');
  const logs = s.log.filter(entry => entry.text.includes(kaom.name));
  assert.equal(logs.length, 1);
  assert.match(logs[0].text, /未拾取，未出售/);
  assert.doesNotMatch(logs[0].text, /已出售|拾取传奇/);

  // 关掉 T2 保护后同一 Hide 判定照常自动出售（保护开关真生效）。
  const off = createGame('ranger', 202);
  setFilter(off, 'Hide\n\tRarity Unique');
  off.filterProtect = false;
  off.inventoryLimit = 1;
  off.inventory = [dropped(generateItem(off, 1, 'normal', 'gloves'))];
  const kaom2 = generateItem(off, 86, 'unique', 'weapon', 'axe',
    "pob/unique/axe/Kaom's Primacy");
  assert.equal(storeDrop(off, kaom2, true), 'sold');
  assert.equal(off.lootStats.salvaged, 1);
  assert.equal(off.lootStats.protected, 0);
});

test('非保护新掉落满包仍出售；未启用/未命中不算旧件 Show 保护', () => {
  // 过滤器只 Show 传奇：稀有新掉落未命中、无可替换旧件时照常卖。
  const s = createGame('ranger', 203);
  setFilter(s, 'Show\n\tRarity Unique');
  const filler = dropped(generateItem(s, 1, 'normal', 'gloves'));
  s.inventoryLimit = 1; s.inventory = [filler];
  assert.equal(storeDrop(s, generateItem(s, 50, 'rare', 'helmet'), true), 'sold');
  assert.deepEqual(s.inventory, [filler]);
  assert.equal(s.lootStats.salvaged, 1);
  assert.equal(s.lootStats.protected, 0);
  assert.equal(s.lootStats.retained, 0);

  // 旧件在过滤器未启用或未命中时仍可被更强新掉落替换出售，
  // 不因「保留」口径全包永不腾位。
  for (const [text, enabled] of [['Show\n\tRarity Normal', false],
      ['Show\n\tRarity Unique', true]]) {
    const t = createGame('ranger', 204);
    setFilter(t, text, enabled);
    const old = dropped(generateItem(t, 1, 'normal', 'helmet'));
    t.inventoryLimit = 1; t.inventory = [old];
    const incoming = generateItem(t, 50, 'rare', 'helmet');
    assert.equal(storeDrop(t, incoming, true), 'replaced',
      `enabled=${enabled} text=${JSON.stringify(text)}`);
    assert.deepEqual(t.inventory, [incoming]);
    assert.equal(t.lootStats.salvaged, 1);
    assert.equal(t.lootStats.replacements, 1);
  }
});

test('旧件 Show 判定用存量 ctx：areaLevel 按物等、mapTier 按物等推导', () => {
  const s = createGame('ranger', 205); // 当前区域低等级
  const old = dropped(generateItem(s, 83, 'normal', 'helmet'));
  const incoming = generateItem(s, 100, 'rare', 'helmet');
  // 存量 ctx：areaLevel=83、mapTier=min(16,83-67)=16，两条件都命中
  // 才 Show；若误用当前区域判定则不会 Show、旧件会被选作替换目标。
  setFilter(s, 'Show\n\tAreaLevel >= 83\n\tMapTier >= 16');
  assert.equal(lootReplacementTarget([old], incoming, s), -1);
  setFilter(s, 'Show\n\tAreaLevel >= 84');
  assert.equal(lootReplacementTarget([old], incoming, s), 0,
    '存量 ctx 不命中时旧件仍可替换');
});

test('离线 batch 同口径：Show 旧件不被替换，Show 新件无位时不卖', () => {
  const s = createGame('ranger', 206);
  setFilter(s, 'Show\n\tRarity Rare');
  const oldShow = dropped(generateItem(s, 1, 'rare', 'ring1'));
  const weak = dropped(generateItem(s, 1, 'normal', 'ring1'));
  s.inventoryLimit = 2; s.inventory = [oldShow, weak];
  const batch = createLootBatch(s);
  // 第一件 Show 新掉落只能替换非保护的 weak，oldShow 不动；
  // batch 内 eligible 缓存随之建立。
  const first = generateItem(s, 100, 'rare', 'ring1');
  assert.equal(storeDrop(s, first, true, batch), 'replaced');
  assert.deepEqual(s.inventory, [oldShow, first]);
  // 第二件 Show 新掉落：包内两件都是 Show（first 入包后同为存量
  // Show），无合格替换位，宁可不进包也不出售。
  const currency = {...s.currency};
  const second = generateItem(s, 100, 'rare', 'ring1');
  assert.equal(storeDrop(s, second, true, batch), 'discarded');
  assert.deepEqual(s.inventory, [oldShow, first]);
  assert.deepEqual(s.currency, currency, 'batch 路径同样无出售收益');
  assert.deepEqual(
    (({drops, retained, salvaged, replacements, protected: p}) =>
      ({drops, retained, salvaged, replacements, protected: p}))(s.lootStats),
    {drops: 2, retained: 1, salvaged: 1, replacements: 1, protected: 1});
});
