import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('开始页存档删除：先确认、取消默认聚焦，删除按钮不与箭头重叠', () => {
  const app = readFileSync(new URL('../src/app.mjs', import.meta.url), 'utf8');
  // 点删除只开确认弹窗，不直接删
  assert.match(app, /dataset\.action==='delete-character'\)\{[^}]*openModal\('删除存档？'/s);
  assert.match(app, /data-action="close-modal" autofocus>取消<\/button><button class="btn primary" data-action="confirm-delete-character"/);
  // 确认后才真删
  assert.match(app, /dataset\.action==='confirm-delete-character'\)\{\s*try\{refreshRoster\(\);if\(!characterStore\)throw Error\(saveWarning\);characterStore\.remove\(entry\.dataset\.id\)/);
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  // 无层高优先级留位规则（@layer views 的同名规则被无层 .panel 压掉）
  assert.match(css, /\.roster-page \.roster-entry>\.roster-card\{padding-inline-end:72px\}/);
});
