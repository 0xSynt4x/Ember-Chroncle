// 循环优化第 1 批：公用模块等价性 + 过期清理 + 珠宝真实图标接线。
import test from 'node:test';
import assert from 'node:assert/strict';
import {escHtml, clamp, round3, percentText, pctValue, capitalize,
  isRecord, freezeDeep, drawUnit, failResult, formatNumber2,
  RARITY_NAMES, DAMAGE_TYPE_NAMES, affixLabelFrom} from '../src/core/util.mjs';
import {findUniqueLines, hasUniqueLine, rolledUniqueValue,
  sumRolledUnique} from '../src/combat/unique-lines.mjs';
import {pctEffect, gemSourceValue} from '../src/skills/gem-source.mjs';
import {tickRecoup} from '../src/combat/recoup.mjs';
import {tickDelayedLifeLoss} from '../src/combat/survival.mjs';
import {jewelIcon} from '../src/ui/poe-icon.mjs';
import {POB_UNIQUES} from '../src/items/pob-uniques.mjs';

test('util: esc/clamp/round/percent/pct/capitalize/isRecord/fail/format', () => {
  assert.equal(escHtml(`<a href="x">'&`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;');
  assert.equal(escHtml(null), '');
  assert.equal(escHtml(undefined), '');
  assert.equal(clamp(5, 0, 3), 3);
  assert.equal(clamp(-1, 0, 3), 0);
  assert.equal(round3(1.23456), 1.235);
  assert.equal(percentText(0.123), '12.3%');
  assert.equal(percentText(1), '100%');
  assert.equal(pctValue('12'), 0.12);
  assert.equal(capitalize('fire'), 'Fire');
  assert.equal(isRecord({}), true);
  assert.equal(isRecord([]), false);
  assert.equal(isRecord(null), false);
  assert.deepEqual(failResult('不行'), {ok: false, message: '不行'});
  assert.equal(formatNumber2(1234.567), '1,234.57');
  assert.equal(RARITY_NAMES.unique, '传奇');
  assert.equal(DAMAGE_TYPE_NAMES.chaos, '混沌');
  assert.equal(affixLabelFrom([{id: 'a', label: v => `+${v}`}], {id: 'a', value: 3, stat: 'x'}), '+3');
  assert.equal(affixLabelFrom([], {id: 'a', value: 3, stat: 'x'}), 'x');
});

test('util: freezeDeep 深冻结，drawUnit 拒绝越界 rng', () => {
  const frozen = freezeDeep({a: [{b: 1}]});
  assert.equal(Object.isFrozen(frozen), true);
  assert.equal(Object.isFrozen(frozen.a[0]), true);
  assert.equal(drawUnit(() => 0.5), 0.5);
  assert.throws(() => drawUnit(() => 1), RangeError);
  assert.throws(() => drawUnit(() => -0.1), RangeError);
  assert.throws(() => drawUnit(() => NaN), RangeError);
});

test('unique-lines: 扫描已装备传奇词条，rolled 取掷值/中点', () => {
  const def = POB_UNIQUES.find(d => d.lines?.length);
  const s = {equipment: {weapon: {uniqueId: def.id, uniqueValues: []}}};
  const all = findUniqueLines(s, /./);
  assert.equal(all.length, def.lines.length);
  assert.equal(all[0].slot, 'weapon');
  assert.equal(all[0].def, def);
  assert.equal(hasUniqueLine(s, /./), true);
  assert.equal(hasUniqueLine(s, /绝不存在的词条xyz/), false);
  assert.equal(rolledUniqueValue({values: [7], match: [null, '1-9']}), 7);
  assert.equal(rolledUniqueValue({values: [], match: [null, '2-8']}), 5);
  assert.equal(rolledUniqueValue({values: [], match: [null, '4']}), 4);
  assert.equal(typeof sumRolledUnique(s, /([\d.]+)/), 'number');
});

test('gem-source: pct 元组与源行读取', () => {
  assert.deepEqual(pctEffect('a', 'b'), ['a', 'row', 'b', 0.01]);
  assert.deepEqual(pctEffect('a', 'b', 'const'), ['a', 'const', 'b', 0.01]);
  assert.equal(gemSourceValue('不存在的宝石', 'x', 'row', 1), null);
});

test('recoup/延后掉血：同 tick 多项过期全部清掉，不永续', () => {
  const caps = {maxHp: 1000, manaCap: 600, barrierMax: 300};
  const s = {playerHp: 100, mana: 0, barrier: 0,
    recoup: [{ticks: 1, life: 4, mana: 0, es: 0},
             {ticks: 1, life: 8, mana: 0, es: 0}]};
  tickRecoup(s, caps, .25);
  assert.deepEqual(s.recoup, []);
  tickRecoup(s, caps, .25);
  assert.equal(s.playerHp, 103); // (4+8)*.25，只结算一帧
  const d = {playerHp: 100, elapsed: 0,
    delayedLifeLoss: [{ticks: 1, perTick: 3}, {ticks: 1, perTick: 5}]};
  tickDelayedLifeLoss(d);
  assert.deepEqual(d.delayedLifeLoss, []);
  assert.equal(d.playerHp, 92);
  tickDelayedLifeLoss(d);
  assert.equal(d.playerHp, 92);
});

test('jewelIcon: 传奇珠宝真实图标，非传奇/未知为空', () => {
  assert.match(jewelIcon('amanamus-gaze'), /poe-icon-jewel/);
  assert.equal(jewelIcon(undefined), '');
  assert.equal(jewelIcon('不存在'), '');
});
