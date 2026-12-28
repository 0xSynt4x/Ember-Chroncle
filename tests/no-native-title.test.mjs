// 全界面只用自定义悬浮框（用户反馈 2026-12-28：技能两个悬浮）。
// 原生 title 属性会与自定义卡叠加，src 里一律不许再出现；
// 有信息量的提示走 data-tip 自定义文本悬浮，技能/装备/通货走统一卡。
import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';

function sources(dir) {
  return readdirSync(dir, {withFileTypes: true}).flatMap(entry =>
    entry.isDirectory() ? sources(join(dir, entry.name))
      : /\.(mjs|html)$/.test(entry.name) ? [join(dir, entry.name)] : []);
}

test('no native title attribute anywhere in src (document title excepted)', () => {
  const offenders = [];
  for (const file of sources('src')) {
    const text = readFileSync(file, 'utf8');
    if (/\stitle\s*=\s*[\"'`]/.test(text) || /\.title\s*=/.test(text)
      || /setAttribute\(\s*['"]title['"]/.test(text)) offenders.push(file);
    if (!file.endsWith('index.html') && /<title[\s>]/.test(text)) offenders.push(file);
  }
  assert.deepEqual(offenders, []);
});

test('custom hover system serves data-tip and gem instances, never pinned', () => {
  const app = readFileSync('src/app.mjs', 'utf8');
  assert.match(app, /\[data-tip\]/);
  assert.match(app, /gemInstanceTip\(state,el\.dataset\.gemInstance/);
  const hover = readFileSync('src/ui/equipment-hover.mjs', 'utf8');
  assert.match(hover, /pointerout/);
  const css = readFileSync('src/styles.css', 'utf8');
  assert.match(css, /\.equipment-tooltip\{[^}]*pointer-events:none/);
});
