// 过滤器导入专项：用真实风格 NeverSink 式样本核对提取与 PoE 语义。
// 物品字段按本作真实形状构造（孔颜色是中文红/绿/蓝/白、基底用真实 baseId）。
import test from 'node:test';
import assert from 'node:assert/strict';
import {parseLootFilter, filterDecision, autoSellDecision, overflowProtectedDecision}
  from '../src/items/loot-filter.mjs';
import {pobUniqueDefinition} from '../src/items/pob-uniques.mjs';
import {uniqueTier} from '../src/items/unique-tiers.mjs';

const decide = (text, item, ctx) => filterDecision(parseLootFilter(text), item, ctx);

// 星芒战铠基底（Astral Plate，基底掉落等级 62），物等 86 的金装
const body = (over = {}) => ({
  slot: 'body', baseId: 'pob/body/Astral Plate', baseName: '星芒战铠',
  name: '星芒战铠', rarity: 'rare', level: 86, quality: 0,
  corrupted: false, influences: [], enchant: 0,
  sockets: {colors: ['红', '红', '绿', '蓝', '红', '绿'],
    linkGroups: [[0, 1, 2, 3], [4], [5]]},
  ...over,
});
const belt = (over = {}) => ({
  slot: 'belt', baseId: 'pob/belt/Rustic Sash', baseName: '素布腰带',
  name: '素布腰带', rarity: 'magic', level: 70, quality: 0,
  corrupted: false, influences: [], enchant: 0, ...over,
});
const axe2h = (over = {}) => ({
  slot: 'weapon', weaponType: 'axe', baseId: 'pob/axe/Stone Axe',
  baseName: '石斧', name: '石斧', rarity: 'rare', level: 80, quality: 0,
  corrupted: false, influences: [], enchant: 0, ...over,
});

test('NeverSink 式整段样本：注释/空行/展示动作/缩进 Continue 提取正确', () => {
  const text = `# NeverSink's filter - style sample
# Section: currency

Show # $type->currency $tier->s
\tClass "Stackable Currency"
\tBaseType "Divine Orb" "Exalted Orb"
\tSetTextColor 255 0 0 255
\tSetBorderColor 255 0 0
\tSetBackgroundColor 0 0 0 200
\tSetFontSize 45
\tPlayAlertSound 1 300
\tPlayAlertSoundPositional 2 300
\tCustomAlertSound "1maybevaluable.mp3"
\tCustomAlertSoundOptional "2currency.mp3"
\tMinimapIcon 0 Red Star
\tPlayEffect Red
\tDisableDropSound
\tEnableDropSoundIfAlertSound
\tContinue

Show
\tRarity >= Rare
\tItemLevel >= 65
\tSetFontSize 40

Hide
\tRarity <= Magic
\tSetFontSize 18
`;
  const parsed = parseLootFilter(text);
  assert.equal(parsed.report.blocks, 3);
  assert.equal(parsed.report.show, 2);
  assert.equal(parsed.report.hide, 1);
  assert.deepEqual(parsed.report.unsupported, [],
    '展示动作与缩进 Continue 不应被报为不支持条件');
  assert.equal(parsed.report.unsupportedBlocks, 0);
  assert.equal(parsed.blocks[0].continue, true, '缩进的 Continue 应挂到当前块');
  assert.deepEqual(parsed.blocks[0].conditions.map(c => c.name),
    ['Class', 'BaseType']);
  assert.deepEqual(parsed.blocks[0].conditions[1].values,
    ['Divine Orb', 'Exalted Orb']);
  assert.equal(parsed.blocks[1].conditions[0].op, '>=');
  // 金装物等 86：命中第二块 Show
  assert.equal(filterDecision(parsed, body()), 'keep');
  // 蓝装腰带：命中 Hide
  assert.equal(filterDecision(parsed, belt()), 'sell');
});

test('块顺序首命中、无条件块全匹配、无命中返回 null', () => {
  const item = body();
  assert.equal(decide('Show\n\tRarity Rare\nHide\n\tRarity Rare', item), 'keep');
  assert.equal(decide('Hide\n\tRarity Rare\nShow\n\tRarity Rare', item), 'sell');
  // 只有展示动作的块 = 无条件全匹配
  assert.equal(decide('Hide\n\tSetFontSize 18', item), 'sell');
  assert.equal(decide('Show', item), 'keep');
  assert.equal(decide('Hide\n\tRarity Unique', item), null);
  assert.equal(decide('', item), null);
  assert.equal(decide('# 只有注释\n\n', item), null);
});

