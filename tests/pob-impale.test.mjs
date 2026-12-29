import test from 'node:test';
import assert from 'node:assert/strict';
import {ageImpaleWither, impaleHit, impaleStats} from '../src/skills/marks.mjs';
import {impaleText, impaleView} from '../src/ui/impale-view.mjs';
import {strike} from '../src/combat/defense.mjs';
import {advanceGame, claimOffline, createGame, deserializeGame, getStats, perform, serializeGame} from '../src/core/engine.mjs';
import {grantMechanicTalent} from './mechanic-sources.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';

const physical = {damageParts:{physical:100}};
const succeed = () => 0;
const noRoll = () => assert.fail('本次命中不应尝试施加穿刺');
function actionTimer(state,value){
  const active=equippedGemGroups(state).flatMap(group=>group.active).find(member=>member.instance);
  assert.ok(active,'an active gem instance is required');
  gemRuntimeFor(state,active.instance.id).actionTimer=value;
}
const near = (value, expected) => assert.ok(Math.abs(value - expected) < 1e-7, `${value} != ${expected}`);

test('穿刺只记录触发命中的物理分量，各层独立保留伤害、次数和时间', () => {
  const s = {enemy:{}};
  const mixed = {damageParts:{physical:30, cold:70}, impaleChance:1, impaleEffect:.5, impaleExtraHits:1, impaleDurationPct:.5, dotPct:2};
  assert.equal(impaleHit(s, 200, mixed, succeed), 0);
  const [first] = s.enemy.impales;
  near(first.damage, 9);
  assert.equal(first.remaining, 12);
  assert.equal(first.hits, 6);
  ageImpaleWither(s.enemy, 1);
  assert.equal(impaleHit(s, 100, {...mixed, damageParts:{fire:100}}, noRoll), 0);
  assert.equal(impaleHit(s, 0, mixed, noRoll), 0);
  assert.equal(first.hits, 6);
  near(impaleHit(s, 100, {...physical, impaleChance:1}, succeed), 9);
  assert.deepEqual(s.enemy.impales.map(({remaining,hits}) => [remaining,hits]), [[11,5],[8,5]]);
  near(impaleHit(s, 50, physical, noRoll), 19);
  ageImpaleWither(s.enemy, 8);
  assert.deepEqual(s.enemy.impales, [first]);
  for (let i = 0; i < 4; i++) near(impaleHit(s, 50, physical, noRoll), 9);
  assert.equal(impaleHit(s, 50, physical, noRoll), 0);
});

test('鱼叉手只增强命中前未穿刺目标上的新层，旧层耗尽也不改变判定', () => {
  const stats = {...physical, impaleChance:1, impaleEffectNonImpaled:.3};
  const clean = {enemy:{}};
  assert.equal(impaleHit(clean, 100, stats, succeed), 0);
  near(clean.enemy.impales[0].damage, 13);

  const alreadyImpaled = {enemy:{impales:[{damage:4,hits:2,remaining:8}]}};
  assert.equal(impaleHit(alreadyImpaled, 100, stats, succeed), 4);
  assert.deepEqual(alreadyImpaled.enemy.impales.map(layer => [layer.damage,layer.hits]), [[4,1],[10,5]]);

  const exhaustedByHit = {enemy:{impales:[{damage:7,hits:1,remaining:8}]}};
  const oldLayer = exhaustedByHit.enemy.impales[0];
  assert.equal(impaleHit(exhaustedByHit, 100, stats, succeed), 7);
  assert.equal(oldLayer.damage, 7);
  assert.deepEqual(exhaustedByHit.enemy.impales.map(layer => layer.damage), [10]);

  const failed = {enemy:{}};
  assert.equal(impaleHit(failed, 100, {...stats,impaleChance:.2}, () => .2), 0);
  assert.equal(failed.enemy.impales, undefined);
});

test('鱼叉手穿刺层读档后由离线战斗按储存伤害反射', () => {
  const s = encounter();
  const storedStats = {...physical, impaleChance:1, impaleEffectNonImpaled:.3};
  assert.equal(impaleHit(s, 100, storedStats, succeed), 0);
  const restored = deserializeGame(serializeGame(s));
  assert.equal(restored.enemy.impales[0].damage, 13);

  const stats = getStats(restored);
  const expected = strike(restored, restored.enemy, 13, {physical:1}, undefined, stats);
  actionTimer(restored,stats.interval);
  restored.mana = stats.manaCap;
  const online = structuredClone(restored);
  const offline = structuredClone(restored);
  const control = structuredClone(restored);
  control.enemy.impales = [];
  advanceGame(online, .25);
  claimOffline(offline, .25);
  advanceGame(control, .25);

  assert.deepEqual(offline.enemy, online.enemy);
  assert.deepEqual(online.enemy.impales.map(layer => [layer.damage,layer.hits]), [[13,4]]);
  near(online.enemy.directDamage - control.enemy.directDamage, expected);
});

test('穿刺几率只来自构筑且至多 100%', () => {
  const s = {enemy:{isBoss:true}};
  const stats = {...physical, impaleChance:.7};
  assert.equal(impaleStats(s, {impaleChance:.9}).chance, .9);
  assert.equal(impaleStats(s, {impaleChance:1.5}).chance, 1);
  impaleHit(s, 100, stats, () => .71);
  assert.equal(s.enemy.impales, undefined);
  impaleHit(s, 100, stats, () => .69);
  assert.equal(s.enemy.impales.length, 1);
  assert.equal(impaleHit(s, 100, stats, () => .1), 10);
  assert.equal(s.enemy.impales.length, 2);
  assert.match(impaleText(s, stats), /穿刺/);
});

