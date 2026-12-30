// 过滤器匹配修复 A：!=/! 全条件、Warstaves/Rune Daggers 类别、白孔
// 不顶 A/D、HasExplicitMod 子串/隐匿真实名/去重计数/<=0、不支持
// Show 保守、BaseDefencePercentile 真实掷值、AnyEnchantment 涂油、
// HasInfluence 传奇/异界、GemQualityType 装备恒假。
import test from 'node:test';
import assert from 'node:assert/strict';
import {parseLootFilter, filterDecision}
  from '../src/items/loot-filter.mjs';

const decide = (text, item, ctx) =>
  filterDecision(parseLootFilter(text), item, ctx);

// 星芒战铠（Astral Plate，护甲范围 711–782），物等 86 金装
const body = (over = {}) => ({
  slot: 'body', baseId: 'pob/body/Astral Plate', baseName: '星芒战铠',
  name: '星芒战铠', rarity: 'rare', level: 86, quality: 0,
  corrupted: false, influences: [], enchant: 0,
  base: {armor: 782, movementSpeed: -0.05},
  sockets: {colors: ['红', '绿', '蓝'], linkGroups: [[0, 1, 2]]},
  prefixes: [], suffixes: [],
  ...over,
});
const weapon = (baseId, over = {}) => ({
  slot: 'weapon', baseId, rarity: 'rare', level: 80, quality: 0,
  corrupted: false, influences: [], enchant: 0,
  prefixes: [], suffixes: [], ...over,
});

test('!= 与 !：数值/稀有度/字符串/布尔全条件取反', () => {
  const item = body(); // rare, ilvl 86
  assert.equal(decide('Hide\n\tItemLevel != 86', item), null);
  assert.equal(decide('Hide\n\tItemLevel != 85', item), 'sell');
  assert.equal(decide('Hide\n\tItemLevel ! 86', item), null);
  assert.equal(decide('Hide\n\tItemLevel!86', item), null);
  assert.equal(decide('Hide\n\tRarity != Rare', item), null);
  assert.equal(decide('Hide\n\tRarity ! Unique', item), 'sell');
  // 多值取反 = 一个都不命中
  assert.equal(decide('Hide\n\tRarity ! Rare Unique', item), null);
  assert.equal(decide('Hide\n\tRarity ! Normal Magic', item), 'sell');
  assert.equal(decide('Hide\n\tClass ! "Body Armours"', item), null);
  assert.equal(decide('Hide\n\tClass != Belts', item), 'sell');
  assert.equal(decide('Hide\n\tBaseType ! "Astral"', item), null);
  assert.equal(decide('Hide\n\tBaseType != "Vaal Regalia"', item), 'sell');
  assert.equal(decide('Hide\n\tCorrupted ! True', item), 'sell');
  assert.equal(decide('Hide\n\tCorrupted != False', item), null);
  assert.equal(decide('Hide\n\tQuality ! 0', item), null);
  assert.equal(decide('Hide\n\tSockets ! 3', item), null);
  assert.equal(decide('Hide\n\tSockets ! 6', item), 'sell');
  assert.equal(decide('Show\n\tSocketGroup ! "RGB"', item), null);
  assert.equal(decide('Show\n\tSocketGroup ! "RRR"', item), 'keep');
  assert.equal(decide('Hide\n\tHasInfluence ! None', item), null);
  assert.equal(decide('Hide\n\tHasInfluence ! Shaper', item), 'sell');
  assert.equal(decide('Hide\n\tAreaLevel ! 83', item, {areaLevel: 83}), null);
  assert.equal(decide('Hide\n\tWidth ! 2', item), null);
  assert.equal(decide('Hide\n\tIdentified ! True', item), null);
  assert.equal(decide('Hide\n\tSynthesisedItem ! True', item), 'sell');
  assert.equal(decide('Hide\n\tEnchantmentPassiveNum ! 0', item), null);
});

test('! 写错的值不取反成命中', () => {
  const item = body();
  assert.equal(decide('Hide\n\tRarity ! Foo', item), null);
  assert.equal(decide('Hide\n\tItemLevel ! abc', item), null);
  assert.equal(decide('Hide\n\tCorrupted ! Maybe', item), null);
  assert.equal(decide('Hide\n\tClass ! ""', item), null);
  assert.equal(decide('Hide\n\tBaseType != ""', item), null);
  assert.equal(decide('Hide\n\tHasInfluence ! Foo', item), null);
  assert.equal(decide('Hide\n\tGemQualityType ! Foo', item), null);
  assert.equal(decide('Hide\n\tSocketGroup ! "XYZ"', item), null);
});

