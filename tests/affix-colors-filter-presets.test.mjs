// 词缀默认加色 + 内置 3.19 NeverSink 过滤器预设（2026-12-29 定版）。
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {LOOT_FILTER_PRESETS, LOOT_FILTER_PRESET_SOURCE}
  from '../src/data/loot-filter-presets.mjs';
import {parseLootFilter, filterDecision} from '../src/items/loot-filter.mjs';
import {createGame, perform, serializeGame, deserializeGame, generateItem}
  from '../src/core/engine.mjs';
import {itemDetail} from '../src/items/wardrobe.mjs';
import {ITEM_BASES, applyBase} from '../src/items/item-bases.mjs';
import {pobMod} from '../src/items/pob-mods.mjs';
import {isImportantAffix, affixTierClass, affixCategory}
  from '../src/items/affix-style.mjs';
import {jewelLineDetails} from '../src/game/jewels.mjs';

test('内置预设：NeverSink 8.8.3（3.19）七档齐全、条件全部支持', () => {
  assert.equal(LOOT_FILTER_PRESET_SOURCE.version, '8.8.3');
  assert.equal(LOOT_FILTER_PRESET_SOURCE.gameVersion, '3.19');
  assert.equal(LOOT_FILTER_PRESETS.length, 7);
  for (const preset of LOOT_FILTER_PRESETS) {
    const {report} = parseLootFilter(preset.text);
    assert.ok(report.blocks > 400, preset.id);
    assert.deepEqual(report.unsupported, [], preset.id);
    assert.equal(report.unsupportedBlocks, 0, preset.id);
  }
  // 严格度越高 Hide 越多（原版档位语义）
  const hides = LOOT_FILTER_PRESETS.map(p => parseLootFilter(p.text).report.hide);
  assert.ok(hides[0] < hides[2] && hides[2] < hides[6]);
  const license = readFileSync(
    new URL('../LICENSE-neversink-filter.txt', import.meta.url), 'utf8');
  assert.match(license, /MIT License/);
  assert.match(license, /Copyright \(c\) 2022 NeverSink/);
});

test('预设应用与存读档：只存 preset id，读档重解析生效', () => {
  const s = createGame('witch', 11);
  const result = perform(s, 'lootFilter', {action: 'preset', preset: 'semi-strict'});
  assert.equal(result.ok, true);
  assert.equal(s.lootFilter.enabled, true);
  assert.equal(s.lootFilter.preset, 'semi-strict');
  assert.ok(s.lootFilter.parsed.blocks.length > 600);
  const saved = serializeGame(s);
  assert.ok(!saved.includes('HasExplicitMod'), '存档不带预设全文');
  const loaded = deserializeGame(saved);
  assert.equal(loaded.lootFilter.preset, 'semi-strict');
  assert.equal(loaded.lootFilter.parsed.blocks.length,
    s.lootFilter.parsed.blocks.length);
  assert.equal(perform(s, 'lootFilter', {action: 'preset', preset: 'nope'}).ok,
    false);
  // 自定义导入清掉预设
  perform(s, 'lootFilter', {action: 'import', text: 'Hide\n\tRarity Normal'});
  assert.equal(s.lootFilter.preset, null);
});

test('NeverSink 条件接线：词缀名/异界隐式/分裂/镜像/腐化词缀数', () => {
  const decide = (text, item) => filterDecision(parseLootFilter(text), item, {});
  const item = {
    slot: 'body', baseId: 'pob/body/Astral Plate', baseName: '星芒战铠',
    name: '星芒战铠', rarity: 'rare', level: 86, quality: 0, corrupted: false,
    influences: [], enchant: 0, sockets: {colors: [], linkGroups: []},
    prefixes: [{name: 'Merciless', tier: 1}, {name: 'Flaring', tier: 2, fractured: true}],
    suffixes: [{name: 'of the Underground', tier: 1}],
  };
  assert.equal(decide('Show\n\tHasExplicitMod "Merciless"', item), 'keep');
  assert.equal(decide('Show\n\tHasExplicitMod >=3 "Merciless" "Flaring" "of the Underground"', item), 'keep');
  assert.equal(decide('Show\n\tHasExplicitMod >=4 "Merciless" "Flaring" "of the Underground"', item), null);
  assert.equal(decide('Show\n\tFracturedItem True', item), 'keep');
  assert.equal(decide('Show\n\tMirrored True', item), null);
  assert.equal(decide('Show\n\tCorruptedMods >= 2', {...item, corruptionMods: [{}, {}]}), 'keep');
  assert.equal(decide('Show\n\tSynthesisedItem False', item), 'keep');
  assert.equal(decide('Show\n\tBlightedMap True', item), null);
});