test('Continue：后续块覆盖，无后续时 Continue 块决定生效', () => {
  const item = body({rarity: 'normal'});
  // Continue 后被后续 Show 覆盖
  assert.equal(decide(
    'Hide\n\tRarity Normal\n\tContinue\nShow\n\tRarity Normal', item), 'keep');
  // Continue 后被后续 Hide 覆盖
  assert.equal(decide(
    'Show\n\tRarity Normal\n\tContinue\nHide\n\tRarity Normal', item), 'sell');
  // 后续块不命中：Continue 块本身的决定生效（PoE 末命中语义）
  assert.equal(decide(
    'Hide\n\tRarity Normal\n\tContinue\nShow\n\tRarity Unique', item), 'sell');
  assert.equal(decide('Show\n\tRarity Normal\n\tContinue', item), 'keep');
  // Continue 块不命中时不影响后续
  assert.equal(decide(
    'Hide\n\tRarity Unique\n\tContinue\nShow\n\tRarity Normal', item), 'keep');
});

test('多条件同块 AND、同一条件重复写成范围', () => {
  const item = body(); // rare, ilvl 86
  assert.equal(decide('Hide\n\tRarity Rare\n\tItemLevel >= 65', item), 'sell');
  assert.equal(decide('Hide\n\tRarity Rare\n\tItemLevel >= 90', item), null);
  assert.equal(decide(
    'Hide\n\tItemLevel >= 65\n\tItemLevel <= 84', item), null);
  assert.equal(decide(
    'Hide\n\tItemLevel >= 65\n\tItemLevel <= 86', item), 'sell');
  assert.equal(decide('Hide\n\tItemLevel > 85\n\tItemLevel < 87', item), 'sell');
});

test('Class：多值带引号、部分匹配、== 精确、武器真实类别名', () => {
  assert.equal(decide('Hide\n\tClass "Body Armours" "Helmets"', body()), 'sell');
  assert.equal(decide('Hide\n\tClass Belts', body()), null);
  assert.equal(decide('Hide\n\tClass Belts', belt()), 'sell');
  // 部分匹配：Axes 命中双手斧的类别 Two Hand Axes
  assert.equal(decide('Hide\n\tClass "Two Hand Axes"', axe2h()), 'sell');
  assert.equal(decide('Hide\n\tClass Axes', axe2h()), 'sell');
  assert.equal(decide('Hide\n\tClass "One Hand Axes"', axe2h()), null);
  assert.equal(decide('Hide\n\tClass "Two Hand"', axe2h()), 'sell');
  // == 精确：Axes 不是完整类别名，不命中；完整名命中
  assert.equal(decide('Hide\n\tClass == Axes', axe2h()), null);
  assert.equal(decide('Hide\n\tClass == "Two Hand Axes"', axe2h()), 'sell');
  assert.equal(decide('Hide\n\tClass == Belts', belt()), 'sell',
    'Belts 本身就是完整类别名，== 应命中');
  assert.equal(decide('Hide\n\tClass == "Body Armours"', body()), 'sell');
  // 盾与箭袋分开
  const shield = {slot: 'offhand', baseId: 'Metadata/Items/Armours/Shields/ShieldStr1',
    rarity: 'rare', level: 80, influences: []};
  const quiver = {slot: 'offhand', baseId: 'Metadata/Items/Quivers/Quiver6',
    rarity: 'rare', level: 80, influences: []};
  assert.equal(decide('Hide\n\tClass Shields', shield), 'sell');
  assert.equal(decide('Hide\n\tClass Quivers', shield), null);
  assert.equal(decide('Hide\n\tClass Quivers', quiver), 'sell');
  assert.equal(decide('Hide\n\tClass Shields', quiver), null);
  // 细剑（无力量需求的单手剑）是 Thrusting 类别，不算 One Hand Swords
  const rapier = {slot: 'weapon', weaponType: 'sword',
    baseId: 'Metadata/Items/Weapons/OneHandWeapons/OneHandThrustingSwords/Rapier1',
    rarity: 'rare', level: 80, influences: []};
  assert.equal(decide('Hide\n\tClass "Thrusting One Hand Swords"', rapier), 'sell');
  assert.equal(decide('Hide\n\tClass == "One Hand Swords"', rapier), null);
  // 装备不冒充通货类别
  assert.equal(decide('Hide\n\tClass "Stackable Currency"', body()), null);
  assert.equal(decide('Hide\n\tClass Currency', body()), null);
});

