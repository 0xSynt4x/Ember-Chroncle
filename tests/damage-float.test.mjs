import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, advanceGame} from '../src/core/engine.mjs';

// 战斗飘字按 tick 聚合全部实际扣血：直击（含重复命中/怪群扩散/
// 终结/触发）+ 持续 + 召唤，须与敌人 direct/dot/cull 记录增量相等。
// 此前只显示最后一击 lastHit，持续伤害不飘字，数字对不上血条。
test('飘字聚合等于本 tick 实际结算（含持续与暴击）', () => {
  const s = createGame('shadow', 7);
  s.running = true;
  let checked = 0, dotTicks = 0, critTicks = 0, poisonTicks = 0;
  for (let i = 0; i < 400; i++) {
    const e = s.enemy;
    const before = e ? {
      direct: e.directDamage || 0, dot: e.dotDamage || 0,
      cull: e.cullDamage || 0,
    } : null;
    advanceGame(s, .25);
    const f = s.damageFloat;
    if (!e || s.enemy !== e || !f || f.at !== s.elapsed) continue;
    const recorded = (e.directDamage - before.direct)
      + (e.dotDamage - before.dot) + (e.cullDamage - before.cull);
    const shown = f.direct + f.dot + f.ally;
    assert.ok(Math.abs(recorded - shown) < 1e-6,
      `tick ${i} 记录 ${recorded} 飘字 ${shown}`);
    assert.ok(f.critDirect <= f.direct + 1e-9, '暴击部分不超直击总额');
    const dotParts = Object.values(f.dotParts || {}).reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(dotParts - f.dot) < 1e-6, '持续分项合计等于持续总额');
    checked++;
    if (f.dot > 0) dotTicks++;
    if ((f.dotParts?.poison || 0) > 0) poisonTicks++;
    if (f.critDirect > 0) critTicks++;
  }
  assert.ok(checked > 100, `核对 tick 数 ${checked}`);
  assert.ok(dotTicks > 0, '持续伤害有飘字聚合');
  assert.ok(critTicks > 0, '暴击有标记聚合');
  assert.ok(poisonTicks > 0, '毒持续单独聚合');
});

test('持续飘字分色小两号、召唤蓝字', async () => {
  const {readFile} = await import('node:fs/promises');
  const css = await readFile(new URL('../src/styles.css', import.meta.url), 'utf8');
  const stage = await readFile(new URL('../src/game/stage.mjs', import.meta.url), 'utf8');
  assert.match(css, /\.dot-chaos\{color:#c77dff\}/);
  assert.match(css, /\.dot-fire\{color:#ff8a3c\}/);
  assert.match(css, /\.dot-poison\{color:#69e58a\}/);
  assert.match(css, /\.dot-num\{font-size:clamp\(15px,2\.2cqw,28px\)/);
  assert.match(css, /\.ally-damage-num\{color:#6db9ff\}/);
  assert.match(stage, /混沌持续/);
  assert.match(stage, /火焰持续/);
  assert.match(stage, /毒持续/);
});
