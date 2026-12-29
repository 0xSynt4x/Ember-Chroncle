import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FLASK_BASES} from '../src/items/flasks.mjs';
import {TINCTURE_BASES} from '../src/items/tinctures.mjs';

// 紫色判定：蓝>红>绿（紫/紫罗兰色相）
const isPurple = hex => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  return b > r && r > g;
};

test('药剂/酊剂液体无紫色，原紫色基底改白色', () => {
  for (const base of [...FLASK_BASES, ...TINCTURE_BASES]) {
    assert.ok(!isPurple(base.color), `${base.name} 仍是紫色 ${base.color}`);
  }
  for (const id of ['hybrid-small', 'amethyst']) {
    assert.equal(FLASK_BASES.find(b => b.id === id).color, '#f0f0f0');
  }
  assert.equal(TINCTURE_BASES.find(b => b.id === 'sporebloom').color, '#f0f0f0');
});

test('稀有度颜色：普通白、魔法蓝、稀有黄', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.flask-bottle\.normal \.flask-body\{border-color:#e8e8e8\}/);
  assert.match(css, /\.flask-bottle\.magic \.flask-body\{border-color:#7d9bf0\}/);
  assert.match(css, /--rare:#ffd21f/); // 稀有黄定版，与传奇橙红拉开
  assert.match(css, /\.flask-bottle\.rare \.flask-body\{border-color:var\(--rare\)\}/);
  assert.match(css, /\.flask-tip\.normal strong\{color:#f0f0f0\}/);
  assert.match(css, /\.flask-tip\.magic strong\{color:#8fb0ff\}/);
  assert.match(css, /\.flask-tip\.rare strong\{color:var\(--rare\)\}/);
  assert.match(css, /\.flask-slot\.rare\{border-color:var\(--rare\)\}/);
});