test('Warstaves / Rune Daggers 独立类别', () => {
  const warstaff = weapon('pob/staff/Judgement Staff', {weaponType: 'staff'});
  const staff = weapon('pob/staff/Eclipse Staff', {weaponType: 'staff'});
  const rune = weapon('pob/dagger/Demon Dagger', {weaponType: 'dagger'});
  const dagger = weapon('pob/dagger/Ambusher', {weaponType: 'dagger'});
  // 格挡隐式攻击匕首（智力需求更高）仍是 Daggers，不是 Rune Daggers
  const prong = weapon('pob/dagger/Prong Dagger', {weaponType: 'dagger'});
  assert.equal(decide('Hide\n\tClass Warstaves', warstaff), 'sell');
  assert.equal(decide('Hide\n\tClass Warstaves', staff), null);
  assert.equal(decide('Hide\n\tClass == Staves', staff), 'sell');
  assert.equal(decide('Hide\n\tClass == Staves', warstaff), null);
  assert.equal(decide('Hide\n\tClass == Warstaves', warstaff), 'sell');
  assert.equal(decide('Hide\n\tClass "Rune Daggers"', rune), 'sell');
  assert.equal(decide('Hide\n\tClass "Rune Daggers"', dagger), null);
  assert.equal(decide('Hide\n\tClass "Rune Daggers"', prong), null);
  assert.equal(decide('Hide\n\tClass == Daggers', dagger), 'sell');
  assert.equal(decide('Hide\n\tClass == Daggers', prong), 'sell');
  assert.equal(decide('Hide\n\tClass == Daggers', rune), null);
  assert.equal(decide('Hide\n\tClass == "Rune Daggers"', rune), 'sell');
  // 无基底时 weaponType 兜底也认 warstaff/rune_dagger
  assert.equal(decide('Hide\n\tClass Warstaves',
    weapon(undefined, {weaponType: 'warstaff'})), 'sell');
  assert.equal(decide('Hide\n\tClass "Rune Daggers"',
    weapon(undefined, {weaponType: 'rune_dagger'})), 'sell');
});

test('白孔只顶红绿蓝，不顶深渊孔 A 与矿坑孔 D', () => {
  const white = body({sockets: {colors: ['白', '白', '白'],
    linkGroups: [[0, 1, 2]]}});
  assert.equal(decide('Show\n\tSocketGroup "RGB"', white), 'keep');
  assert.equal(decide('Show\n\tSocketGroup "A"', white), null,
    '白孔不能顶深渊孔');
  assert.equal(decide('Show\n\tSocketGroup "D"', white), null,
    '白孔不能顶矿坑孔');
  assert.equal(decide('Show\n\tSockets "A"', white), null);
  // 真深渊孔命中 A，白孔仍顶 RGB 部分
  const abyss = body({abyssJewels: [null],
    sockets: {colors: ['白'], linkGroups: [[0]]}});
  assert.equal(decide('Show\n\tSocketGroup "A"', abyss), 'keep');
  assert.equal(decide('Show\n\tSockets "RA"', abyss), 'keep');
  assert.equal(decide('Show\n\tSockets "DA"', abyss), null);
});

test('HasExplicitMod：子串匹配、去重计数、<=0', () => {
  const item = body({
    prefixes: [{name: 'Merciless'}, {name: 'Flaring'}],
    suffixes: [{name: 'of the Underground'}],
  });
  assert.equal(decide('Show\n\tHasExplicitMod "Merc"', item), 'keep',
    '子串应命中 Merciless');
  assert.equal(decide('Show\n\tHasExplicitMod "Underground"', item), 'keep');
  assert.equal(decide('Show\n\tHasExplicitMod "Tyrannical"', item), null);
  assert.equal(decide('Show\n\tHasExplicitMod >=3 "Merciless" "Flaring" "of the Underground"', item), 'keep');
  // 同一条词缀被多个值子串命中只算一次
  assert.equal(decide('Show\n\tHasExplicitMod >=2 "Merc" "Merciless" "Merci"', item), null,
    'Merciless 一条不能凑出计数 2');
  assert.equal(decide('Show\n\tHasExplicitMod >=2 "Merc" "Flaring"', item), 'keep');
  // <=0 / =0 / <1 命中零命中
  assert.equal(decide('Hide\n\tHasExplicitMod <=0 "Tyrannical"', item), 'sell');
  assert.equal(decide('Hide\n\tHasExplicitMod <=0 "Merciless"', item), null);
  assert.equal(decide('Hide\n\tHasExplicitMod =0 "Tyrannical"', item), 'sell');
  assert.equal(decide('Hide\n\tHasExplicitMod <1 "Tyrannical"', item), 'sell');
  assert.equal(decide('Hide\n\tHasExplicitMod <=1 "Merciless" "Flaring"', item), null);
  assert.equal(decide('Hide\n\tHasExplicitMod ! "Merciless"', item), null);
  assert.equal(decide('Hide\n\tHasExplicitMod ! "Tyrannical"', item), 'sell');
  assert.equal(decide('Hide\n\tHasExplicitMod !=2 "Merciless" "Flaring"', item), null);
  assert.equal(decide('Hide\n\tHasExplicitMod !=3 "Merciless" "Flaring"', item), 'sell');
});

