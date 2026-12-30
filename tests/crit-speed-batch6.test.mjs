// Batch 6 (crit/speed): crit confirmation roll (panel + real),
// crit multiplier floor 100%, no increased attack-speed cap, no
// panel interval 0.25 floor, Faster Attacks/Casting increased
// joining the pool, Blitz/Challenger more speed.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, getStats, advanceGame} from '../src/core/engine.mjs';
import {TREE_NODES, SKILLS} from '../src/core/data.mjs';
import {supportBonuses} from '../src/core/systems.mjs';
import {newAscSys, ascSystemStats} from '../src/game/ascendancy-systems.mjs';
import {linkSupports, setGemInstanceProgress} from './support-fixtures.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

// Temporarily turn one allocated tree node into the given stats.
function withNodeStats(stats, fn) {
  const node = TREE_NODES.find(n => n.kind === 'small') || TREE_NODES[10];
  const saved = node.stats;
  node.stats = stats;
  try { return fn(node.id); } finally { node.stats = saved; }
}
function arena(classId = 'warrior', zoneId = 137) {
  const s = createGame(classId, 7);
  s.level = 100; s.zoneId = zoneId; equipGemAttributes(s);
  s.running = true; s.autoFlask = false;
  s.enemy = {name: '靶', hp: 1e12, maxHp: 1e12, damage: 0, interval: 1e6,
    isBoss: false, actions: 0, ailments: [], chill: 0, chillTime: 0,
    shock: 0, shockTime: 0, stun: 0};
  s.playerHp = getStats(s).maxHp;
  return s;
}

test('panel effective crit chance = crit chance x hit chance for attacks, raw for spells', () => {
  const atk = getStats(arena('warrior'));
  assert.ok(atk.hitChance < 1, `hitChance ${atk.hitChance}`);
  near(atk.effectiveCritChance, atk.critChance * atk.hitChance);
  const spell = getStats(arena('witch'));
  near(spell.effectiveCritChance, spell.critChance);
});

test('real attack crits pass a confirmation roll: landed-hit crit share tracks hit chance', () => {
  withNodeStats({critChancePct: 40}, id => {
    const s = arena('warrior');
    s.allocated.push(id);
    const stats = getStats(s);
    near(stats.critChance, 1); // raw crit capped at 100%
    assert.ok(stats.hitChance > .4 && stats.hitChance < .85, `hit ${stats.hitChance}`);
    const main = Object.values(s.gemInstances)
      .find(g => g.definitionId === s.skillId);
    let landed = 0, crits = 0;
    for (let i = 0; i < 400 && landed < 220; i++) {
      s.seed = 1000 + i * 7919;
      s.mana = stats.manaCap;
      gemRuntimeFor(s, main.id).actionTimer = stats.interval;
      const hp = s.enemy.hp;
      advanceGame(s, .25);
      if (s.enemy.hp < hp) { landed++; if (s.lastHit?.crit) crits++; }
    }
    assert.ok(landed >= 150, `landed ${landed}`);
    const share = crits / landed;
    // Without confirmation every landed hit would crit (share 1);
    // with it the share tracks hitChance (~0.52).
    assert.ok(Math.abs(share - stats.hitChance) < .12,
      `crit share ${share} vs hitChance ${stats.hitChance}`);
  });
});

test('crit multiplier floor is 100%, not 150%', () => {
  withNodeStats({critMulti: -.8}, id => {
    const s = arena('warrior', 0);
    s.allocated.push(id);
    near(getStats(s).critMulti, 1); // 1.5 - .8 = .7 -> floored to 1
  });
  withNodeStats({critMulti: -.2}, id => {
    const s = arena('warrior', 0);
    s.allocated.push(id);
    near(getStats(s).critMulti, 1.3); // below 150% is allowed now
  });
});

test('no increased attack-speed cap and no panel interval 0.25 floor', () => {
  withNodeStats({attackSpeed: 3}, id => {
    const s = arena('warrior', 0);
    s.allocated.push(id);
    const stats = getStats(s);
    assert.ok(stats.attackSpeed > 1.5, `attackSpeed ${stats.attackSpeed}`);
    assert.ok(stats.interval < .25, `interval ${stats.interval}`);
    // Panel DPS divides by the real interval, not max(.25, interval).
    const skill = SKILLS.find(k => k.id === s.skillId);
    const expected = stats.typedDamage * stats.skillMultiplier * skill.power
      * (1 + (stats.enemyDamageTakenPct || 0)) * (1 + stats.hitDoubleChance)
      * (1 + stats.effectiveCritChance * (stats.critMulti - 1))
      * stats.enemyMitigationFactor * stats.frenzyMoreFactor
      / stats.panelInterval * stats.hitChance;
    assert.ok(Math.abs(stats.dps / expected - 1) < .05,
      `dps ${stats.dps} vs ${expected}`);
  });
});

test('Faster Attacks / Faster Casting increased speed joins the pool', () => {
  const s = arena('warrior', 0);
  const before = getStats(s).attackSpeed;
  linkSupports(s, ['haste']);
  setGemInstanceProgress(s, 'haste', {level: 20, xp: 0});
  near(supportBonuses(s).attackSpeed, .44);
  near(getStats(s).attackSpeed - before, .44);

  const w = arena('witch', 0);
  const castBefore = getStats(w).castSpeed;
  linkSupports(w, ['faster-casting']);
  setGemInstanceProgress(w, 'faster-casting', {level: 20, xp: 0});
  near(supportBonuses(w).castSpeed, .39);
  near(getStats(w).castSpeed - castBefore, .39);
});

test('Blitz and Challenger are more speed, not increased', () => {
  const state = () => ({elapsed: 0, level: 80, recent: {}, flasks: [],
    ascSys: newAscSys(), enemy: null, allies: {units: [], corpses: 0},
    deployments: {instances: []}, charges: {enabled: true,
      stacks: {power: [], frenzy: [], endurance: []},
      cap: {power: 3, frenzy: 3, endurance: 3}}});
  const b = state();
  b.ascSys.blitz = 10; b.ascSys.blitzUntil = 10;
  const blitz = ascSystemStats(b, {blitzMax: 20,
    attackSpeedMorePerBlitzPct: .02, critChanceReducedPerBlitzPct: .1});
  near(blitz.attackSpeedMorePct, .2); // 10 charges x 2% more, one source
  assert.equal(blitz.attackSpeed, undefined);
  near(blitz.critChancePct, -1);

  const c = state();
  c.ascSys.challenger = 4; c.ascSys.challengerUntil = 10;
  const challenger = ascSystemStats(c, {challengerMax: 10,
    speedMorePerChallengerPct: .05});
  near(challenger.attackSpeedMorePct, .2);
  near(challenger.movementSpeedMorePct, .2);
  assert.equal(challenger.attackSpeed, undefined);
  assert.equal(challenger.movementSpeed, undefined);
});
