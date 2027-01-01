import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame, perform} from '../src/core/engine.mjs';
import {shopCatalog} from '../src/items/shop.mjs';
import {gemWarehouseView, gemDollView} from '../src/ui/gem-loadout-view.mjs';

const app = readFileSync(new URL('../src/app.mjs', import.meta.url), 'utf8');

test('独立技能页删除：导航/标题/入口全改仓库技能页签', () => {
  assert.doesNotMatch(app, /renderSkills|技能典籍|data-view="skills"|'skills','book'/);
  assert.match(app, /\['skills','技能'\]/, '仓库页签含技能');
  assert.match(app, /data-view="inventory" data-stash-tab="skills"/, '角色页技能入口跳技能页签');
  assert.match(app, /if\(target\.dataset\.stashTab\)stashTab=target\.dataset\.stashTab;/);
  const sandbox = readFileSync(new URL('../src/core/sandbox.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(sandbox, /data-view="skills"/);
  assert.match(sandbox, /data-stash-tab="skills"/);
});

test('技能页签面板：只留技能仓库（目录已删），左纸娃娃孔位模式', () => {
  const s = createGame('witch', 11);
  const panel = gemWarehouseView(s);
  assert.match(panel, /技能仓库/);
  assert.doesNotMatch(panel, /技能目录|搜索名称或标签|全部分类/);
  assert.doesNotMatch(app, /renderSkillTiles|gem-preview|codex-search|codex-category/);
  assert.match(panel, /data-drop="gem-warehouse"/);
  const doll = gemDollView(s, {icon: () => ''});
  assert.match(doll, /gem-doll-item|doll-empty/);
  // 拖放统一：铸造单击不抢拿起，拖中央才铸造
  assert.doesNotMatch(app, /craftId=d\.id;craftGemId=null;lastCraftMarks=null;render\(\);return/);
  assert.ok(app.includes("cell.zone==='craft-stage'){craftId=d.id"));
});

test('商店买技能入仓后在技能仓库可见', () => {
  const s = createGame('witch', 12);
  const entry = shopCatalog().find(e => e.unlockLevel <= 4 && e.kind === 'skill');
  s.currency[entry.price.currency] = 1;
  const before = (gemWarehouseView(s).match(/gem-warehouse-tile/g) || []).length;
  assert.equal(perform(s, 'shop-buy', {id: entry.id}).ok, true);
  const html = gemWarehouseView(s);
  assert.match(html, new RegExp(`data-gem-tile="${entry.id}"`));
  assert.ok((html.match(/gem-warehouse-tile/g) || []).length >= before);
});

test('技能页签行囊装备可装备纸娃娃、仓库宝石可拖入孔位互换', () => {
  const s = createGame('witch', 13);
  const doll = gemDollView(s, {icon: () => ''});
  // 已装备件是拖源（可拖回行囊/互换），每个纸娃娃槽（含空槽）是装备落点，
  // 行囊装备拖/拿起到槽上走既有 equip 互换（旧件回光标）。
  assert.match(doll, /gem-doll-item[^>]*data-drag-id=/);
  assert.match(doll, /data-drop="equip" data-slot="weapon"/);
  assert.match(doll, /data-drop="equip" data-slot="helmet"/);
  assert.match(app, /cell\.zone==='equip'[\s\S]*?d\.swapPickup=\{kind:'item',id:old\.id\}/);
  // 孔位是宝石落点，占用孔拖入互换、被换下宝石回光标。
  assert.match(doll, /data-drop="gem-socket"/);
  assert.match(app, /verdict\.occupiedBy[\s\S]*?d\.swapPickup=\{kind:'gem',id:verdict\.occupiedBy\}/);
  // 已镶孔拿起宝石，手空点空孔拿装备；触屏点按纸娃娃显孔。
  assert.match(app, /const socketEl=el\.closest\?\.\('\.gem-socket'\);[\s\S]*?if\(occupiedBy\)\{[\s\S]*?kind:'gem',[\s\S]*?from:'socket'/);
  assert.match(app, /if\(socketEl\.dataset\.action&&socketEl\.dataset\.action!=='gem-pick-socket'\)return null/);
  assert.match(app, /stashTab==='skills'&&d\.el\.classList\?\.contains\('gem-doll-item'\)/);
});

test('拖放统一一套：行囊装备/放仓库/仓库直装/商店同口径', () => {
  // 落点统一 dropDrag：装备位统一 equip，行囊/仓库格、商店、铸造中央。
  assert.match(app, /cell\.zone==='equip'[\s\S]*?act\('equip',\{id:d\.id,slot:cell\.slot\},\{local:true\}\)/);
  assert.match(app, /perform\(state,'grid-move',\{id:d\.id,container:cell\.zone/);
  assert.match(app, /cell\.zone==='shop'/);
  assert.match(app, /cell\.zone==='craft-stage'/);
  assert.doesNotMatch(app, /craft-select/);
});
