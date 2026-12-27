import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, advanceGame, perform, serializeGame, deserializeGame, generateItem, getStats}
  from '../src/core/engine.mjs';
import {LOOT_TUNING, diminishedBonus, quantityMultiplier, rarityMultiplier, packMultiplier,
  campaignHiddenIIR}
  from '../src/core/loot-tuning.mjs';
import {uniqueTier, pickUniqueByTier} from '../src/items/unique-tiers.mjs';
import {parseLootFilter, filterDecision, autoSellDecision} from '../src/items/loot-filter.mjs';
import {pobUniquesForSlot} from '../src/items/pob-uniques.mjs';

test('IIQ/IIR 递减与分组叠加公式', () => {
  assert.equal(diminishedBonus(0), 0);
  assert.ok(Math.abs(diminishedBonus(1) - 2 / 3) < 1e-9);
  assert.ok(Math.abs(diminishedBonus(.5) - .4) < 1e-9);
  // 玩家 100% IIQ（有效 67%）× 怪物魔法 +60% × 地图 +80%
  const qm = quantityMultiplier({playerIIQ: 1, monsterQuantity: .6, mapQuantity: .8});
  assert.ok(Math.abs(qm - (1 + 2 / 3) * 2.4) < 1e-9);
  const rm = rarityMultiplier({playerIIR: 0, monsterRarity: 3, mapRarity: .4});
  assert.ok(Math.abs(rm - 4.4) < 1e-9);
});

test('剧情隐藏 IIR：69 级前逐级递减、69 级归零，与装备 IIR 叠加走递减', () => {
  assert.equal(LOOT_TUNING.campaignHiddenIIRMax, 2);
  assert.equal(LOOT_TUNING.campaignHiddenIIREndLevel, 69);
  assert.ok(Math.abs(campaignHiddenIIR(1) - 2) < 1e-9, '1 级 +200%');
  assert.ok(Math.abs(campaignHiddenIIR(34) - 2 * 35 / 68) < 1e-9, '34 级约 +103%');
  assert.ok(Math.abs(campaignHiddenIIR(68) - 2 / 68) < 1e-9, '68 级约 +3%');
  assert.equal(campaignHiddenIIR(69), 0);
  assert.equal(campaignHiddenIIR(100), 0);
  // 与装备 IIR 先相加再递减：34 级穿 100% IIR 装备，原始合计 1+70/68，
  // 有效值按合计走 x/(1+x/2)，小于两者各自递减后再相加。
  const equipIIR = 1, hidden = campaignHiddenIIR(34);
  const rm = rarityMultiplier({playerIIR: equipIIR + hidden});
  assert.ok(Math.abs(rm - (1 + diminishedBonus(equipIIR + hidden))) < 1e-9);
  assert.ok(diminishedBonus(equipIIR + hidden)
    < diminishedBonus(equipIIR) + diminishedBonus(hidden));
  // 69 级只剩装备 IIR
  assert.ok(Math.abs(rarityMultiplier({playerIIR: equipIIR + campaignHiddenIIR(69)})
    - (1 + diminishedBonus(equipIIR))) < 1e-9);
  // 隐藏值不进 stats，面板 IIR 显示不含它（新角色 1 级裸装为 0）
  const s = createGame('ranger', 5);
  assert.equal(s.level, 1);
  assert.equal(getStats(s).itemRarity || 0, 0);
});

test('范围对群倍率封顶 2.5', () => {
  assert.equal(packMultiplier({}, {}), 1);
  assert.equal(packMultiplier({areaOfEffectPct: 10, additionalProjectiles: 10}, {}),
    LOOT_TUNING.packMultiplierCap);
  assert.ok(packMultiplier({areaOfEffectPct: 1}, {}) > 1);
});

test('档位核对件与抽档份额', () => {
  const belts = pobUniquesForSlot('belt', 100);
  const headhunter = belts.find(d => /Headhunter/.test(d.id));
  assert.equal(uniqueTier(headhunter), 0);
  const bodies = pobUniquesForSlot('body', 100);
  const tabula = bodies.find(d => /Tabula/.test(d.id));
  // 用户定版：社区表最新列 T3、旧列 T4，顶多 T4
  assert.equal(uniqueTier(tabula), 4);
  // 全局抽档份额接近社区权重（T5 约 54%）
  const pool = ['weapon', 'offhand', 'helmet', 'body', 'gloves', 'boots', 'belt', 'amulet', 'ring']
    .flatMap(slot => pobUniquesForSlot(slot, 100));
  let seed = 99;
  const roll = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
    return (seed >>> 0) / 4294967296; };
  const counts = {};
  for (let i = 0; i < 20000; i++) {
    const def = pickUniqueByTier(pool, roll);
    counts[uniqueTier(def)] = (counts[uniqueTier(def)] || 0) + 1;
  }
  assert.ok(counts[5] / 20000 > .48 && counts[5] / 20000 < .60, `T5 份额 ${counts[5] / 20000}`);
  assert.ok((counts[0] || 0) / 20000 < .002, 'T0 份额极低');
});

