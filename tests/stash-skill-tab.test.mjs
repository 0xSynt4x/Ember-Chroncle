import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame, perform} from '../src/core/engine.mjs';
import {shopCatalog} from '../src/items/shop.mjs';
import {gemWarehouseView, gemDollView} from '../src/ui/gem-loadout-view.mjs';
import {renderSkillTiles} from '../src/ui/skill-tiles.mjs';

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

test('技能页签面板：技能仓库在上、目录在下，左纸娃娃孔位模式', () => {
  const s = createGame('witch', 11);
  const panel = gemWarehouseView(s) + renderSkillTiles(s, {icon: () => ''});
  assert.ok(panel.indexOf('技能仓库') < panel.indexOf('技能目录'));
  assert.match(panel, /data-drop="gem-warehouse"/);
  assert.match(panel, /主动/);
  assert.match(panel, /辅助/);
  const doll = gemDollView(s, {icon: () => ''});
  assert.match(doll, /gem-doll-item|doll-empty/);
  // 技能页签下单击装备不误选铸造目标：铸造判定只认通货/赛季页签
  assert.match(app, /stashTab==='currency'\|\|stashTab==='league'/);
  assert.doesNotMatch(app, /stashTab!=='equipment'\)&&d\.kind==='item'/);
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
