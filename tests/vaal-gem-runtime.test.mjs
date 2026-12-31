import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceGame,claimOffline,createGame,deserializeGame,getStats,serializeGame} from '../src/core/engine.mjs';
import {createGemInstance,socketGemInstance} from '../src/skills/gem-instances.mjs';
import {
  advanceVaalSoulPrevention,
  canPayVaalSkill,
  gainVaalSouls,
  gemRuntimeFor,
  newGemRuntimeEntry,
  payVaalSkill,
  validateGemRuntime,
  vaalSoulCost,
  vaalSoulPreventionDuration,
  vaalSkillProfile,
  vaalStoredUseCapacity,
  vaalStoredUses,
} from '../src/skills/gem-runtime.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {pobGemRuntimeProfile} from '../src/skills/pob-gem-runtime-profile.mjs';

function newState(definitionId, level = 1) {
  const state = {sequence: 0, gemInstances: {}, gemRuntime: {}};
  const instance = createGemInstance(state, definitionId, {level});
  return {state, instanceId: instance.id};
}

function equippedVaalCharacter(seed = 820) {
  const state = createGame('witch', seed);
  state.level = 100;
  equipGemAttributes(state);
  const weapon = state.equipment.weapon;
  const activeInstanceId = weapon.sockets.gemIds[0];
  const vaalGem = createGemInstance(state, 'pob-vaal-fireball');
  const socketed = socketGemInstance(state, {itemId: weapon.id, socketIndex: 1, instanceId: vaalGem.id});
  assert.equal(socketed.ok, true, socketed.message);
  state.playerHp = getStats(state).maxHp;
  state.mana = getStats(state).manaCap;
  return {state, activeInstanceId, vaalInstanceId: vaalGem.id};
}

test('new Vaal instances expose source cost, stored-use capacity and prevention duration', () => {
  const {state, instanceId} = newState('pob-vaal-fireball');
  const runtime = gemRuntimeFor(state, instanceId);

  assert.deepEqual(runtime, {
    actionTimer: 0,
    cooldownRemaining: 0,
    castCount: 0,
    vaalSouls: 0,
    storedUses: 0,
    reservationPool: 'mana',
    trapCharges: 3,
    trapChargeTimer: 0,
    cooldownCharges: 1,
    cooldownChargeTimer: 0,
    cooldownCapacitySeen: 1,
    soulPreventionRemaining: 0,
    vaalBaseCooldownRemaining: 0,
  });
  assert.equal(vaalSoulCost(state, instanceId), 30);
  assert.equal(vaalStoredUseCapacity(state, instanceId), 1);
  assert.equal(vaalSoulPreventionDuration(state, instanceId), 4);
  assert.equal(vaalStoredUses(state, instanceId), 0);
  assert.equal(validateGemRuntime(state), true);
});

test('Vaal payment consumes stored uses first and then available souls', () => {
  const {state, instanceId} = newState('pob-vaal-ground-slam');
  const runtime = gemRuntimeFor(state, instanceId);

  assert.equal(vaalSoulCost(state, instanceId), 15);
  assert.equal(vaalStoredUseCapacity(state, instanceId), 4);
  assert.equal(vaalSoulPreventionDuration(state, instanceId), 1);
  assert.equal(canPayVaalSkill(state, instanceId), false);
  assert.equal(payVaalSkill(state, instanceId), false);
  assert.equal(runtime.soulPreventionRemaining, 0);

  runtime.storedUses = 1;
  assert.equal(payVaalSkill(state, instanceId), true);
  assert.equal(runtime.storedUses, 0);
  assert.equal(runtime.vaalSouls, 0);
  assert.equal(runtime.soulPreventionRemaining, 1);
  assert.equal(gainVaalSouls(state, instanceId, 15), 0);

  assert.equal(advanceVaalSoulPrevention(state, instanceId, 0.25), 0.75);
  assert.equal(advanceVaalSoulPrevention(state, instanceId, 2), 0);
  assert.equal(gainVaalSouls(state, instanceId, 20), 20);
  assert.equal(runtime.storedUses, 1);
  assert.equal(runtime.vaalSouls, 5);
  assert.equal(canPayVaalSkill(state, instanceId), true);
  assert.equal(payVaalSkill(state, instanceId), true);
  assert.equal(runtime.vaalSouls, 5);
  assert.equal(runtime.storedUses, 0);
  assert.equal(runtime.soulPreventionRemaining, 1);
  assert.equal(validateGemRuntime(state), true);
});

