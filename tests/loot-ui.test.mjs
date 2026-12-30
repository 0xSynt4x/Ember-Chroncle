import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const app = readFileSync(new URL('../src/app.mjs', import.meta.url), 'utf8');
const field = readFileSync(new URL('../src/game/field.mjs', import.meta.url), 'utf8');
const wardrobe = readFileSync(new URL('../src/items/wardrobe.mjs', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');

test('掉落设置接线：无出售设置、过滤器导入/启停/保护、行囊弹窗入口', () => {
  assert.doesNotMatch(app, /data-setting="autoSellTier"|data-setting="autoSalvage"/);
  assert.doesNotMatch(app, /卖 T4 及以下|出售蓝及以下/);
  assert.match(app, /data-action="loot-filter-open"/);
  assert.match(app, /id="loot-filter-text"/);
  assert.match(app, /id="loot-filter-preset-select"/);
  assert.match(app, /id="loot-filter-custom-select"/);
  assert.doesNotMatch(app, /data-action="loot-filter-preset"/);
  assert.match(app, /accept="\.filter,text\/plain"/);
  assert.match(app, /case 'loot-filter-import'/);
  assert.match(app, /case 'loot-filter-toggle':case 'loot-filter-protect'/);
  assert.match(app, /lootControl:lootControls/);
  assert.match(wardrobe, /lootControl\(\)/);
});

test('面板口径：IIQ/IIR 原始与有效值、旧掉率文案清零', () => {
  assert.match(app, /物品数量 IIQ/);
  assert.match(app, /物品稀有度 IIR/);
  assert.match(app, /diminishedBonus\(stats\.itemQuantity/);
  // 剧情隐藏 IIR 已去掉（2026-12-28）：IIR 行只读 stats.itemRarity
  assert.match(app, /diminishedBonus\(stats\.itemRarity/);
  assert.doesNotMatch(app, /campaignHiddenIIR/);
  assert.match(app, /每成员装备期望/);
  assert.doesNotMatch(app, /1\.36%|3\.2%|首件最迟|第 20 杀必掉/);
});

test('战斗怪群显示：存活点、主怪标记、副标题计数', () => {
  assert.match(field, /id="enemy-pack-pips"/);
  assert.match(field, /主怪 \+ 随从/);
  assert.match(field, /怪群存活/);
  assert.match(css, /\.enemy-pack-pips i\.alive/);
  assert.match(css, /\.enemy-pack-pips i\.leader/);
  assert.match(css, /\.loot-filter-text/);
});
