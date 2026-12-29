import test from 'node:test';
import assert from 'node:assert/strict';
import {
  leagueViewHtml, leaguePanelsHtml, leagueEncountersHtml, eldritchAltarHtml,
} from '../src/ui/league-view.mjs';
import {
  LEAGUE_PANELS, createLeagueState,
} from '../src/game/league-panels.mjs';
import {LEAGUE_ENCOUNTERS, rollEncounter} from '../src/game/league-encounters.mjs';
import {
  createEldritchAtlas, createAltarRun, rollAltar, chooseAltar,
} from '../src/game/eldritch-atlas.mjs';

const actions = html => [...html.matchAll(/data-action="([^"]+)"/g)].map(m => m[1]);

test('panels: tab chips for every panel, body follows the active panel', () => {
  const state = createLeagueState({essences: {'hatred-7': 2}});
  const html = leaguePanelsHtml(state);
  assert.equal((html.match(/data-action="league-panel"/g) || []).length, LEAGUE_PANELS.length);
  for (const panel of LEAGUE_PANELS) assert.ok(html.includes(panel.name), panel.name);
  // Default panel is essence: owned essence chip + apply chip, no other bodies.
  assert.match(html, /data-action="league-essence" data-id="hatred-7"[^>]*aria-pressed="false"/);
  assert.match(html, /震耳憎恨精华/);
  assert.match(html, /data-action="league-apply" data-id="essence"/);
  assert.doesNotMatch(html, /league-anoint-recipe|league-merchant/);
  assert.doesNotMatch(html, / title=/);
  assert.ok(actions(html).every(a => a.startsWith('league-')));
});

test('panels: each panel renders its own choice chips from state', () => {
  const base = createLeagueState({
    oils: {teal: 1, violet: 1, golden: 1}, catalysts: {fertile: 3},
    lifeforce: {wild: 100, vivid: 0, primal: 0},
    beasts: [{id: 'b1', kind: 'craicic-chimeral', level: 80}],
    imprints: [{id: 'imprint-1', itemId: 'i1', item: {name: '测试戒指'}}],
    metamorphParts: [{id: 'p1', part: 'brain', level: 82, mods: []}],
    expeditionArtifacts: {'greater-black-scythe': 2},
    expeditionCoins: {'exotic-coinage': 1},
    currency: {exalt: 5},
  });
  const anoint = leaguePanelsHtml({...base, panel: 'anoint', selectedRecipe: 'anoint-55485'});
  assert.match(anoint, /data-action="league-anoint-recipe" data-id="anoint-55485"[^>]*aria-pressed="true"/);
  assert.match(anoint, /体质/);
  assert.match(anoint, /青绿圣油×1/);assert.match(anoint, /黄金圣油×1/);
  assert.match(anoint, /data-action="league-apply" data-id="anoint"/);

  const harvest = leaguePanelsHtml({...base, panel: 'harvest', selectedTag: 'fire'});
  assert.match(harvest, /野生生命力/);
  assert.match(harvest, /data-action="league-harvest-craft" data-id="reforge"/);
  assert.match(harvest, /data-action="league-harvest-tag" data-id="fire"[^>]*aria-pressed="true"/);
  assert.match(harvest, /data-action="league-harvest-quality" data-id="attack-speed"/);

  const beast = leaguePanelsHtml({...base, panel: 'beast'});
  assert.match(beast, /data-action="league-beast-craft" data-id="imprint"[^>]*>.*奇美拉.*×1/s);
  assert.match(beast, /data-action="league-restore-imprint" data-id="imprint-1"/);

  const metamorph = leaguePanelsHtml({...base, panel: 'metamorph'});
  assert.match(metamorph, /大脑/);
  assert.match(metamorph, /×1 · 最高 Lv\.82/);
  assert.match(metamorph, /data-action="league-apply" data-id="metamorph-assemble"/);
  const assembled = leaguePanelsHtml({...base, panel: 'metamorph',
    metamorph: {level: 80, mods: ['额外火焰伤害'], reward: {chaos: 3}}});
  assert.match(assembled, /data-action="league-apply" data-id="metamorph-claim"/);
  assert.match(assembled, /额外火焰伤害/);

  const expedition = leaguePanelsHtml({...base, panel: 'expedition'});
  assert.match(expedition, /data-action="league-merchant" data-id="tujen"[^>]*aria-pressed="true"/);
  assert.match(expedition, /data-action="league-expedition-offer" data-id="tujen-chaos"/);
  assert.match(expedition, /data-action="league-apply" data-id="expedition-reroll"/);
  assert.doesNotMatch(expedition, /league-expedition-offer" data-id="gwennen/);
  assert.doesNotMatch(expedition, /undefined/);
  assert.match(expedition, /库存 1/);

  const catalyst = leaguePanelsHtml({...base, panel: 'catalyst', selectedCatalyst: 'fertile'});
  assert.match(catalyst, /data-action="league-catalyst" data-id="fertile"[^>]*aria-pressed="true"/);
  assert.match(catalyst, /丰饶催化剂/);

  const corrupt = leaguePanelsHtml({...base, panel: 'double-corruption'});
  assert.match(corrupt, /2 枚崇高石/);
  assert.match(corrupt, /data-action="league-corrupt-confirm"[^>]*aria-pressed="false"/);
  assert.match(corrupt, /data-action="league-apply" data-id="double-corrupt"[^>]*disabled/);
  const confirmed = leaguePanelsHtml({...base, panel: 'double-corruption', corruptConfirmed: true});
  assert.doesNotMatch(confirmed, /data-action="league-apply" data-id="double-corrupt"[^>]*disabled/);
});

