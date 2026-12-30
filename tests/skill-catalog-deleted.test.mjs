import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createGame, perform} from '../src/core/engine.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemWarehouseView} from '../src/ui/gem-loadout-view.mjs';
import {shopCatalog} from '../src/items/shop.mjs';
import {isSealedGemVariant} from '../src/skills/gem-instances.mjs';
import {post319GemVersion} from '../src/data/version-exclusions.mjs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('技能目录删除：技能页签只留技能仓库，无搜索/分类/预览', () => {
  const app = read('../src/app.mjs');
  const tiles = read('../src/ui/skill-tiles.mjs');
  const css = read('../src/styles.css');
  assert.match(app, /stash-skill-panel">\$\{gemWarehouseView\(state\)\}<\/div>/);
  for (const src of [app, tiles]) {
    assert.doesNotMatch(src, /renderSkillTiles|bindSkillCodexFilters|filterSkillCodex|inspectGem|gem-preview|confirm-gem|skilllayout-catalog|codex-search|codex-category/);
  }
  assert.doesNotMatch(css, /skilllayout-catalog|\.gem-tiles|codex-search|codex-category/);
  const panel = gemWarehouseView(createGame('witch', 601));
  assert.match(panel, /技能仓库/);
  assert.doesNotMatch(panel, /技能目录|搜索名称或标签|全部分类/);
});

test('目录删除不影响辅助连接/卸下机制', () => {
  const state = createGame('witch', 602);
  state.level = 90;
  const beforeSkillId = state.skillId;
  const linked = perform(state, 'support', {id:'faster-casting'});
  assert.ok(linked.ok, linked.message);
  assert.ok(equippedGemGroups(state).some(group =>
    group.supports.some(member => member.definition?.id === 'faster-casting')));
  assert.equal(state.skillId, beforeSkillId);
  const unlinked = perform(state, 'support', {id:'faster-casting'});
  assert.ok(unlinked.ok, unlinked.message);
  assert.ok(equippedGemGroups(state).every(group =>
    group.supports.every(member => member.definition?.id !== 'faster-casting')));
});

test('技能石边界定死3.19：商店不出售异变版/觉醒/3.20+宝石', () => {
  const ids = shopCatalog().map(entry => entry.id);
  assert.ok(ids.length > 0);
  assert.ok(ids.includes('fireball'), '3.19 gem still sold');
  for (const id of ['pob-autoexertion', 'pob-automation', 'pob-support-crystalfall',
    'summon-zombie-slamming', 'summon-chaos-golem-hordes',
    'animate-weapon-ranged-arms', 'blink-arrow', 'mirror-arrow',
    'pob-support-awakened-multistrike', 'pob-arc-alt-x'])
    assert.ok(!ids.includes(id), id + ' not sold');
  for (const id of ids)
    assert.ok(!isSealedGemVariant(id) && !post319GemVersion(id), id + ' is within 3.19 boundary');
});

test('异变版宝石不能经技能选择入口凭空造出', () => {
  const state = createGame('witch', 603);
  state.level = 90;
  for (const id of ['pob-soulrend-alt-x', 'pob-essence-drain-alt-y']) {
    const result = perform(state, 'skill', {skillId:id});
    assert.equal(result.ok, false, id);
    assert.equal(Object.values(state.gemInstances).some(gem => gem.definitionId === id), false, id);
  }
});
