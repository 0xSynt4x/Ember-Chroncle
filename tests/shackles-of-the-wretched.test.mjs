// Shackles of the Wretched 整件实现（用户定版 2026-12-27）：
// 诅咒反射（手套插槽、亵渎不反射、触发联动）、异常免疫窗口、
// 死亡给盟友狂怒球（玩家穿待发复苏发放 / 守护穿死亡双向发放）。
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, generateItem, getStats, advanceGame, perform}
  from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {POB_UNIQUES} from '../src/items/pob-uniques.mjs';
import {applyCurseGems} from '../src/skills/curse-gems.mjs';
import {playerCurseCount} from '../src/combat/unique-systems.mjs';
import {grantAllyFrenzyCharges, allyFrenzyCount, woundAlly}
  from '../src/combat/allies.mjs';
import {inflictPlayerAilment, newPlayerAilments}
  from '../src/combat/player-ailments.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const def = POB_UNIQUES.find(d => d.english === 'Shackles of the Wretched');
function game() {
  const s = createGame('witch', 42);
  s.level = 90; s.running = true; equipGemAttributes(s);
  const gloves = generateItem(s, 100, 'unique', undefined, undefined, def.id);
  gloves.sockets = createSocketLayout(['白', '白', '白', '白'], [[0, 1, 2, 3]]);
  s.equipment.gloves = gloves;
  return s;
}
function socket(s, slot, skillId, index = 0) {
  const instance = createGemInstance(s, skillId, {level: 20});
  const result = perform(s, 'gem-socket', {slot, index, id: instance.id});
  assert.ok(result.ok, result.message);
}
function encounter(s) {
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp: 1e7, maxHp: 1e7, interval: 10, monsterMods: []});
  s.mana = getStats(s).manaCap;
  delete s.enemy.curseGems;
}

test('诅咒反射：手套插槽时空锁链反射到自己，等级数值生效', () => {
  const s = game();
  socket(s, 'gloves', 'mechanic-curse-chains');
  encounter(s);
  const stats = getStats(s);
  assert.equal(stats.hexReflectedToYou, 1);
  applyCurseGems(s, stats, 'tick');
  assert.ok(s.enemy.curseGems['mechanic-curse-chains'], '敌人也被诅咒');
  assert.equal(playerCurseCount(s), 1, '自己也被反射诅咒');
  const entry = s.uniqueSystems.playerCurses['mechanic-curse-chains'];
  assert.equal(entry.level, 20);
  // 时空锁链 20 级行动速度 -29%（等级行数值，非 1 级）。
  const after = getStats(s);
  assert.ok(after.actionSpeedPct <= -.29,
    `时空锁链自咒行动速度 ${after.actionSpeedPct}`);
});

test('诅咒反射：非手套插槽不反射，亵渎光环不反射', () => {
  const s = game();
  if (!s.equipment.body) s.equipment.body = generateItem(s, 1, 'normal', 'body');
  s.equipment.body.sockets = createSocketLayout(['白', '白'], [[0, 1]]);
  socket(s, 'body', 'mechanic-curse-chains');
  encounter(s);
  applyCurseGems(s, getStats(s), 'tick');
  assert.equal(playerCurseCount(s), 0, '身体插槽的诅咒不反射');

  const s2 = game();
  socket(s2, 'gloves', 'mechanic-curse-chains', 0);
  socket(s2, 'gloves', 'pob-support-blasphemy', 1);
  encounter(s2);
  applyCurseGems(s2, getStats(s2), 'tick');
  assert.equal(playerCurseCount(s2), 0, '亵渎光环不反射（Wiki 口径）');
});