test('HasExplicitMod：未揭露隐匿真实名与按侧通用名', () => {
  const veiledPrefix = body({
    prefixes: [{name: "Catarina's Veiled", artisan: 'veiled'}],
  });
  assert.equal(decide('Show\n\tHasExplicitMod "Catarina\'s Veiled"', veiledPrefix), 'keep',
    '真实名应命中');
  assert.equal(decide('Show\n\tHasExplicitMod "Veiled"', veiledPrefix), 'keep');
  assert.equal(decide('Show\n\tHasExplicitMod "of the Veil"', veiledPrefix), null,
    '隐匿前缀不能冒充后缀通用名');
  const veiledSuffix = body({
    suffixes: [{name: "of Aisling's Veil", artisan: 'veiled'}],
  });
  assert.equal(decide('Show\n\tHasExplicitMod "of Aisling\'s Veil"', veiledSuffix), 'keep');
  assert.equal(decide('Show\n\tHasExplicitMod "of the Veil"', veiledSuffix), 'keep');
  // 一条隐匿词缀被真实名+通用名同时命中，计数仍为 1
  assert.equal(decide('Show\n\tHasExplicitMod >=2 "Catarina\'s Veiled" "Veiled"', veiledPrefix), null);
  // 已揭露只认真实名，不再带通用名之外的假名
  const unveiled = body({
    prefixes: [{name: "Catarina's Veiled", artisan: 'veiled', unveiled: true}],
  });
  assert.equal(decide('Show\n\tHasExplicitMod "Catarina\'s Veiled"', unveiled), 'keep');
});

test('不支持 Show 保守保留，不落后续 Hide 误卖', () => {
  const item = body();
  const text = `Show
\tHasEnchantment "of the Underground"
\tRarity Rare
Hide
\tRarity Rare`;
  const parsed = parseLootFilter(text);
  assert.equal(parsed.report.unsupportedBlocks, 1);
  assert.equal(filterDecision(parsed, item), 'keep',
    '支持部分命中的不支持 Show 应保守保留');
  // 支持部分不命中：不保守拦截，落到 Hide
  assert.equal(decide(
    'Show\n\tHasEnchantment "x"\n\tRarity Unique\nHide\n\tRarity Rare', item),
    'sell');
  // Continue 的不支持 Show 同样不被后续 Hide 覆盖
  assert.equal(decide(
    'Show\n\tHasEnchantment "x"\n\tContinue\nHide\n\tRarity Rare', item),
    'keep');
  // 不支持 Hide 仍不命中
  assert.equal(decide(
    'Hide\n\tHasEnchantment "x"\n\tRarity Rare\nShow\n\tRarity Rare', item),
    'keep');
});

test('BaseDefencePercentile 按真实掷值，不恒 50', () => {
  const max = body(); // armor 782 = 上限
  const min = body({base: {armor: 711, movementSpeed: -0.05}});
  const mid = body({base: {armor: 746, movementSpeed: -0.05}});
  assert.equal(decide('Show\n\tBaseDefencePercentile >= 100', max), 'keep');
  assert.equal(decide('Show\n\tBaseDefencePercentile >= 90', min), null);
  assert.equal(decide('Show\n\tBaseDefencePercentile <= 0', min), 'keep');
  assert.equal(decide('Show\n\tBaseDefencePercentile >= 49', mid), 'keep');
  assert.equal(decide('Show\n\tBaseDefencePercentile >= 51', mid), null);
  // 无防御基底为 0，不冒充 50
  const belt = {slot: 'belt', baseId: 'pob/belt/Rustic Sash',
    rarity: 'rare', level: 80, influences: [], base: {}};
  assert.equal(decide('Show\n\tBaseDefencePercentile >= 1', belt), null);
  assert.equal(decide('Show\n\tBaseDefencePercentile <= 0', belt), 'keep');
  // 混合防御取各防御掷值平均：护甲满、闪避底 -> 50
  const hybrid = {slot: 'offhand', baseId: 'pob/shield/Scarlet Round Shield',
    rarity: 'rare', level: 80, influences: [],
    base: {armor: 100, evasionRating: 87, block: 0.26, movementSpeed: -0.03}};
  assert.equal(decide('Show\n\tBaseDefencePercentile >= 50', hybrid), 'keep');
  assert.equal(decide('Show\n\tBaseDefencePercentile >= 51', hybrid), null);
});

