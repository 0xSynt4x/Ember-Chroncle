import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGame, getStats, survivalReport } from '../src/core/engine.mjs';
import { skillFor } from '../src/skills/skill-data.mjs';
import { pobSidebarView } from '../src/ui/pob-sidebar-view.mjs';
import { wardrobe } from '../src/items/wardrobe.mjs';

const esc = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const icon = () => '<svg></svg>';

test('PoB 状态栏数值取 getStats/survivalReport 同一份结算', () => {
  const s = createGame('ranger', 42), stats = getStats(s), survival = survivalReport(s, stats);
  const html = pobSidebarView({ stats, survival, skill: skillFor(s), skillLevel: 1, esc });
  for (const label of ['主技能', '平均单次伤害', '总 DPS', '力量', '最大生命', '有效生命池', '物理最大承伤', '火焰抗性', '移动速度'])
    assert.ok(html.includes(label), label);
  assert.ok(html.includes(Math.round(stats.dps).toLocaleString('zh-CN')), 'DPS 与 getStats 一致');
  assert.ok(html.includes(Math.round(stats.maxHp).toLocaleString('zh-CN')), '最大生命一致');
  assert.ok(html.includes(Math.round(survival.ehp).toLocaleString('zh-CN')), '有效生命池一致');
  assert.ok(!/title=/.test(html), '无原生 title');
});

test('行囊页最左侧常驻、铸造商店不带', () => {
  const app = readFileSync(new URL('../src/app.mjs', import.meta.url), 'utf8');
  assert.match(app, /pobSidebarView\(\{stats,survival:survivalReport\(state,stats\)/);
  const s = createGame('ranger', 7);
  const f = { rarity: 'all', slot: 'all', query: '', bagPage: 1, stashPage: 1 };
  const withBar = wardrobe(s, f, [], { esc, icon, slotIcon: icon, leftHtml: '<aside class="pob-sidebar"></aside>', rightHtml: '<div></div>' });
  assert.ok(withBar.indexOf('pob-sidebar') < withBar.indexOf('poe-left-column'), '状态栏在纸娃娃左侧');
  assert.ok(withBar.includes('has-pob-sidebar'));
  const without = wardrobe(s, f, [], { esc, icon, slotIcon: icon, hideStash: true });
  assert.ok(!without.includes('pob-sidebar'), '无 leftHtml 不渲染');
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.poe-inventory\.has-pob-sidebar\{grid-template-columns:auto auto auto\}/);
  assert.match(css, /\.pob-sidebar\{width:196px/);
});