test('BaseType：子串匹配、== 精确、多值、大小写、空值不全匹配', () => {
  assert.equal(decide('Hide\n\tBaseType "Astral Plate"', body()), 'sell');
  assert.equal(decide('Hide\n\tBaseType "Astral"', body()), 'sell');
  assert.equal(decide('Hide\n\tBaseType "Plate"', body()), 'sell');
  assert.equal(decide('Hide\n\tBaseType "astral plate"', body()), 'sell');
  assert.equal(decide('Hide\n\tBaseType == "Astral Plate"', body()), 'sell');
  assert.equal(decide('Hide\n\tBaseType == "Astral"', body()), null,
    '== 必须全名相等，子串不算');
  assert.equal(decide('Hide\n\tBaseType = "Astral"', body()), 'sell',
    '单 = 是子串匹配');
  assert.equal(decide(
    'Hide\n\tBaseType "Vaal Regalia" "Astral Plate" "Titanium Spirit Shield"',
    body()), 'sell');
  assert.equal(decide('Hide\n\tBaseType "Sash"', belt()), 'sell');
  assert.equal(decide('Hide\n\tBaseType == "Sash"', belt()), null);
  assert.equal(decide('Hide\n\tBaseType == "Rustic Sash"', belt()), 'sell');
  assert.equal(decide('Hide\n\tBaseType ""', body()), null, '空值不能匹配一切');
  assert.equal(decide('Hide\n\tBaseType "Divine Orb"', body()), null);
});

test('Rarity：运算符、多值、未知稀有度名不误命中', () => {
  const rare = body();
  assert.equal(decide('Hide\n\tRarity >= Rare', rare), 'sell');
  assert.equal(decide('Hide\n\tRarity >= Unique', rare), null);
  assert.equal(decide('Hide\n\tRarity <= Magic', rare), null);
  assert.equal(decide('Hide\n\tRarity > Magic', rare), 'sell');
  assert.equal(decide('Hide\n\tRarity Rare Unique', rare), 'sell');
  assert.equal(decide('Hide\n\tRarity Normal Magic', rare), null);
  assert.equal(decide('Hide\n\tRarity == Rare', rare), 'sell');
  assert.equal(decide('Hide\n\tRarity >= Foo', rare), null,
    '写错的稀有度名不能当成 Normal 全命中');
  assert.equal(decide('Hide\n\tRarity Unique',
    body({rarity: 'unique'})), 'sell');
});

test('数值条件：ItemLevel/DropLevel/AreaLevel/MapTier/Quality/StackSize', () => {
  const item = body({quality: 20}); // ilvl 86, 基底 DropLevel 62
  assert.equal(decide('Hide\n\tItemLevel >= 86', item), 'sell');
  assert.equal(decide('Hide\n\tItemLevel >= 87', item), null);
  assert.equal(decide('Hide\n\tItemLevel < 86', item), null);
  // DropLevel 是基底掉落等级（62），不是物等（86）
  assert.equal(decide('Hide\n\tDropLevel >= 65', item), null);
  assert.equal(decide('Hide\n\tDropLevel <= 62', item), 'sell');
  assert.equal(decide('Hide\n\tDropLevel < 65', item), 'sell');
  assert.equal(decide('Hide\n\tQuality >= 20', item), 'sell');
  assert.equal(decide('Hide\n\tQuality > 20', item), null);
  assert.equal(decide('Hide\n\tQuality >= 1', body()), null);
  // 区域等级/地图阶级来自上下文
  assert.equal(decide('Hide\n\tAreaLevel >= 83', item, {areaLevel: 83}), 'sell');
  assert.equal(decide('Hide\n\tAreaLevel >= 83', item, {areaLevel: 68}), null);
  assert.equal(decide('Hide\n\tMapTier >= 16', item, {mapTier: 16}), 'sell');
  assert.equal(decide('Hide\n\tMapTier >= 16', item, {mapTier: 0}), null);
  assert.equal(decide('Hide\n\tStackSize >= 10', {...item, stackSize: 10}), 'sell');
  assert.equal(decide('Hide\n\tStackSize >= 10', item), null);
  assert.equal(decide('Hide\n\tGemLevel >= 21', {...item, gemLevel: 21}), 'sell');
  // 运算符贴着写也应提取
  assert.equal(decide('Hide\n\tItemLevel>=65', item), 'sell');
  assert.equal(decide('Hide\n\tItemLevel >=65', item), 'sell');
});

