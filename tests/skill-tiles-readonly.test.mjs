import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame, perform} from '../src/core/engine.mjs';
import {SKILLS, SUPPORTS} from '../src/core/data.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {bindSkillCodexFilters, renderSkillTiles} from '../src/ui/skill-tiles.mjs';
import {post319GemVersion} from '../src/data/version-exclusions.mjs';
import {isGemAvailable,isSealedGemVariant} from '../src/skills/gem-instances.mjs';

function catalogDom(gems){
  const listeners=new Map();
  const search={value:'',matches:selector=>selector==='.codex-search',closest:()=>tools};
  const category={value:'',matches:selector=>selector==='.codex-category',closest:()=>tools};
  const tiles=gems.map(gem=>({
    textContent:gem.name.toLowerCase(),
    dataset:{gemTags:gem.tags.join('|')},
    hidden:false,
  }));
  const grid={querySelectorAll:selector=>selector==='.gem-tile'?tiles:[]};
  const tools={
    nextElementSibling:grid,
    querySelector:selector=>selector==='.codex-search'?search:selector==='.codex-category'?category:null,
  };
  const root={
    addEventListener:(type,listener)=>listeners.set(type,listener),
    dispatch:(type,target)=>listeners.get(type)?.({target}),
  };
  bindSkillCodexFilters(root);
  return {search,category,tiles,tools,root};
}

function visibleIds(dom,gems){
  return gems.filter((_,index)=>!dom.tiles[index].hidden).map(gem=>gem.id);
}