test('soul gains stop at the source capacity and failed payments do not mutate state', () => {
  const {state, instanceId} = newState('pob-vaal-ice-nova');
  const runtime = gemRuntimeFor(state, instanceId);

  assert.equal(vaalSoulCost(state, instanceId), 25);
  assert.equal(vaalStoredUseCapacity(state, instanceId), 2);
  assert.equal(gainVaalSouls(state, instanceId, 100), 50);
  assert.equal(runtime.vaalSouls, 0);
  assert.equal(runtime.storedUses, 2);
  assert.equal(gainVaalSouls(state, instanceId, 10), 0);
  assert.equal(payVaalSkill(state, instanceId), true);
  assert.equal(runtime.vaalSouls, 0);
  assert.equal(runtime.storedUses, 1);
  assert.equal(runtime.soulPreventionRemaining, 2);

  const before = structuredClone(runtime);
  assert.equal(payVaalSkill(state, instanceId), true);
  assert.equal(runtime.vaalSouls, 0);
  assert.equal(runtime.storedUses, 0);
  assert.notDeepEqual(runtime, before);
  assert.equal(payVaalSkill(state, instanceId), false);
});

test('runtime entries serialize and restore through the character-save JSON path', () => {
  const {state, instanceId} = newState('pob-vaal-fireball', 20);
  const runtime = gemRuntimeFor(state, instanceId);
  runtime.vaalSouls = 12;
  runtime.actionTimer = 0.75;
  runtime.castCount = 3;
  runtime.reservationPool = 'life';

  assert.equal(validateGemRuntime(state), true);
  const restored = JSON.parse(serializeGame(state));
  assert.deepEqual(restored.gemRuntime, state.gemRuntime);
  assert.equal(validateGemRuntime(restored), true);
});

test('ordinary active skills keep the original runtime shape and stored-use behavior', () => {
  const {state, instanceId} = newState('pob-enduring-cry');
  assert.deepEqual(newGemRuntimeEntry(), {
    actionTimer: 0,
    cooldownRemaining: 0,
    castCount: 0,
    vaalSouls: 0,
    storedUses: 0,
    reservationPool: 'mana',
    trapCharges: 3,
    trapChargeTimer: 0,
    cooldownCharges: 1,
    cooldownChargeTimer: 0,
    cooldownCapacitySeen: 1,
  });
  assert.deepEqual(gemRuntimeFor(state, instanceId), newGemRuntimeEntry());
  assert.equal(vaalSoulCost(state, instanceId), null);
  assert.equal(vaalStoredUseCapacity(state, instanceId), null);
  assert.equal(vaalSoulPreventionDuration(state, instanceId), null);
  assert.equal(canPayVaalSkill(state, instanceId), false);
  assert.throws(() => payVaalSkill(state, instanceId), /不是 Vaal 技能/);

  state.gemRuntime[instanceId].storedUses = 1;
  assert.equal(validateGemRuntime(state), true);
  state.gemRuntime[instanceId].storedUses = 1001;
  assert.throws(() => validateGemRuntime(state), /数值无效/);
});

test('runtime validation rejects malformed Vaal counts, timers, extra keys and references', () => {
  const {state, instanceId} = newState('pob-vaal-fireball');
  gemRuntimeFor(state, instanceId);

  const tooManyUses = structuredClone(state);
  tooManyUses.gemRuntime[instanceId].storedUses = 2;
  assert.throws(() => validateGemRuntime(tooManyUses), /Vaal 宝石运行状态数值无效/);

  const tooManySouls = structuredClone(state);
  tooManySouls.gemRuntime[instanceId].vaalSouls = 31;
  assert.throws(() => validateGemRuntime(tooManySouls), /Vaal 宝石运行状态数值无效/);

  const tooLongPrevention = structuredClone(state);
  tooLongPrevention.gemRuntime[instanceId].soulPreventionRemaining = 4.01;
  assert.throws(() => validateGemRuntime(tooLongPrevention), /Vaal 宝石运行状态数值无效/);

  const extra = structuredClone(state);
  extra.gemRuntime[instanceId].status = 'casting';
  assert.throws(() => validateGemRuntime(extra), /字段无效/);

  const nonSerializable = structuredClone(state);
  Object.defineProperty(nonSerializable.gemRuntime[instanceId], 'hidden', {value: true});
  assert.throws(() => validateGemRuntime(nonSerializable), /字段无效/);

  const dangling = structuredClone(state);
  dangling.gemRuntime['gem-missing'] = newGemRuntimeEntry();
  assert.throws(() => validateGemRuntime(dangling), /引用无效/);
});