test('Sockets/LinkedSockets/SocketGroup：中文孔色与连接组语义', () => {
  const item = body(); // 6 孔，连接组 [红红绿蓝][红][绿]
  assert.equal(decide('Hide\n\tSockets >= 6', item), 'sell');
  assert.equal(decide('Hide\n\tSockets > 4', item), 'sell');
  assert.equal(decide('Hide\n\tSockets > 6', item), null);
  assert.equal(decide('Hide\n\tSockets = 6', item), 'sell');
  assert.equal(decide('Hide\n\tLinkedSockets >= 4', item), 'sell');
  assert.equal(decide('Hide\n\tLinkedSockets >= 5', item), null);
  assert.equal(decide('Hide\n\tLinkedSockets = 4', item), 'sell');
  // SocketGroup 要求同连接组内凑齐颜色（真实孔色是中文）
  assert.equal(decide('Show\n\tSocketGroup "RGB"', item), 'keep');
  assert.equal(decide('Show\n\tSocketGroup "RRGB"', item), 'keep');
  assert.equal(decide('Show\n\tSocketGroup "RRRG"', item), null,
    '第三个红孔不在同一连接组，不能凑');
  assert.equal(decide('Show\n\tSocketGroup "GGG"', item), null);
  // 颜色齐但全不相连：不命中
  const unlinked = body({sockets: {colors: ['红', '绿', '蓝'],
    linkGroups: [[0], [1], [2]]}});
  assert.equal(decide('Show\n\tSocketGroup "RGB"', unlinked), null);
  // 白孔当万能色
  const white = body({sockets: {colors: ['红', '绿', '白'],
    linkGroups: [[0, 1, 2]]}});
  assert.equal(decide('Show\n\tSocketGroup "RGB"', white), 'keep');
  assert.equal(decide('Show\n\tSocketGroup "W"', white), 'keep');
  assert.equal(decide('Show\n\tSocketGroup "W"', item), null);
  // 带连接数写法：至少 5 连且含 GGG
  const five = body({sockets: {colors: ['绿', '绿', '绿', '红', '蓝', '红'],
    linkGroups: [[0, 1, 2, 3, 4], [5]]}});
  assert.equal(decide('Show\n\tSocketGroup >= 5GGG', five), 'keep');
  assert.equal(decide('Show\n\tSocketGroup >= 6GGG', five), null);
  assert.equal(decide('Show\n\tSocketGroup >= 5GGG', item), null);
  // 无孔装备
  assert.equal(decide('Hide\n\tSockets >= 1', belt()), null);
  assert.equal(decide('Hide\n\tLinkedSockets >= 1', belt()), null);
});

