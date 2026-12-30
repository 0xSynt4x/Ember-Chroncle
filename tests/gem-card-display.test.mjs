import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createGame} from '../src/core/engine.mjs';
import {SKILLS, SUPPORTS} from '../src/core/data.mjs';
import {gemTileTip} from '../src/ui/skill-tiles.mjs';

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

test('gem card and name styles cannot truncate or overflow', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  const rule = selector => css.match(new RegExp(`\\${selector}\\{([^}]*)\\}`))?.[1] || '';
  // 卡片 320 + tooltip 左右 padding 32 + 边框 2 = 354，悬浮框上限
  // 必须给足 354，否则溢出 14px 底部出横向滚动条（2026-12-30 实机报）。
  assert.match(rule('.gem-card'), /width:min\(320px,100%\);max-width:100%/);
  assert.match(rule('.equipment-tooltip.gem-tooltip'), /width:min\(354px,calc\(100vw - 16px\)\).*overflow-x:hidden/);
  assert.doesNotMatch(rule('.gem-card'), /min-width:min\(/);
  assert.match(rule('.gem-effect'), /overflow-wrap:anywhere/);
  // 技能目录已删；仓库 44px、小仓库格 52px，无名称/说明文字行。
  assert.doesNotMatch(css, /skilllayout-catalog|\.gem-tiles|codex-search|codex-category/);
  assert.match(css, /\.gem-inventory-list\{[^}]*repeat\(auto-fill,44px\)/);
  assert.match(css, /\.gem-picker-grid\{[^}]*repeat\(3,52px\)[^}]*repeat\(2,52px\)/);
  assert.doesNotMatch(css, /\.gem-tile-name|\.gem-tile-meta|\.gem-inventory-name|\.gem-picker-level/);
});

import {supportEffectLine} from '../src/ui/skill-tiles.mjs';

// 说明卡与辅助效果行全量汉化：不留英文单词（More→总增、Less→总降、Lv→等级等）。
test('gem cards and support lines contain no English words', () => {
  const s = createGame('shadow', 5);
  const english = html => html.replace(/<[^>]+>/g, ' ').match(/[A-Za-z][A-Za-z']*/g);
  for (const [kind, list] of [['skill', SKILLS], ['support', SUPPORTS]]) {
    for (const gem of list) {
      assert.equal(english(gemTileTip(s, gem, kind, () => '')), null, `${gem.id} 说明卡有英文残留`);
    }
  }
  for (const gem of SUPPORTS) {
    assert.equal(english(supportEffectLine(s, gem)), null, `${gem.id} 辅助效果行有英文残留`);
  }
});