test('异常免疫窗口：被施加后 3 秒内不能再被同类异常', () => {
  const base = {enemyAilmentChance: 0, elementalAilmentAvoidance: 0,
    igniteAvoidance: 0, freezeAvoidance: 0, chillAvoidance: 0,
    shockAvoidance: 0};
  // zoneId 2 = lightning -> shock; zoneId 1 = cold -> freeze+chill;
  // zoneId 0 = fire -> ignite (regionElement).
  for (const [zoneId, key, stat] of [
    [2, 'shock', 'cannotReapplyShockedSeconds'],
    [0, 'ignite', 'cannotReapplyIgnitedSeconds'],
  ]) {
    const s = {zoneId, elapsed: 10, recent: {},
      playerAilments: newPlayerAilments()};
    const chanceKey = 'chanceToBe' + key[0].toUpperCase() + key.slice(1) +
      (key === 'ignite' ? 'd' : 'ed');
    const stats = {...base, [chanceKey]: 1, [stat]: 3};
    inflictPlayerAilment(s, stats, 100, false, () => 0);
    assert.ok(s.playerAilments[key] > 0, `${key} 首次施加`);
    s.playerAilments[key] = 0; if (key === 'ignite') s.playerAilments.rate = 0;
    s.elapsed = 12;
    inflictPlayerAilment(s, stats, 100, false, () => 0);
    assert.equal(s.playerAilments[key], 0, `${key} 3 秒内免疫`);
    s.elapsed = 13.01;
    inflictPlayerAilment(s, stats, 100, false, () => 0);
    assert.ok(s.playerAilments[key] > 0, `${key} 窗口后可再施加`);
  }
});

test('盟友狂怒球：上限 3、4 秒过期、图腾不给', () => {
  const s = {elapsed: 100, allies: {units: [
    {id: 1, hp: 10, maxHp: 10}, {id: 2, hp: 10, maxHp: 10, kind: 'totem'},
  ]}};
  assert.equal(grantAllyFrenzyCharges(s, 6), 1);
  assert.equal(allyFrenzyCount(s, s.allies.units[0]), 3);
  assert.equal(allyFrenzyCount(s, s.allies.units[1]), 0);
  s.elapsed = 104.01;
  assert.equal(allyFrenzyCount(s, s.allies.units[0]), 0);
});

test('守护穿 Shackles 死亡：给玩家和其他盟友狂怒球', () => {
  const s = game();
  const stats = getStats(s);
  assert.ok(stats.frenzyToAlliesOnDeath >= 4, '手套词条数值进面板');
  s.charges.enabled = true;
  s.allies.mode = 'minion';
  const guardian = {id: 1, family: 'animate-guardian', hp: 100, maxHp: 100,
    timer: 0, travel: 0, energyShield: 0, maxEnergyShield: 0,
    equipmentSnapshot: {global: {frenzyToAlliesOnDeath: 5},
      resistances: {fire: 0, cold: 0, lightning: 0, chaos: 0},
      maximumResistances: {fire: 0, cold: 0, lightning: 0, chaos: 0}}};
  const zombie = {id: 2, family: 'summon-zombie', hp: 100, maxHp: 100,
    timer: 0, travel: 0, energyShield: 0, maxEnergyShield: 0};
  s.allies.units = [guardian, zombie];
  s.playerHp = stats.maxHp;
  woundAlly(s, stats, 1e9, guardian, () => {});
  assert.equal(allyFrenzyCount(s, zombie), 3, '其他盟友得球（上限3）');
  assert.ok(s.charges.stacks.frenzy.length >= 3, '玩家得球');
});

test('玩家穿 Shackles 死亡：待发狂怒球复苏后盟友重召时发放', () => {
  const s = game();
  socket(s, 'gloves', 'summon-zombie');
  s.skillId = 'summon-zombie';
  s.running = true;
  advanceGame(s, 2);
  assert.ok(s.allies.units.length > 0, '僵尸已召唤');
  // 送死：敌人一击致命。
  Object.assign(s.enemy, {hp: 1e7, maxHp: 1e7, damage: 1e9, interval: .25,
    monsterMods: []});
  s.playerHp = 1; s.barrier = 0;
  for (let i = 0; i < 40 && !s.deaths; i++) advanceGame(s, .25);
  assert.ok(s.deaths > 0, '玩家已死亡');
  assert.ok(s.pendingAllyFrenzy >= 4, '死亡记录待发狂怒球');
  // 复苏 8 秒 + 重新召唤后发放，计时从发放起算。
  let delivered = false;
  for (let i = 0; i < 200 && !delivered; i++) {
    advanceGame(s, .25);
    delivered = s.allies.units.some(u => allyFrenzyCount(s, u) > 0);
    if (s.enemy) Object.assign(s.enemy, {damage: 0, interval: 10});
  }
  assert.ok(delivered, '复苏后盟友拿到狂怒球');
  assert.equal(s.pendingAllyFrenzy, 0);
});