test('Width/Height 用真实占格尺寸', () => {
  assert.equal(decide('Hide\n\tWidth 2\n\tHeight 3', body()), 'sell');
  assert.equal(decide('Hide\n\tHeight >= 3', body()), 'sell');
  assert.equal(decide('Hide\n\tWidth 1', body()), null);
  assert.equal(decide('Hide\n\tWidth 2\n\tHeight 1', belt()), 'sell');
  assert.equal(decide('Hide\n\tHeight >= 2', belt()), null);
  const rapier = {slot: 'weapon', weaponType: 'sword',
    baseId: 'Metadata/Items/Weapons/OneHandWeapons/OneHandThrustingSwords/Rapier1',
    rarity: 'rare', level: 80, influences: []};
  assert.equal(decide('Hide\n\tWidth 1\n\tHeight 4', rapier), 'sell');
  // 盾/爪/权杖原版占格（2026-12-31 用户拍板）：塔盾 2x4、圆/风筝盾
  // 2x3、轻盾 2x2、爪 2x2、权杖 2x3，过滤器与格阵同源 itemSize。
  const gear = (slot, weaponType, baseId) => ({slot, weaponType, baseId,
    rarity: 'rare', level: 80, influences: []});
  const tower = gear('offhand', undefined, 'pob/shield/Colossal Tower Shield');
  assert.equal(decide('Hide\n\tWidth 2\n\tHeight 4', tower), 'sell');
  assert.equal(decide('Hide\n\tHeight <= 3', tower), null);
  const round = gear('offhand', undefined, 'pob/shield/Spiny Round Shield');
  assert.equal(decide('Hide\n\tHeight 3', round), 'sell');
  const kite = gear('offhand', undefined, 'pob/shield/Archon Kite Shield');
  assert.equal(decide('Hide\n\tHeight 3', kite), 'sell');
  const buckler = gear('offhand', undefined, 'pob/shield/Goathide Buckler');
  assert.equal(decide('Hide\n\tHeight 2', buckler), 'sell');
  assert.equal(decide('Hide\n\tHeight >= 3', buckler), null);
  const claw = gear('weapon', 'claw',
    'Metadata/Items/Weapons/OneHandWeapons/Claws/Claw1');
  assert.equal(decide('Hide\n\tWidth 2\n\tHeight 2', claw), 'sell');
  const sceptre = gear('weapon', 'sceptre', 'pob/mace/Void Sceptre');
  assert.equal(decide('Hide\n\tWidth 2\n\tHeight 3', sceptre), 'sell');
  // 弓原版 2x4，仅粗制/短弓/林地/茂林四把例外 2x3
  // （2026-12-31 用户实机更正），过滤器 Height 同源 itemSize。
  const longBow = gear('weapon', 'bow', 'pob/bow/Long Bow');
  assert.equal(decide('Hide\n\tWidth 2\n\tHeight 4', longBow), 'sell');
  assert.equal(decide('Hide\n\tHeight <= 3', longBow), null);
  const crudeBow = gear('weapon', 'bow',
    'Metadata/Items/Weapons/TwoHandWeapons/Bows/Bow1');
  assert.equal(decide('Hide\n\tWidth 2\n\tHeight 3', crudeBow), 'sell');
  assert.equal(decide('Hide\n\tHeight >= 4', crudeBow), null);
  const thicketBow = gear('weapon', 'bow', 'pob/bow/Thicket Bow');
  assert.equal(decide('Hide\n\tHeight 3', thicketBow), 'sell');
  // 双手斧/锤/剑、长杖原版 2x4，仅 Corroded Blade/Gnarled Branch
  // 例外 1x4（2026-12-31 用户拍板全修），过滤器同源 itemSize。
  for (const [weaponType, baseId] of [
    ['axe', 'pob/axe/Stone Axe'], ['mace', 'pob/mace/Driftwood Maul'],
    ['sword', 'pob/sword/Longsword'], ['staff', 'pob/staff/Long Staff']]) {
    const twoHand = gear('weapon', weaponType, baseId);
    assert.equal(decide('Hide\n\tWidth 2\n\tHeight 4', twoHand), 'sell', baseId);
    assert.equal(decide('Hide\n\tHeight <= 3', twoHand), null, baseId);
  }
  for (const [weaponType, baseId] of [
    ['sword', 'pob/sword/Corroded Blade'],
    ['staff', 'Metadata/Items/Weapons/TwoHandWeapons/Staves/Staff1']]) {
    const slim = gear('weapon', weaponType, baseId);
    assert.equal(decide('Hide\n\tWidth 1\n\tHeight 4', slim), 'sell', baseId);
    assert.equal(decide('Hide\n\tWidth 2', slim), null, baseId);
  }
  // 单手例外 1x3（2026-12-31 用户拍板全修）：棍棒锤/锈剑/漂木权杖
  // Width 1 命中、Width 2 不命中；同类非例外仍 Width 2。
  const club = gear('weapon', 'mace',
    'Metadata/Items/Weapons/OneHandWeapons/OneHandMaces/OneHandMace1');
  assert.equal(decide('Hide\n\tWidth 1\n\tHeight 3', club), 'sell');
  assert.equal(decide('Hide\n\tWidth 2', club), null);
  const rustedSword = gear('weapon', 'sword',
    'Metadata/Items/Weapons/OneHandWeapons/OneHandSwords/OneHandSword1');
  assert.equal(decide('Hide\n\tWidth 1\n\tHeight 3', rustedSword), 'sell');
  const driftSceptre = gear('weapon', 'sceptre',
    'Metadata/Items/Weapons/OneHandWeapons/OneHandMaces/Sceptre1');
  assert.equal(decide('Hide\n\tWidth 1\n\tHeight 3', driftSceptre), 'sell');
  const stoneHammer = gear('weapon', 'mace', 'pob/mace/Stone Hammer');
  assert.equal(decide('Hide\n\tWidth 2\n\tHeight 3', stoneHammer), 'sell');
  assert.equal(decide('Hide\n\tWidth 1', stoneHammer), null);
});