test('词缀阶级数：各词缀/基底不同，不是固定 5 级或 7 级', () => {
  // 同一生命词缀族在不同基底可用阶级数不同；单基底内各族也不同。
  // 这里用确定性词缀定义核对分类与阶级类，完整分布见汇报统计。
  assert.equal(isImportantAffix({tier: 1}, pobMod('IncreasedLife12')), true);
  assert.equal(isImportantAffix({tier: 1}, pobMod('AttackerTakesDamage4')), false);
  assert.equal(isImportantAffix({tier: 1}, pobMod('FireResist8')), true);
  assert.equal(isImportantAffix({tier: 1},
    pobMod('LocalIncreasedPhysicalDamagePercent8')), true);
  assert.equal(isImportantAffix({tier: 1}, pobMod('MovementVelocity6')), true);
  assert.equal(isImportantAffix({tier: 1}, pobMod('StunRecovery6')), false);
  assert.equal(affixTierClass({tier: 1}, pobMod('IncreasedLife12')),
    'roll-tier-1 roll-tier-1-important roll-cat-life roll-tier-text-1');
  assert.equal(affixTierClass({tier: 1}, pobMod('AttackerTakesDamage4')),
    'roll-tier-1 roll-tier-1-other roll-cat-weapon roll-tier-text-1');
  assert.equal(affixTierClass({tier: 2}, pobMod('FireResist7')),
    'roll-tier-2 roll-cat-element roll-tier-text-2');
  // T3+ 不做通用配色：无类别色、无加粗，保持原版蓝
  assert.equal(affixTierClass({tier: 3}, pobMod('FireResist6')), '');
  assert.equal(affixTierClass({tier: 8}, pobMod('IncreasedLife12')), '');
});

test('词缀类别色：武器红/元素蓝/法术绿/全域紫/生命橘/速度青绿/召唤粉/数量金', () => {
  const cat = line => affixCategory({tier: 1}, {lines: [line]});
  assert.equal(cat('(170-179)% increased Physical Damage'), 'weapon');
  assert.equal(cat('Adds 10 to 20 Fire Damage to Attacks'), 'element');
  assert.equal(cat('+(46-48)% to Fire Resistance'), 'element');
  assert.equal(cat('(90-99)% increased Spell Damage'), 'spell');
  assert.equal(cat('(14-16)% increased Cast Speed'), 'spell');
  assert.equal(cat('+(43-50) to Strength'), 'global');
  assert.equal(cat('+(175-189) to maximum Life'), 'life');
  assert.equal(cat('(101-110)% increased Energy Shield'), 'life');
  assert.equal(cat('35% increased Movement Speed'), 'speed');
  assert.equal(cat('Minions deal (60-69)% increased Damage'), 'minion');
  assert.equal(cat('Minions have (30-39)% increased maximum Life'), 'minion');
  assert.equal(cat('(8-10)% increased Quantity of Items found'), 'quantity');
  assert.equal(cat('(14-16)% increased Rarity of Items found'), 'quantity');
  // 防御行不冒充武器/法术，全域紫
  assert.equal(cat('+(13-15)% Chance to Block Attack Damage'), 'global');
  assert.equal(cat('+(13-15)% Chance to Suppress Spell Damage'), 'global');
  assert.equal(cat('Minions have (12-15)% increased Attack and Cast Speed'),
    'minion');
  assert.equal(cat('+(1-2)% to all maximum Resistances'), 'element');
  assert.equal(cat('(80-89)% increased Armour and Energy Shield'), 'life');
  assert.equal(affixCategory({tier: 1}, pobMod('MovementVelocity6')), 'speed');
  assert.equal(affixCategory({tier: 1}, pobMod('StunRecovery6')), 'global');
});