test('panels: empty state shows grouped titles and target picker', () => {
  const html = leaguePanelsHtml({...createLeagueState(), panel: 'essence'});
  assert.match(html, /精华仓库/);
  assert.match(html, /stash-grid essence-stash/);
  assert.match(html, /data:image\/webp/);
  assert.match(html, /目标装备/);
  const withItem = leaguePanelsHtml({...createLeagueState(),
    targetItems: [{id: 'i9', name: '测试项链'}]});
  assert.match(withItem, /data-action="league-item" data-id="i9"/);
  assert.match(withItem, /测试项链/);
});

test('encounters: toggle chips with state, pending ritual/ultimatum point-select', () => {
  const html = leagueEncountersHtml({level: 70, isMap: true, disabledEncounters: ['ritual']});
  assert.equal((html.match(/data-action="league-encounter-toggle"/g) || []).length,
    LEAGUE_ENCOUNTERS.length);
  assert.match(html, /data-action="league-encounter-toggle" data-id="ritual"[^>]*aria-pressed="false"/);
  assert.match(html, /精华囚笼/);
  assert.match(html, /已关闭/);
  assert.match(html, /data-tip="[^"]*几率 4%/);

  const pending = leagueViewHtml({...createLeagueState(), section: 'encounters',
    ritual: {tribute: 100, offers: [{id: 'chaos', name: '混沌石', count: 2, cost: 60}]},
    ultimatum: {wave: 2, pending: true, rewards: [{id: 'chaos', count: 1}]}});
  assert.match(pending, /data-action="league-ritual-buy" data-id="0"/);
  assert.match(pending, /data-action="league-ultimatum-take"/);
  assert.match(pending, /data-action="league-ultimatum-next"/);
  assert.ok(actions(pending).every(a => a.startsWith('league-')));
});

