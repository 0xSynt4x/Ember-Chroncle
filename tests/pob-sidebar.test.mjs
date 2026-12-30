import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGame, generateItem, getStats, perform, survivalReport } from '../src/core/engine.mjs';
import { createGemInstance } from '../src/skills/gem-instances.mjs';
import { createSocketLayout } from '../src/items/socket-layout.mjs';
import { equipGemAttributes } from './gem-attribute-fixtures.mjs';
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
  assert.ok(html.includes(Math.round(stats.combinedDps).toLocaleString('zh-CN')), '总 DPS 与 getStats 一致');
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

function equipSkill(skillId, supports = []) {
  const s = createGame('witch', 8841); s.level = 100;
  const weaponType = skillId === 'viper' ? 'dagger' : skillId === 'cleave' ? 'axe' : 'wand';
  s.equipment.weapon = generateItem(s, 1, 'normal', 'weapon', weaponType);
  equipGemAttributes(s);
  const item = s.equipment.weapon;
  item.sockets = createSocketLayout(Array(supports.length + 1).fill('白'),
    [Array.from({ length: supports.length + 1 }, (_, i) => i)]);
  for (const [index, id] of [skillId, ...supports].entries()) {
    const instance = createGemInstance(s, id, { level: 20 });
    assert.ok(perform(s, 'gem-socket', { slot: 'weapon', index, id: instance.id }).ok, id);
  }
  return s;
}

test('持续 DPS 全口径：中毒/点燃/流血/原生持续都进总 DPS', () => {
  // 毒蛇打击：60% 中毒几率、4 秒持续，稳态层数叠出持续 DPS
  const viper = getStats(createGame('shadow', 42));
  assert.ok(viper.dotDpsParts.poison > 0, '毒蛇打击中毒持续 > 0');
  assert.ok(viper.dotDps > 0 && viper.combinedDps > viper.dps, '总 DPS 含持续');
  assert.ok(Math.abs(viper.combinedDps - viper.dps - viper.dotDps) < 0.01, '总 = 直击 + 持续');
  // 火球术：点燃进持续
  const fireball = getStats(createGame('witch', 42));
  assert.ok(fireball.dotDpsParts.ignite > 0, '点燃持续 > 0');
  // 流血辅助横扫：流血进持续
  const bleed = getStats(equipSkill('cleave', ['bleed-support']));
  assert.ok(bleed.dotDpsParts.bleed > 0, '流血持续 > 0');
  // 灵体撕裂：技能原生持续进持续
  const soul = getStats(equipSkill('soul-drain'));
  assert.ok(soul.dotDpsParts.native > 0, '灵体撕裂原生持续 > 0');
  assert.ok(soul.combinedDps > soul.dps, '灵体撕裂总 DPS 含持续');
  // 无异常几率的横扫：持续为 0，总 = 直击
  const plain = getStats(createGame('duelist', 42));
  assert.equal(plain.dotDps, 0);
  assert.equal(plain.combinedDps, plain.dps);
  // 状态栏三行与分项悬停
  const s = createGame('shadow', 42), stats = getStats(s);
  const html = pobSidebarView({ stats, survival: survivalReport(s, stats), skill: skillFor(s), skillLevel: 1, esc });
  for (const label of ['直击 DPS', '持续 DPS', '总 DPS']) assert.ok(html.includes(label), label);
  assert.ok(html.includes('中毒'), '悬停构成含中毒分项');
});

test('持续 DPS 有才显示、没有不显示（照 PoB 条件显示）', () => {
  const plainState = createGame('duelist', 42), plain = getStats(plainState);
  assert.equal(plain.dotDps, 0);
  const plainHtml = pobSidebarView({ stats: plain, survival: survivalReport(plainState, plain), skill: skillFor(plainState), skillLevel: 1, esc });
  assert.ok(!plainHtml.includes('持续 DPS'), '无持续不显示持续行');
  assert.ok(plainHtml.includes('总 DPS'), '总 DPS 照常显示');
  const viperState = createGame('shadow', 42), viper = getStats(viperState);
  const viperHtml = pobSidebarView({ stats: viper, survival: survivalReport(viperState, viper), skill: skillFor(viperState), skillLevel: 1, esc });
  assert.ok(viperHtml.includes('持续 DPS'), '有持续显示持续行');
});