test('主动技能目录只读预览并按装备宝石实例显示状态', () => {
  const state = createGame('witch', 601);
  state.level = 90;
  const before = structuredClone(state);
  const html = renderSkillTiles(state, {icon:() => '', ruleChip:() => ''});
  const activeTile = html.match(/<button class="gem-tile skill[^>]*data-id="fireball"[^>]*>/)?.[0];

  assert.ok(activeTile);
  // 右侧目录常显，不再折叠在 details 里。
  assert.match(html, /<section class="skilllayout-catalog" aria-label="技能目录">/);
  assert.doesNotMatch(html, /<details class="skill-catalog">/);
  assert.match(activeTile, /data-action="gem-preview"/);
  assert.match(activeTile, /data-equipped="true"/);
  assert.match(activeTile, /已装配/);
  assert.doesNotMatch(activeTile, /data-action="skill"|aria-pressed=/);
  assert.doesNotMatch(html, /切换主技能/);
  assert.deepEqual(state, before);
});

test('辅助目录保留连接和卸下操作，更新装备连组实例', () => {
  const state = createGame('witch', 602);
  state.level = 90;
  const beforeSkillId = state.skillId;
  const html = renderSkillTiles(state, {icon:() => '', ruleChip:() => ''});
  assert.match(html, /data-action="support" data-id="faster-casting"/);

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

test('技能典籍按 gem.tags 渲染分类选项和卡片标签',()=>{
  const state=createGame('witch',603);
  const html=renderSkillTiles(state,{icon:()=>'',ruleChip:()=>''});

  // Catalog hides sealed gems: skill-gem boundary fixed at 3.19
  // (2026-12-30 decision) — transfigured/awakened/3.20+ hidden.
  const catalogVisible=g=>isGemAvailable(g.id)&&!isSealedGemVariant(g.id)&&!post319GemVersion(g.id);
  for(const [kind,gems,selectId] of [
    ['skill',SKILLS.filter(catalogVisible),'skill-codex-category'],
    ['support',SUPPORTS.filter(catalogVisible),'support-codex-category'],
  ]){
    const select=html.match(new RegExp('<select id="'+selectId+'"[\\s\\S]*?<\\/select>'))?.[0];
    assert.ok(select,kind+' category select is rendered');
    const options=[...select.matchAll(/<option value="([^"]+)">/g)].map(match=>match[1]).filter(Boolean);
    assert.deepEqual(options,[...new Set(gems.flatMap(gem=>gem.tags))].sort(),kind+' options come from gem.tags');
    for(const gem of gems){
      const tile=html.match(new RegExp('<button class="gem-tile '+kind+'[^>]*data-id="'+gem.id+'"[^>]*>'))?.[0];
      assert.ok(tile,gem.id+' tile is rendered');
      assert.ok(tile.includes('data-gem-tags="'+gem.tags.join('|')+'"'),gem.id+' retains source tags');
    }
  }
});

test('主动与辅助目录 DOM 筛选响应名称、标签、分类和组合条件',()=>{
  for(const gems of [SKILLS,SUPPORTS]){
    const dom=catalogDom(gems);
    const namedGem=gems.find(gem=>gem.name.length>=2);
    const nameQuery=namedGem.name.slice(0,2).toLowerCase();
    dom.search.value=nameQuery;
    dom.root.dispatch('input',dom.search);
    assert.deepEqual(visibleIds(dom,gems),gems.filter(gem=>gem.name.toLowerCase().includes(nameQuery)||
      gem.tags.some(tag=>tag.toLowerCase().includes(nameQuery))).map(gem=>gem.id));

    dom.search.value='';
    const category=gems.flatMap(gem=>gem.tags).find(tag=>gems.filter(entry=>entry.tags.includes(tag)).length>1);
    assert.ok(category, 'catalog has a category represented by multiple gems');
    dom.category.value=category;
    dom.root.dispatch('change',dom.category);
    assert.deepEqual(visibleIds(dom,gems),gems.filter(gem=>gem.tags.includes(category)).map(gem=>gem.id));

    const categoryGem=gems.find(gem=>gem.tags.includes(category));
    const query=categoryGem.name.slice(0,2).toLowerCase();
    dom.search.value=query;
    dom.root.dispatch('input',dom.search);
    assert.deepEqual(visibleIds(dom,gems),gems.filter(gem=>gem.tags.includes(category)&&
      (gem.name.toLowerCase().includes(query)||gem.tags.some(tag=>tag.toLowerCase().includes(query)))).map(gem=>gem.id));

    dom.category.value='';
    dom.root.dispatch('change',dom.category);
    assert.deepEqual(visibleIds(dom,gems),gems.filter(gem=>gem.name.toLowerCase().includes(query)||
      gem.tags.some(tag=>tag.toLowerCase().includes(query))).map(gem=>gem.id));
  }
});

test('技能目录隐藏3.20+宝石（自动威吓/自动化/水晶坠落）', () => {
  const state = createGame('witch', 602);
  state.level = 90;
  const html = renderSkillTiles(state, {icon:() => '', ruleChip:() => ''});
  for (const id of ['pob-autoexertion', 'pob-automation', 'pob-support-crystalfall'])
    assert.ok(!html.includes(`data-id="${id}"`), id + ' hidden from catalog');
  assert.ok(html.includes('data-id="fireball"'), '3.19 gem still shown');
});

test('技能石边界定死3.19：目录隐藏异变版与觉醒辅助（含自定义id异变版）', () => {
  const state = createGame('witch', 604);
  state.level = 90;
  const html = renderSkillTiles(state, {icon:() => '', ruleChip:() => ''});
  const tiles = [...html.matchAll(/data-gem-tile="([^"]+)"/g)].map(match => match[1]);
  assert.ok(tiles.length > 0);
  assert.deepEqual(tiles.filter(id => id.includes('awakened')), [], 'no awakened support in catalog');
  assert.deepEqual(tiles.filter(id => /-alt-[xy]$/.test(id)), [], 'no transfigured alt gem in catalog');
  for (const id of ['summon-zombie-slamming', 'summon-chaos-golem-hordes',
    'animate-weapon-ranged-arms', 'blink-arrow', 'mirror-arrow',
    'pob-support-awakened-multistrike', 'pob-arc-alt-x'])
    assert.ok(!tiles.includes(id), id + ' hidden from catalog');
  for (const id of tiles)
    assert.ok(!isSealedGemVariant(id) && !post319GemVersion(id), id + ' is within 3.19 boundary');
});
