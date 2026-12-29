import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame, perform} from '../src/core/engine.mjs';
import {mapBonuses} from '../src/core/systems.mjs';
import {MAP_CATALOG} from '../src/data/map-data.mjs';
import {
  createLeagueState, restoreImprint, ANOINT_RECIPES, METAMORPH_PARTS,
} from '../src/game/league-panels.mjs';
import {leaguePanelsHtml} from '../src/ui/league-view.mjs';
import {benchNeedsConfirm} from '../src/ui/bench-view.mjs';

const app = readFileSync(new URL('../src/app.mjs', import.meta.url), 'utf8');

test('宝石匠棱石：技能石放中间后对该实例提品质', () => {
  const s = createGame('ranger', 12345);
  const gems = Object.values(s.gemInstances);
  assert.ok(gems.length >= 1);
  const target = gems.at(-1);
  target.quality = 3;
  s.currency.gemcutter = 2;
  const r = perform(s, 'currency-use', {currency: 'gemcutter', instanceId: target.id});
  assert.ok(r.ok, r.message);
  assert.equal(target.quality, 4);
  assert.equal(s.currency.gemcutter, 1);
  assert.match(app, /craft-gem-place/);
  assert.match(app, /中间技能石/);
  assert.match(app, /craft-gem-quality/);
});

test('异形器官格预览 + 孵化进度 + 探险实际价签 + 涂油全配方', () => {
  const parts = METAMORPH_PARTS.map((p, i) => ({
    id: `part-${p.id}`, part: p.id, level: 80 + i, mods: [`词缀${i}`]}));
  const meta = leaguePanelsHtml({...createLeagueState({metamorphParts: parts}),
    panel: 'metamorph', selectedPart: 'brain'});
  assert.match(meta, /大脑 ×1 · 最高 Lv\.80 · 词缀0/);
  assert.match(meta, /组装预览：平均 Lv\.82，5 条词缀/);
  assert.match(meta, /预计奖励混沌石 ×7 \+ 富豪石 ×1/);

  const incubator = leaguePanelsHtml({...createLeagueState({
    materials: {incubator: 2}}), panel: 'essence', incubatorKills: 7});
  assert.match(incubator, /7\/25/);
  assert.match(incubator, /data-id="incubator"[^>]*disabled/);

  const expedition = leaguePanelsHtml({...createLeagueState({
    expeditionRerolls: {tujen: 1}}), panel: 'expedition'});
  // 刷新一次后倍率 1.25：混沌石货物基础 2 文物，价签应为 3。
  assert.match(expedition, /混沌石 ×5（高阶图恩文物 3/);

  const anoint = leaguePanelsHtml({...createLeagueState({}), panel: 'anoint'});
  assert.equal((anoint.match(/data-action="league-anoint-recipe"/g) || []).length,
    ANOINT_RECIPES.length);
  assert.equal(ANOINT_RECIPES.length, 392);
});

test('野兽印记不能跨装备恢复且不消耗', () => {
  const original = {id: 'a', name: '原戒指', rarity: 'magic', prefixes: [], suffixes: []};
  const other = {id: 'b', name: '另一件', rarity: 'rare', prefixes: [], suffixes: []};
  const state = createLeagueState({inventory: [original, other],
    imprints: [{id: 'im1', itemId: 'a', item: structuredClone(original)}]});
  const r = restoreImprint(state, {item: other, imprintId: 'im1'});
  assert.equal(r.ok, false);
  assert.match(r.message, /不能跨装备/);
  assert.equal(state.imprints.length, 1);
  assert.equal(other.name, '另一件');
  const beast = leaguePanelsHtml({...state, panel: 'beast',
    craftTarget: other, selectedItemId: 'b'});
  assert.match(beast, /data-action="league-restore-imprint"[^>]*disabled/);
});

test('揭露确认后不访问不存在的 summary', () => {
  assert.doesNotMatch(app, /unveil-panel summary/);
});

test('瓦尔地图四结果：无变化/重铸/八词缀/未鉴定+30%数量', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 300 && seen.size < 4; seed++) {
    const s = createGame('ranger', seed);
    s.currency.vaal = 1;
    const map = {id: 'm1', tier: 5, layout: 20, name: 'x', boss: 'y', level: 72,
      rarity: 'rare', quality: 0, mods: [], corrupted: false};
    // layout/name/boss 对齐目录，避免重铸换基底时不一致
    Object.assign(map, {name: MAP_CATALOG[20].name, boss: MAP_CATALOG[20].boss, tier: MAP_CATALOG[20].tier, level: 67 + MAP_CATALOG[20].tier});
    s.maps = [map];
    const r = perform(s, 'map-craft', {id: 'm1', currency: 'vaal'});
    assert.ok(r.ok, r.message);
    if (map.unidentified) seen.add('unidentified');
    else if (map.mods.length === 8) seen.add('eight');
    else if (/重铸/.test(r.message)) seen.add('reroll');
    else seen.add('nothing');
    assert.equal(map.corrupted, true);
  }
  assert.deepEqual([...seen].sort(), ['eight', 'nothing', 'reroll', 'unidentified']);
  const s = createGame('ranger', 7);
  const map = {id: 'm1', tier: 5, layout: 0, name: 'x', boss: 'y', level: 72,
    rarity: 'rare', quality: 0, mods: [], corrupted: true, unidentified: true};
  assert.equal(mapBonuses(s, map).quantity, .3);
  map.rarity = 'normal';
  assert.equal(mapBonuses(s, map).quantity, 0);
});

test('贵配方确认判定', () => {
  assert.equal(benchNeedsConfirm({exalt: 2}), true);
  assert.equal(benchNeedsConfirm({divine: 1, chaos: 3}), true);
  assert.equal(benchNeedsConfirm({chaos: 3}), false);
  assert.match(app, /bench-confirm/);
  assert.match(app, /确认贵重工艺/);
});
