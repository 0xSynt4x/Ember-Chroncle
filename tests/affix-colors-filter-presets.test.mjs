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

test('词缀加色：阶级标签/类型正文，底色不覆盖', () => {
  const s = createGame('witch', 7);
  s.level = 100;
  const base = ITEM_BASES.find(b => b.english === 'Astral Plate');
  const item = generateItem(s, 86, 'rare', 'body');
  applyBase(item, base);
  item.prefixes = [
    {id: item.prefixes[0]?.id, name: 'Merciless', tier: 1, stat: 'damagePct', value: 1, values: [100]},
    {id: item.prefixes[0]?.id, name: 'Crafted', tier: 3, stat: 'hp', value: 10, values: [10], crafted: true},
  ];
  item.suffixes = [
    {id: item.suffixes[0]?.id, name: 'of the Underground', tier: 2, stat: 'hp', value: 10, values: [10], fractured: true, influence: 'shaper'},
  ];
  s.inventory.push(item);
  const html = itemDetail(s, item, null, String).html;
  assert.match(html, /roll roll-tier-1/);
  assert.match(html, /roll roll-crafted/);
  assert.match(html, /roll roll-tier-2 roll-fractured roll-influence-shaper/);
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  // 原版底色保留
  assert.match(css, /\.innate\{color:#edc891\}\.explicit\{color:#b1c6ff\}/);
  assert.match(css, /\.roll-tier-1 b\{color:#ffd21f/);
  assert.match(css, /\.roll-crafted\{color:#a8dcff\}/);
  assert.match(css, /\.roll-fractured\{color:#e3c07f\}/);
  assert.match(css, /\.roll-veiled\{color:#c9b8e8/);
  assert.match(css, /\.roll-corrupted b\{color:#ff6b5e\}/);
  assert.match(css, /\.roll-unique\{color:#f0a35e\}/);
  // 弹窗预设入口与来源署名
  const app = readFileSync(new URL('../src/app.mjs', import.meta.url), 'utf8');
  assert.match(app, /data-action="loot-filter-preset"/);
  assert.match(app, /NeverSinkDev\/NeverSink-Filter 8\.8\.3/);
  // 铸造 diff 高亮正则兼容带加色类名的 roll 行
  assert.match(app, /<div class="roll\(\[\^"\]\*\)">/);
});
