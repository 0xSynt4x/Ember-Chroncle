// 页签去空行与页面固定高度（2026-12-30 用户拍板）：仓库页签只有
// 文字不套带图标高按钮；仓库/赛季/铸造切换页签页面大小不变，
// 按最大面板固定、内部滚动。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {leaguePanelsHtml} from '../src/ui/league-view.mjs';
import {createLeagueState} from '../src/game/league-panels.mjs';

const css = fs.readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
const app = fs.readFileSync(new URL('../src/app.mjs', import.meta.url), 'utf8');

test('仓库页签去空行：紧凑高度文字居中，不带图标徽章', () => {
  assert.match(css, /\.stash-tabs \.craft-panel-tab\{min-height:40px[^}]*align-content:center\}/);
  const tabs = app.slice(app.indexOf('function stashTabsHtml'), app.indexOf('function renderInventory'));
  assert.doesNotMatch(tabs, /craft-tab-medallion/);
});

test('仓库右侧面板按最大面板固定宽高，内部滚动', () => {
  assert.match(css, /\.poe-stash-custom\{display:flex;flex-direction:column;\s*width:calc\(12\*var\(--cell\) \+ 64px\);max-width:100%;\s*height:calc\(20\*var\(--cell\) \+ 138px\)\}/);
  assert.match(css, /\.poe-stash-custom>\*:not\(\.stash-tabs\)\{flex:1 1 auto;min-height:0\}/);
  assert.match(css, /\.league-panel-body\{flex:1 1 auto;min-height:0;overflow-y:auto;/);
  assert.match(css, /\.poe-stash-custom>\.craft-stage\{[^}]*overflow-y:auto\}/);
});

test('赛季面板站台材料固定、面板区包裹内滚，执行钮吸底', () => {
  for (const panel of ['essence', 'anoint', 'harvest', 'beast', 'metamorph',
    'expedition', 'catalyst', 'double-corruption']) {
    const html = leaguePanelsHtml({...createLeagueState(), panel, mode: 'craft', craftTarget: null});
    assert.match(html, /league-stations[\s\S]*league-materials[\s\S]*<div class="league-panel-body">/,
      `${panel} 站台/材料在滚动区外`);
  }
  assert.match(css, /\.league-panel-body>\.lg-apply-bar\{margin-top:auto;position:sticky;bottom:0;/);
});

test('铸造台面固定高度，台面内滚动', () => {
  assert.match(css, /\.craft-bench-stage\{height:680px;align-items:stretch\}/);
  assert.match(css, /\.craft-bench-body\{min-height:0;height:100%;overflow-y:auto\}/);
});