test('怪群生成与成员掉落结算', () => {
  const s = createGame('ranger', 42);
  s.running = true;
  advanceGame(s, 120);
  assert.ok(s.kills > 0, '有击杀');
  assert.ok(s.lootStats.drops > 0, '有装备掉落');
  if (s.enemy?.pack) {
    assert.ok(s.enemy.pack.size >= 1);
    assert.ok(s.enemy.pack.alive <= s.enemy.pack.size);
  }
  const back = deserializeGame(serializeGame(s));
  assert.equal(back.autoSellTier, 4);
});

test('过滤器解析与判定：Hide 卖、Show 留、Continue、不支持不误卖', () => {
  const parsed = parseLootFilter(`
# comment
Hide
    Rarity Normal
    Continue
Show
    Rarity Unique
Hide
    HasExplicitMod "foo"
Show
`);
  assert.equal(parsed.report.blocks, 4);
  assert.ok(parsed.report.unsupported.some(u => u.name === 'HasExplicitMod'));
  assert.equal(filterDecision(parsed, {rarity: 'unique', level: 80}), 'keep');
  // Continue 后继续匹配，最终 Show 兜底保留
  assert.equal(filterDecision(parsed, {rarity: 'normal', level: 10}), 'keep');
  const hideOnly = parseLootFilter('Hide\n    Rarity <= Magic\nShow\n    Rarity Rare');
  assert.equal(filterDecision(hideOnly, {rarity: 'magic', level: 10}), 'sell');
  assert.equal(filterDecision(hideOnly, {rarity: 'rare', level: 10}), 'keep');
});

test('档位自动出售与 T2 保护', () => {
  const s = createGame('ranger', 7);
  const belt = generateItem(s, 100, 'unique', 'belt');
  // 默认卖 T4 及以下：构造判定只看档位逻辑
  s.autoSellTier = 4;
  const tier = uniqueTier({id: belt.uniqueId, english: belt.uniqueId.split('/').pop()});
  assert.equal(autoSellDecision(s, belt), tier >= 4);
  s.autoSellTier = -1;
  assert.equal(autoSellDecision(s, belt), false);
  // 过滤器 Hide 全卖时 T2 以上受保护
  perform(s, 'lootFilter', {action: 'import', text: 'Hide\n    Rarity Unique'});
  s.autoSellTier = -1;
  assert.equal(autoSellDecision(s, belt), tier > 2);
  perform(s, 'lootFilter', {action: 'protect', enabled: false});
  assert.equal(autoSellDecision(s, belt), true);
});

test('过滤器 Class/BaseType 英文映射：腰带/胸甲/英文基底与传奇名', () => {
  const s = createGame('ranger', 3);
  const belt = generateItem(s, 80, 'rare', 'belt');
  const body = generateItem(s, 80, 'unique', 'body');
  const decide = (text, item) => filterDecision(parseLootFilter(text), item);
  assert.equal(decide('Hide\n    Class Belts', belt), 'sell');
  assert.equal(decide('Hide\n    Class Helmets', belt), null);
  assert.equal(decide('Show\n    Class "Body Armours"', body), 'keep');
  assert.equal(decide('Hide\n    Class Belts', body), null);
  // 英文基底名（Rustic Sash）与中文基底名都能命中
  assert.equal(decide('Hide\n    BaseType "Rustic Sash"', belt), 'sell');
  assert.equal(decide(`Hide\n    BaseType "${belt.baseName}"`, belt), 'sell');
  // 传奇英文名命中，未命中的传奇名不误卖
  const english = body.uniqueId.split('/').pop();
  assert.equal(decide(`Show\n    BaseType "${english}"`, body), 'keep');
  assert.equal(decide('Hide\n    BaseType "Tabula Rasa"', body),
    english === 'Tabula Rasa' ? 'sell' : null);
});