test('词缀加色：底色重要T1紫/其他T1青绿/T2蓝，类别正文只给T1加粗/T2不加粗', () => {
  const s = createGame('witch', 7);
  s.level = 100;
  const base = ITEM_BASES.find(b => b.english === 'Astral Plate');
  const item = generateItem(s, 86, 'rare', 'body');
  applyBase(item, base);
  item.corrupted = true;
  item.prefixes = [
    {id: 'IncreasedLife12', name: 'Prime', tier: 1, stat: 'hp', value: 189, values: [189]},
    {id: 'AttackerTakesDamage4', name: 'Jagged', tier: 1, stat: 'reflect', value: 50, values: [50]},
    {id: 'IncreasedLife11', name: 'Crafted', tier: 3, stat: 'hp', value: 100, values: [100], crafted: true},
    {id: 'veiled:prefix', name: 'Veiled', tier: 1, artisan: 'veiled', unveiled: false, values: []},
  ];
  item.suffixes = [
    {id: 'FireResist8', name: 'of Tzteosh', tier: 1, stat: 'fireResistance', value: 48, values: [48]},
    {id: 'FireResist7', name: 'of the Magma', tier: 2, stat: 'fireResistance', value: 45, values: [45]},
    {id: 'StunRecovery6', name: 'of Corundum Skin', tier: 1, stat: 'stunRecovery', value: 28, values: [28], fractured: true, influence: 'shaper'},
    {id: 'MovementVelocity6', name: "Hellion's", tier: 1, stat: 'movementSpeed', value: .35, values: [35], artisan: 'veiled', unveiled: true},
    {id: 'veiled:suffix', name: 'Veiled', tier: 1, artisan: 'veiled', unveiled: false, fractured: true, values: []},
  ];
  s.inventory.push(item);
  const html = itemDetail(s, item, null, String).html;
  assert.match(html, /roll roll-tier-1 roll-tier-1-important roll-cat-life roll-tier-text-1/);
  assert.match(html, /roll roll-tier-1 roll-tier-1-other roll-cat-weapon roll-tier-text-1/);
  assert.match(html, /roll roll-tier-2 roll-cat-element roll-tier-text-2/);
  // T3 工艺词缀无类别色类（原版蓝/浅蓝，不做通用配色）
  assert.doesNotMatch(html, /roll-cat-life roll-tier-text-1 roll-crafted/);
  assert.match(html, /roll roll-crafted/);
  assert.match(html, /roll roll-tier-1 roll-tier-1-other roll-cat-global roll-tier-text-1 roll-fractured roll-influence-shaper/);
  assert.match(html, /roll roll-tier-1 roll-tier-1-important roll-cat-speed roll-tier-text-1 roll-unveiled/);
  assert.match(html, /roll roll-veiled roll-veiled-prefix/);
  assert.match(html, /roll roll-veiled roll-veiled-suffix roll-fractured/);
  assert.match(html, /plate-status plate-status-red">已腐化/);
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  // 原版正文色：隐式/显式/传奇/已揭露/腐化隐式蓝，工艺/附魔浅蓝，分裂金
  assert.match(css, /\.innate,\.explicit\{color:#8b93ff\}/);
  assert.match(css, /\.roll-crafted,\.roll-enchant\{color:#b8c8ff\}/);
  assert.match(css, /\.roll-fractured\{color:#e3c07f\}/);
  assert.match(css, /\.roll-unveiled,\.roll-unique,\.roll-corrupted,\.roll-essence\{color:#8b93ff\}/);
  assert.match(css, /\.roll-eldritch-ember\{color:#ff9a75\}/);
  assert.match(css, /\.roll-eldritch-ichor\{color:#7ad3e8\}/);
  // 阶级底色：重要 T1 紫、其他 T1 青绿、T2 蓝
  assert.match(css, /\.roll-tier-1-important\{background:linear-gradient\(90deg,rgba\(168,85,247/);
  assert.match(css, /\.roll-tier-1-other\{background:linear-gradient\(90deg,rgba\(45,212,191/);
  assert.match(css, /\.roll-tier-2\{background:linear-gradient\(90deg,rgba\(59,130,246/);
  // 类别正文色只给 T1/T2：T1 加粗、T2 不加粗，八类齐全
  assert.match(css, /\.roll-tier-text-1>span\{font-weight:700\}/);
  assert.match(css, /\.roll-tier-text-2>span\{font-weight:400\}/);
  assert.match(css, /\.roll-cat-weapon>span\{color:#ff6b6f\}/);
  assert.match(css, /\.roll-cat-element>span\{color:#6cb2ff\}/);
  assert.match(css, /\.roll-cat-spell>span\{color:#63d68a\}/);
  assert.match(css, /\.roll-cat-global>span\{color:#c084fc\}/);
  assert.match(css, /\.roll-cat-life>span\{color:#ff8a3d\}/);
  assert.match(css, /\.roll-cat-speed>span\{color:#2dd4bf\}/);
  assert.match(css, /\.roll-cat-minion>span\{color:#f06ba8\}/);
  assert.match(css, /\.roll-cat-quantity>span\{color:#ffc53d\}/);
  // 原版特殊色优先于类别色（分裂金/工艺浅蓝在类别规则之后）
  assert.ok(css.indexOf('.roll-fractured>span') >
    css.indexOf('.roll-cat-quantity>span'));
  assert.ok(css.indexOf('.roll-crafted>span') >
    css.indexOf('.roll-cat-quantity>span'));
  // 未揭露马赛克：前缀宽、后缀窄、动画、文字透明
  assert.match(css, /\.roll-veiled span\{[^}]*color:transparent/);
  assert.match(css, /\.roll-veiled span\{[^}]*repeating-conic-gradient/);
  assert.match(css, /\.roll-veiled-prefix span\{inline-size:min\(100%,15em\)\}/);
  assert.match(css, /\.roll-veiled-suffix span\{inline-size:min\(100%,9em\)\}/);
  assert.match(css, /@keyframes veiled-mosaic/);
  assert.match(css, /\.plate footer \.plate-status-red\{color:#ff6b5e\}/);
  // 药剂/地图/工艺台/揭露候选同口径
  assert.match(css, /\.flask-tip-effect\.implicit\{color:#8b93ff\}/);
  assert.match(css, /\.flask-tip-affixes\{[^}]*color:#8b93ff\}/);
  assert.match(css, /\.flask-tip-affixes \.flask-line-crafted\{color:#b8c8ff\}/);
  assert.match(css, /\.map-mods\{color:#8b93ff\}/);
  assert.match(css, /\.map-mods \.map-corrupted\{color:#ff6b5e\}/);
  assert.match(css, /\.bench-recipe-text\{[^}]*color:#b8c8ff\}/);
  assert.match(css, /\.unveil-choice-text\{color:#8b93ff\}/);
  // 铸造 diff 高亮仍在阶级底色上层
  assert.match(css, /\.equipment-tooltip \.roll-added\{background:rgba\(125,223,176/);
  assert.match(css, /\.equipment-tooltip \.roll-changed\{background:rgba\(237,187,112/);
  // 珠宝行类型：腐化状态单独红行
  assert.deepEqual(jewelLineDetails({kind: 'normal', rarity: 'rare',
    affixes: [], implicit: null, corrupted: true}),
    [{text: '已腐化', kind: 'corrupted'}]);
  const jewelCss = readFileSync(new URL('../src/jewel-view.css', import.meta.url), 'utf8');
  assert.match(jewelCss, /\.jewel-line-enchant\{color:#b8c8ff\}/);
  assert.match(jewelCss, /\.jewel-line-corrupted\{color:#ff6b5e\}/);
  // 弹窗预设入口与来源署名
  const app = readFileSync(new URL('../src/app.mjs', import.meta.url), 'utf8');
  assert.match(app, /data-action="loot-filter-preset"/);
  assert.match(app, /NeverSinkDev\/NeverSink-Filter 8\.8\.3/);
  // 铸造 diff 高亮正则兼容带加色类名的 roll 行
  assert.match(app, /<div class="roll\(\[\^"\]\*\)">/);
});