test('eldritch: influence progress, boss entry, altar two-choice chips', () => {
  const atlas = createEldritchAtlas({
    influence: 'exarch', progress: {exarch: 13, eater: 0},
    invitations: {polaric: 1}, defeated: {'black-star': true},
  });
  const altar = rollAltar('exarch', 42);
  const run = createAltarRun('exarch');
  const taken = chooseAltar(run, rollAltar('exarch', 7), 0);
  assert.equal(taken.ok, true);
  const html = eldritchAltarHtml({eldritch: atlas, altar, altarRun: taken.run});
  assert.match(html, /data-action="league-influence" data-id="exarch"[^>]*aria-pressed="true"/);
  assert.match(html, /焚界者 · 净化之火/);
  assert.match(html, /13\/28 · 还差 1 张得邀请图/);
  assert.match(html, /data-action="league-boss" data-id="black-star"(?![^>]*disabled)/);
  assert.match(html, /黑星 ✓/);
  assert.match(html, /data-action="league-boss" data-id="searing-exarch"[^>]*disabled/);
  // Exactly two altar choices, each with upside and downside lines.
  assert.equal((html.match(/data-action="league-altar-choice"/g) || []).length, 2);
  assert.match(html, /data-action="league-altar-choice" data-id="0"/);
  assert.match(html, /data-action="league-altar-choice" data-id="1"/);
  for (const choice of altar.choices) {
    assert.ok(html.includes(`＋${choice.upside.text}`), choice.upside.text);
    assert.ok(html.includes(`－${choice.downside.text}`), choice.downside.text);
  }
  assert.match(html, /本图已选祭坛效果/);
  assert.doesNotMatch(html, / title=/);
});

test('whole view: titled sections, one expanded at a time, escaped', () => {
  const html = leagueViewHtml({
    ...createLeagueState(),
    targetItems: [{id: 'x"><script>', name: '<b>注入</b>'}],
    eldritch: createEldritchAtlas(),
  });
  assert.match(html, /赛季/);
  assert.doesNotMatch(html, /工艺面板/);
  assert.match(html, /赛季遭遇/);
  assert.match(html, /古灵祭坛/);
  assert.doesNotMatch(html, /league-panels/);
  assert.match(html, /league-encounters/);
  assert.doesNotMatch(html, /league-eldritch/);
  const enc = leagueViewHtml({...createLeagueState(), section: 'encounters',
    eldritch: createEldritchAtlas()});
  assert.match(enc, /league-encounters/);
  assert.doesNotMatch(enc, /league-panels/);
  // 铸造模式：站台格 + 目标同中央装备、无目标另选。
  const craft = leagueViewHtml({...createLeagueState(), mode: 'craft',
    craftTarget: {id: 'i1', name: '中央装备'}, targetItems: [{id: 'i1', name: '中央装备'}]});
  assert.match(craft, /league-workshop/);
  assert.match(craft, /league-stations/);
  assert.match(craft, /中央装备/);
  assert.doesNotMatch(craft, /data-action="league-item"/);
  assert.doesNotMatch(html, /<script>|<b>注入<\/b>/);
  assert.ok(actions(html).length > 0);
  assert.ok(actions(html).every(a => a.startsWith('league-')));
  // Pure: same state renders identically and is not mutated.
  const state = {...createLeagueState({oils: {golden: 1}}), panel: 'anoint'};
  const before = JSON.stringify(state);
  assert.equal(leagueViewHtml(state), leagueViewHtml(state));
  assert.equal(JSON.stringify(state), before);
});

test('essence upgrade button + beast body icons', async () => {
  const {LEAGUE_ICONS} = await import('../src/data/league-icons.mjs');
  for (const kind of ['craicic-chimeral','fenumal-plagued-arachnid',
    'farric-wolf-alpha','farric-lynx-alpha','craicic-vassal'])
    assert.ok(LEAGUE_ICONS[`beasts:${kind}`]?.startsWith('data:image/webp'),
      `beast icon ${kind}`);
  const ready = leaguePanelsHtml(createLeagueState(
    {essences: {'hatred-6': 3}, panel: 'essence', selectedEssence: 'hatred-6'}));
  assert.match(ready, /data-action="league-apply" data-id="essence-upgrade"(?![^>]*disabled)/);
  assert.match(ready, /upgradeable/);
  const capped = leaguePanelsHtml(createLeagueState(
    {essences: {'hatred-7': 9}, panel: 'essence', selectedEssence: 'hatred-7'}));
  assert.match(capped, /data-action="league-apply" data-id="essence-upgrade"[^>]*disabled/);
  const beast = leaguePanelsHtml(createLeagueState({panel: 'beast'}));
  assert.doesNotMatch(beast, /bestiary-orb/);
});