test('穿刺者一次施加五层（额外4次），四秒内可以触发已有层，次数耗尽后仍受限制', () => {
  const s = {enemy:{isBoss:true}};
  const stats = {...physical, impaleChance:1, theImpaler:1};
  assert.equal(impaleHit(s, 100, stats, succeed), 0);
  assert.equal(s.enemy.impales.length, 5);
  assert.equal(s.enemy.impaleLock, 4);
  assert.match(impaleText(s, stats), /5 层剩余 5 次.*8\.0 秒.*4\.0 秒后可再次穿刺/);
  assert.match(impaleView(s, stats), /几率 100%.*每层存 10% 物理 · 8 秒内 5 次命中附加 · 穿刺者 5 层\/次，间隔 4 秒/);
  for (let i = 0; i < 5; i++) assert.equal(impaleHit(s, 100, stats, noRoll), 50);
  assert.deepEqual(s.enemy.impales, []);
  ageImpaleWither(s.enemy, 3.75);
  assert.equal(impaleHit(s, 100, stats, noRoll), 0);
  ageImpaleWither(s.enemy, .25);
  assert.equal(impaleHit(s, 100, stats, succeed), 0);
  assert.equal(s.enemy.impales.length, 5);
});

function encounter() {
  const s = createGame('duelist', 21);
  s.level = 80;
  s.running = true;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp:1e6, maxHp:1e6, interval:10});
  return s;
}

test('实际物理命中按敌方减伤结算五层存伤，只增加直击伤害', () => {
  const s = encounter();
  s.zoneId = 6;
  s.enemy.monsterMods = ['steel-infused'];
  const stats = getStats(s);
  impaleHit(s, 100, {...physical, impaleChance:1, theImpaler:1}, succeed);
  const expected = strike(s, s.enemy, 50, {physical:1}, undefined, stats);
  assert.ok(expected > 0 && expected < 60);
  const control = structuredClone(s);
  control.enemy.impales = [];
  for (let attempts = 0; s.enemy.impales[0].hits === 5 && attempts < 5; attempts++) {
    for (const state of [s, control]) {
      actionTimer(state,stats.interval);
      state.mana = stats.manaCap;
      advanceGame(state, .25);
    }
  }
  assert.ok(s.enemy.impales.every(layer => layer.hits === 4));
  near(control.enemy.hp - s.enemy.hp, expected);
  near(s.enemy.directDamage - control.enemy.directDamage, expected);
  assert.equal(s.enemy.dotDamage, control.enemy.dotDamage);
});

test('读档验证每层穿刺的剩余次数、伤害、持续时间与冷却', () => {
  const s = encounter();
  impaleHit(s, 100, {...physical, impaleChance:1, theImpaler:1}, succeed);
  const reload = state => deserializeGame(serializeGame(state));
  assert.deepEqual(reload(s).enemy.impales, s.enemy.impales);
  for (const patch of [{hits:0}, {hits:1.5}, {hits:12}, {damage:-1}, {damage:NaN}, {remaining:0}, {remaining:12.25}]) {
    const bad = structuredClone(s);
    Object.assign(bad.enemy.impales[0], patch);
    assert.throws(() => reload(bad), /穿刺/);
  }
  for (const patch of [{impaleLock:-1}, {impaleLock:4.25}, {impales:{}}, {impales:Array(56).fill(s.enemy.impales[0])}]) {
    const bad = structuredClone(s);
    Object.assign(bad.enemy, patch);
    assert.throws(() => reload(bad), /穿刺/);
  }
});

test('穿刺者实战读档和离线战斗使用同一时钟，暂停冻结计时，无命中时只消耗时间', () => {
  const s = encounter();
  grantMechanicTalent(s, 'theImpaler');
  assert.ok(perform(s, 'allocate-path', {nodeId:'pob-60529'}).ok);
  const stats = getStats(s);
  assert.equal(stats.theImpaler, 1);
  assert.ok(stats.impaleChance > 0, 'talent route supplies impale chance');
  const view = impaleView(s, stats);
  assert.match(view, /穿刺 · 几率/);
  for (let attempts = 0; !s.enemy.impales?.length && attempts < 80; attempts++) {
    actionTimer(s,stats.interval);
    s.mana = stats.manaCap;
    advanceGame(s, .25);
  }
  assert.equal(s.enemy.impales?.length, 5);
  assert.equal(s.enemy.impaleLock, 4);
  s.running = false;
  const before = structuredClone(s.enemy.impales);
  advanceGame(s, 1);
  claimOffline(s, 1);
  assert.deepEqual(s.enemy.impales, before);
  assert.equal(s.enemy.impaleLock, 4);
  s.enemy.ailments = [];
  actionTimer(s,0);
  s.running = true;
  const offline = deserializeGame(serializeGame(s));
  const hp = s.enemy.hp;
  advanceGame(s, .5);
  claimOffline(offline, .5);
  assert.equal(s.enemy.hp, hp);
  assert.equal(s.enemy.impaleLock, 3.5);
  assert.equal(s.enemy.impales[0].remaining, before[0].remaining - .5);
  assert.deepEqual(offline.enemy.impales, s.enemy.impales);
  advanceGame(s, 3);
  claimOffline(offline, 3);
  assert.ok(s.enemy.hp < hp);
  assert.equal(offline.enemy.hp, s.enemy.hp);
  assert.deepEqual(offline.enemy.impales, s.enemy.impales);
  assert.equal(offline.enemy.impaleLock, s.enemy.impaleLock);
});
