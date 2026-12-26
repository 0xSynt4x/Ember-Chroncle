import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createGame} from '../src/core/engine.mjs';
import {SKILLS, SUPPORTS} from '../src/core/data.mjs';
import {gemTileTip, renderSkillTiles} from '../src/ui/skill-tiles.mjs';

// 1 级角色下所有宝石都处于未解锁状态，说明卡与列表不应出现解锁等级行；
// 需求等级仍以未满足需求的形式保留。
test('all gem cards omit the unlock-level line and keep a non-empty effect', () => {
  const s = createGame('shadow', 5);
  assert.equal(s.level, 1);
  for (const [kind, list] of [['skill', SKILLS], ['support', SUPPORTS]]) {
    for (const gem of list) {
      const html = gemTileTip(s, gem, kind, () => '');
      assert.ok(!html.includes('解锁'), `${gem.id} 说明卡仍有解锁行`);
      assert.ok(html.includes(gem.name), `${gem.id} 说明卡缺名称`);
      const effect = html.match(/<p class="gem-effect">([\s\S]*?)<\/p>/)?.[1] || '';
      assert.ok(effect.trim().length > 0, `${gem.id} 说明为空`);
    }
  }
});

test('gem tiles show only icon and level number, names stay in tooltip data', () => {
  const s = createGame('shadow', 5);
  const html = renderSkillTiles(s, {icon: () => '', ruleChip: () => ''});
  assert.ok(!html.includes('解锁'), '技能列表仍有解锁文字');
  assert.ok(!html.includes('gem-tile-name'), '砖上不应再有名称文字');
  assert.ok(!html.includes('gem-tile-meta'), '砖上不应再有状态文字');
  for (const gem of [...SKILLS, ...SUPPORTS]) {
    // 名称只进 data-gem-name（搜索/tooltip 用），可见内容只有等级小数字。
    assert.ok(html.includes(`data-gem-name="${gem.name}"`), `${gem.id} 缺名称数据`);
    assert.match(html, new RegExp(`<span class="gem-tile-level" data-gem-level="${gem.id}">\\d+</span>`), `${gem.id} 缺等级小数字`);
  }
});

test('gem card and name styles cannot truncate or overflow', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  const rule = selector => css.match(new RegExp(`\\${selector}\\{([^}]*)\\}`))?.[1] || '';
  // 卡片宽度必须给 tooltip 的 padding 留位，不能用 min-width 顶出容器。
  assert.match(rule('.gem-card'), /width:min\(320px,calc\(100vw - 48px\)\)/);
  assert.doesNotMatch(rule('.gem-card'), /min-width:min\(/);
  assert.match(rule('.gem-effect'), /overflow-wrap:anywhere/);
  // 砖只剩图标格：技能墙 48px、仓库 44px、小仓库格 52px，无名称/说明文字行。
  assert.match(css, /\.gem-tiles\.card-grid\{[^}]*repeat\(auto-fill,48px\)/);
  assert.match(css, /\.gem-inventory-list\{[^}]*repeat\(auto-fill,44px\)/);
  assert.match(css, /\.gem-picker-grid\{[^}]*repeat\(3,52px\)[^}]*repeat\(2,52px\)/);
  assert.doesNotMatch(css, /\.gem-tile-name|\.gem-tile-meta|\.gem-inventory-name|\.gem-picker-level/);
});

import {supportEffectLine} from '../src/ui/skill-tiles.mjs';

// 说明卡、列表与辅助效果行全量汉化：不留英文单词（More→总增、Less→总降、Lv→等级等）。
test('gem cards, list and support lines contain no English words', () => {
  const s = createGame('shadow', 5);
  const english = html => html.replace(/<[^>]+>/g, ' ').match(/[A-Za-z][A-Za-z']*/g);
  for (const [kind, list] of [['skill', SKILLS], ['support', SUPPORTS]]) {
    for (const gem of list) {
      assert.equal(english(gemTileTip(s, gem, kind, () => '')), null, `${gem.id} 说明卡有英文残留`);
    }
  }
  assert.equal(english(renderSkillTiles(s, {icon: () => '', ruleChip: () => ''})), null, '技能列表有英文残留');
  for (const gem of SUPPORTS) {
    assert.equal(english(supportEffectLine(s, gem)), null, `${gem.id} 辅助效果行有英文残留`);
  }
});