test('Corrupted/Identified/AnyEnchantment 的 True/False', () => {
  assert.equal(decide('Hide\n\tCorrupted True', body({corrupted: true})), 'sell');
  assert.equal(decide('Hide\n\tCorrupted True', body()), null);
  assert.equal(decide('Hide\n\tCorrupted False', body()), 'sell');
  assert.equal(decide('Hide\n\tCorrupted False', body({corrupted: true})), null);
  // 本作掉落默认已鉴定：Identified True 命中，False 不命中
  assert.equal(decide('Hide\n\tIdentified True', body()), 'sell');
  assert.equal(decide('Hide\n\tIdentified False', body()), null,
    '已鉴定装备不能命中 Identified False 块');
  assert.equal(decide('Hide\n\tAnyEnchantment True', body({enchant: 1})), 'sell');
  assert.equal(decide('Hide\n\tAnyEnchantment True', body()), null);
  assert.equal(decide('Hide\n\tAnyEnchantment False', body()), 'sell');
});

test('HasInfluence：势力名、多值、None', () => {
  const shaper = body({influences: ['shaper']});
  assert.equal(decide('Show\n\tHasInfluence Shaper', shaper), 'keep');
  assert.equal(decide('Show\n\tHasInfluence Elder', shaper), null);
  assert.equal(decide('Show\n\tHasInfluence Shaper Elder', shaper), 'keep');
  assert.equal(decide('Show\n\tHasInfluence Crusader Redeemer Hunter Warlord',
    body({influences: ['hunter']})), 'keep');
  assert.equal(decide('Show\n\tHasInfluence None', body()), 'keep',
    '无势力应命中 None');
  assert.equal(decide('Show\n\tHasInfluence None', shaper), null);
  assert.equal(decide('Show\n\tHasInfluence Shaper', body()), null);
});

test('未知条件：报告计数、该块不命中、不误卖', () => {
  const text = `Hide
\tHasEnchantment "of the Underground" "of Bameth"
\tRarity Rare
Hide
\tHasEnchantment "foo"
\tBaseType "Astral Plate"
Show
\tRarity Rare`;
  const parsed = parseLootFilter(text);
  assert.deepEqual(parsed.report.unsupported,
    [{name: 'HasEnchantment', count: 2}]);
  assert.equal(parsed.report.unsupportedBlocks, 2);
  assert.equal(filterDecision(parsed, body()), 'keep',
    '带未知条件的 Hide 块跳过，落到后面的 Show');
  // 未知条件单独成块也不卖
  assert.equal(decide('Hide\n\tFracturedItem True', body()), null);
  // FracturedItem/SynthesisedItem 已接线（内置预设用），不再报不支持
  const p2 = parseLootFilter('Hide\n\tFracturedItem True\n\tSynthesisedItem True');
  assert.deepEqual(p2.report.unsupported, []);
});

test('提取细节：BOM/CRLF/行内注释/标签', () => {
  const text = '\uFEFFShow # 标签注释\r\n\tRarity Unique # 行内注释\r\n\r\nHide\r\n\tRarity <= Magic\r\n';
  const parsed = parseLootFilter(text);
  assert.equal(parsed.report.blocks, 2);
  assert.deepEqual(parsed.report.unsupported, []);
  assert.equal(filterDecision(parsed, body({rarity: 'unique'})), 'keep');
  assert.equal(filterDecision(parsed, belt()), 'sell');
});