test('AnyEnchantment 认涂油与品质附魔', () => {
  const anointed = body({anointment: {recipeId: 'x', notable: '生命',
    stats: {hp: 10}}});
  assert.equal(decide('Show\n\tAnyEnchantment True', anointed), 'keep');
  assert.equal(decide('Show\n\tAnyEnchantment False', anointed), null);
  const quality = body({qualityEnchant: {type: 'life'}});
  assert.equal(decide('Show\n\tAnyEnchantment True', quality), 'keep');
  assert.equal(decide('Show\n\tAnyEnchantment True', body()), null);
  assert.equal(decide('Show\n\tAnyEnchantment False', body()), 'keep');
  assert.equal(decide('Show\n\tAnyEnchantment ! False', anointed), 'keep');
});

test('HasInfluence 认传奇标记与异界古灵', () => {
  const starforge = {slot: 'weapon', weaponType: 'sword', rarity: 'unique',
    level: 86, uniqueId: 'pob/unique/sword/Starforge', influences: []};
  assert.equal(decide('Show\n\tHasInfluence Shaper', starforge), 'keep');
  assert.equal(decide('Show\n\tHasInfluence Elder', starforge), null);
  assert.equal(decide('Show\n\tHasInfluence None', starforge), null);
  const nebuloch = {slot: 'weapon', weaponType: 'mace', rarity: 'unique',
    level: 86, uniqueId: 'pob/unique/mace/Nebuloch', influences: []};
  assert.equal(decide('Show\n\tHasInfluence Elder', nebuloch), 'keep');
  // 全势力传奇
  const venarius = {slot: 'amulet', rarity: 'unique', level: 86,
    uniqueId: "pob/unique/amulet/Venarius' Astrolabe", influences: []};
  for (const inf of ['Shaper', 'Elder', 'Crusader', 'Redeemer', 'Hunter',
    'Warlord'])
    assert.equal(decide(`Show\n\tHasInfluence ${inf}`, venarius), 'keep', inf);
  assert.equal(decide('Show\n\tHasInfluence None', venarius), null);
  // 古灵隐式 = 异界势力，None 不命中
  const ember = body({eldritch: {ember: {id: 'x', rolls: []}}});
  assert.equal(decide('Show\n\tHasInfluence "Searing Exarch"', ember), 'keep');
  assert.equal(decide('Show\n\tHasInfluence SearingExarch', ember), 'keep');
  assert.equal(decide('Show\n\tHasInfluence "Eater of Worlds"', ember), null);
  assert.equal(decide('Show\n\tHasInfluence None', ember), null);
  const ichor = body({eldritch: {ichor: {id: 'x', rolls: []}}});
  assert.equal(decide('Show\n\tHasInfluence "Eater of Worlds"', ichor), 'keep');
  assert.equal(decide('Show\n\tHasInfluence None', ichor), null);
  // 双异界传奇
  const eternal = {slot: 'amulet', rarity: 'unique', level: 86,
    uniqueId: 'pob/unique/amulet/The Eternal Struggle', influences: []};
  assert.equal(decide('Show\n\tHasInfluence "Searing Exarch"', eternal), 'keep');
  assert.equal(decide('Show\n\tHasInfluence "Eater of Worlds"', eternal), 'keep');
  assert.equal(decide('Show\n\tHasInfluence None', eternal), null);
  // 普通势力仍认，取反按全集
  const hunter = body({influences: ['hunter']});
  assert.equal(decide('Show\n\tHasInfluence Hunter', hunter), 'keep');
  assert.equal(decide('Hide\n\tHasInfluence ! Hunter', hunter), null);
  assert.equal(decide('Hide\n\tHasInfluence ! Shaper', starforge), null);
});

test('GemQualityType 装备恒假，宝石按值', () => {
  const item = body();
  for (const v of ['Normal', 'Superior', 'Divergent', 'Anomalous',
    'Phantasmal'])
    assert.equal(decide(`Show\n\tGemQualityType ${v}`, item), null, v);
  const gem = {itemClass: 'Active Skill Gems', rarity: 'normal', level: 1,
    influences: [], gemQualityType: 'divergent'};
  assert.equal(decide('Show\n\tGemQualityType Divergent', gem), 'keep');
  assert.equal(decide('Show\n\tGemQualityType Normal', gem), null);
  const plainGem = {itemClass: 'Support Skill Gems', rarity: 'normal',
    level: 1, influences: []};
  assert.equal(decide('Show\n\tGemQualityType Normal', plainGem), 'keep');
});