test('essence stash: official tab placement (left 12 / right 4 cols / special bottom-right)', () => {
  const html = leaguePanelsHtml({...createLeagueState(), panel: 'essence',
    essences: {'greed-7': 1, 'dread-7': 1, 'delirium-8': 1}, craftTarget: null});
  // 左上第一格震耳贪婪，阶级自左向右递减；右下特殊谵妄在最右列第 9 行。
  assert.match(html, /style="grid-column:1;grid-row:1"[^>]*data-id="greed-7"/);
  assert.match(html, /style="grid-column:7;grid-row:1"[^>]*data-id="greed-1"/);
  assert.match(html, /style="grid-column:10;grid-row:8"[^>]*data-id="dread-7"/);
  assert.match(html, /style="grid-column:12;grid-row:9"[^>]*data-id="delirium-8"/);
  assert.match(html, /essence-emblem/);
  assert.match(html, /essence-item-slot/);
  assert.equal((html.match(/data-action="league-essence"/g) || []).length, 104);
});

test('remaining league pages: official stash-page layouts + oil upgrade', async () => {
  const {leagueAction} = await import('../src/game/league-panels.mjs');
  const base = createLeagueState({
    oils: {teal: 3, violet: 1, golden: 1}, catalysts: {fertile: 2},
    lifeforce: {wild: 100, vivid: 50, primal: 25},
    beasts: [{id: 'b1', kind: 'craicic-chimeral', level: 80}],
    metamorphParts: [{id: 'p1', part: 'brain', level: 82, mods: []}],
    expeditionArtifacts: {'greater-black-scythe': 2},
    expeditionCoins: {'exotic-coinage': 1},
  });
  const craft = {craftTarget: {id: 'i1', name: '中央装备'}};
  const anoint = leaguePanelsHtml({...base, ...craft, panel: 'anoint',
    selectedOil: 'teal', selectedRecipe: 'anoint-55485'});
  assert.match(anoint, /lg-page blight-page/);
  assert.equal((anoint.match(/data-action="league-oil"/g) || []).length, 13);
  assert.equal((anoint.match(/lg-oil-socket filled/g) || []).length, 3);
  assert.match(anoint, /data-action="league-apply" data-id="oil-upgrade"(?![^>]*disabled)/);
  const upgraded = leagueAction(structuredClone(base), 'oil-upgrade', {oilId: 'teal'});
  assert.equal(upgraded.ok, true);
  const harvest = leaguePanelsHtml({...base, ...craft, panel: 'harvest'});
  assert.match(harvest, /lg-page harvest-page/);
  assert.match(harvest, /lg-lifeforce-row/);
  const beast = leaguePanelsHtml({...base, ...craft, panel: 'beast'});
  assert.match(beast, /lg-page beast-page/);
  assert.equal((beast.match(/beast-cage/g) || []).length, 5);
  const meta = leaguePanelsHtml({...base, ...craft, panel: 'metamorph'});
  assert.match(meta, /lg-page metamorph-page/);
  assert.equal((meta.match(/organ-cell/g) || []).length, 5);
  const exp = leaguePanelsHtml({...base, ...craft, panel: 'expedition'});
  assert.match(exp, /lg-page expedition-page/);
  assert.equal((exp.match(/artifact-cell/g) || []).length, 16);
  const cat = leaguePanelsHtml({...base, ...craft, panel: 'catalyst'});
  assert.match(cat, /catalyst-page/);
  assert.equal((cat.match(/catalyst-cell/g) || []).length, 10);
  const corrupt = leaguePanelsHtml({...base, ...craft, panel: 'double-corruption'});
  assert.match(corrupt, /lg-page corruption-page/);
  assert.match(corrupt, /corruption-wheel/);
  for (const html of [anoint, harvest, beast, meta, cat, corrupt])
    assert.match(html, /lg-item-slot|lg-corruption-altar/);
  for (const html of [anoint, harvest, beast, meta, exp, cat, corrupt]) {
    assert.doesNotMatch(html, /league-group-title/);
  }
});