test('Vaal helpers reject malformed inputs and missing instances at their boundaries', () => {
  const {state, instanceId} = newState('pob-vaal-fireball');
  gemRuntimeFor(state, instanceId);

  assert.throws(() => gainVaalSouls(state, instanceId, -1), /灵魂数量无效/);
  assert.throws(() => gainVaalSouls(state, instanceId, 1.5), /灵魂数量无效/);
  assert.throws(() => advanceVaalSoulPrevention(state, instanceId, -0.1), /防止期时间无效/);
  assert.throws(() => vaalSoulCost(state, 'gem-missing'), /实例不存在/);
});

test('equipped Vaal instances gain souls from kills and cast with their own stored charge', () => {
  const {state, activeInstanceId, vaalInstanceId} = equippedVaalCharacter();
  state.running = true;
  advanceGame(state, 0.25);
  Object.assign(state.enemy, {hp: 1, maxHp: 1, damage: 0, interval: 10});
  gemRuntimeFor(state, activeInstanceId).actionTimer = 100;
  const killsBefore = state.kills;
  const packSize = state.enemy.pack.size;
  for (let tick = 0; tick < 8 && state.kills === killsBefore; tick++) advanceGame(state, 0.25);

  assert.equal(state.kills, killsBefore + 1);
  const runtime = gemRuntimeFor(state, vaalInstanceId);
  // Souls arrive per pack member (2026-12-31 user decision).
  assert.equal(runtime.vaalSouls, packSize);
  assert.equal(runtime.storedUses, 0);

  const profile = vaalSkillProfile(state, vaalInstanceId);
  assert.equal(gainVaalSouls(state, vaalInstanceId, profile.soulCost - runtime.vaalSouls), profile.soulCost - packSize);
  assert.equal(runtime.storedUses, 1);
  assert.equal(runtime.vaalSouls, 0);

  const ready = equippedVaalCharacter(822);
  ready.state.running = true;
  advanceGame(ready.state, 0.25);
  Object.assign(ready.state.enemy, {hp: 1e9, maxHp: 1e9, damage: 0, interval: 10});
  const readyRuntime = gemRuntimeFor(ready.state, ready.vaalInstanceId);
  gainVaalSouls(ready.state, ready.vaalInstanceId, vaalSkillProfile(ready.state, ready.vaalInstanceId).soulCost);
  gemRuntimeFor(ready.state, ready.activeInstanceId).actionTimer = 0;
  readyRuntime.actionTimer = 100;
  ready.state.mana = getStats(ready.state).manaCap;
  advanceGame(ready.state, 0.25);

  assert.equal(readyRuntime.castCount, 1);
  assert.equal(readyRuntime.storedUses, 0);
  assert.equal(readyRuntime.soulPreventionRemaining, profile.soulPreventionDuration);
  const fireHit = pobGemRuntimeProfile('pob-vaal-fireball', {level: 1, actorLevel: 100}).damage.hitRanges
    .filter(range => range.category === 'base' && range.damageType === 'fire')
    .reduce((sum, range) => sum + (range.minimum + range.maximum) / 2, 0);
  assert.ok(fireHit > 0, 'Vaal Fireball source rows provide fire hit damage');
  assert.ok(getStats(ready.state).damageParts.fire > 0, 'equipped Vaal Fireball contributes fire damage in combat');
});

test('Vaal instance runtime validates and round-trips through a new character save', () => {
  const {state, vaalInstanceId} = equippedVaalCharacter(821);
  const runtime = gemRuntimeFor(state, vaalInstanceId);
  runtime.vaalSouls = 12;

  const restored = deserializeGame(serializeGame(state));
  assert.deepEqual(restored.gemRuntime[vaalInstanceId], runtime);
});

test('Vaal soul prevention advances identically online and offline', () => {
  const {state, vaalInstanceId} = equippedVaalCharacter(823);
  state.running = true;
  advanceGame(state, 0.25);
  Object.assign(state.enemy, {hp:1e9, maxHp:1e9, damage:0, interval:10});
  const profile = vaalSkillProfile(state, vaalInstanceId);
  gainVaalSouls(state, vaalInstanceId, profile.soulCost);
  assert.equal(payVaalSkill(state, vaalInstanceId), true);
  const online = structuredClone(state);
  const offline = structuredClone(state);

  for (let tick = 0; tick < 12; tick++) advanceGame(online, 0.25);
  claimOffline(offline, 3);

  assert.deepEqual(offline.gemRuntime[vaalInstanceId], online.gemRuntime[vaalInstanceId]);
  assert.equal(offline.elapsed, online.elapsed);
  assert.equal(offline.enemy.hp, online.enemy.hp);
});