test('T2 及以上传奇保护：过滤器 Hide 也卖不掉，低档可卖', () => {
  const mageblood = {slot: 'belt', rarity: 'unique', level: 86,
    uniqueId: 'pob/unique/belt/Mageblood', influences: []};
  const kaom = {slot: 'weapon', weaponType: 'axe', rarity: 'unique', level: 86,
    uniqueId: "pob/unique/axe/Kaom's Primacy", influences: []};
  const tabula = {slot: 'body', rarity: 'unique', level: 86,
    uniqueId: 'pob/unique/body/Tabula Rasa', influences: []};
  assert.ok(pobUniqueDefinition(mageblood), '构造的传奇 id 必须真实存在');
  assert.ok(pobUniqueDefinition(kaom));
  assert.ok(pobUniqueDefinition(tabula));
  assert.equal(uniqueTier(pobUniqueDefinition(mageblood)), 0);
  assert.equal(uniqueTier(pobUniqueDefinition(kaom)), 2);
  assert.equal(uniqueTier(pobUniqueDefinition(tabula)), 4);
  const s = {filterProtect: true, filterProtectTier: 2,
    lootFilter: {enabled: true, parsed: parseLootFilter('Hide\n\tRarity Unique')}};
  assert.equal(autoSellDecision(s, mageblood), false, 'T0 受保护');
  assert.equal(autoSellDecision(s, kaom), false, 'T2 受保护（边界）');
  assert.equal(autoSellDecision(s, tabula), true, 'T4 不在保护内，Hide 卖');
  assert.equal(autoSellDecision({...s, filterProtect: false}, mageblood), true);
  assert.equal(autoSellDecision({...s, filterProtect: false},
    {...tabula, protected: true}), false);
  // 全走过滤器：Show 保留传奇，无档位出售压 Show
  const show = {filterProtect: true, filterProtectTier: 2,
    lootFilter: {enabled: true, parsed: parseLootFilter('Show\n\tRarity Unique')}};
  assert.equal(autoSellDecision(show, tabula), false, 'Show 保留');
  assert.equal(autoSellDecision({...show, lootFilter: {enabled: false,
    parsed: show.lootFilter.parsed}}, tabula), false, '未启用全保留');
  // 满包溢出保护：明确 Show 与 T2 保护都拦；未命中不是 Show，
  // 关 T2 保护后低档/高档传奇都不再受 T2 溢出保护。
  assert.equal(overflowProtectedDecision(show, tabula), true, 'Show 溢出不卖');
  assert.equal(overflowProtectedDecision(s, kaom), true, 'T2 溢出不卖');
  assert.equal(overflowProtectedDecision(
    {...s, lootFilter: {enabled: false, parsed: s.lootFilter.parsed}}, kaom),
    true, '过滤器未启用时 T2 保护仍拦溢出');
  assert.equal(overflowProtectedDecision({...s, filterProtect: false}, kaom), false);
  assert.equal(overflowProtectedDecision(
    {filterProtect: true, filterProtectTier: 2,
      lootFilter: {enabled: true, parsed: parseLootFilter('Show\n\tRarity Unique')}},
    body()), false, '未命中不是 Show');
});

test('自动出售全走过滤器：Show/未命中/未启用全保留，Hide 卖', () => {
  const base = {filterProtect: true, filterProtectTier: 2};
  const white = belt({rarity: 'normal'});
  const blue = belt();
  const gold = body();
  const show = {...base, lootFilter: {enabled: true,
    parsed: parseLootFilter('Show\n\tRarity <= Rare')}};
  for (const item of [white, blue, gold])
    assert.equal(autoSellDecision(show, item), false, item.rarity);
  const hide = {...base, lootFilter: {enabled: true,
    parsed: parseLootFilter('Hide\n\tRarity <= Rare')}};
  for (const item of [white, blue, gold])
    assert.equal(autoSellDecision(hide, item), true, item.rarity);
  assert.equal(autoSellDecision(hide, {...gold, protected: true}), false);
  const miss = {...base, lootFilter: {enabled: true,
    parsed: parseLootFilter('Show\n\tRarity Unique')}};
  for (const item of [white, blue, gold])
    assert.equal(autoSellDecision(miss, item), false, item.rarity);
  const off = {...base,
    lootFilter: {enabled: false, parsed: parseLootFilter('Hide')}};
  for (const item of [white, blue, gold])
    assert.equal(autoSellDecision(off, item), false, item.rarity);
});
