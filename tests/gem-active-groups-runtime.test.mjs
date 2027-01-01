import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advanceGame,
  claimOffline,
  createGame,
  deserializeGame,
  generateItem,
  getStats,
  monsterStats,
  serializeGame,
} from '../src/core/engine.mjs';
import {currentArea} from '../src/core/systems.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {createGemInstance, gemDefinition, socketGemInstance} from '../src/skills/gem-instances.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {gemManaCost} from '../src/skills/gem-levels.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const runtimeFields = [
  'actionTimer',
  'cooldownRemaining',
  'castCount',
  'vaalSouls',
  'storedUses',
  'reservationPool',
  // 冷却陷阱 3 充能定版新增的陷阱充能运行态。
  'trapCharges',
  'trapChargeTimer',
  'cooldownCharges',
  'cooldownChargeTimer',
  'cooldownCapacitySeen',
].sort();

function makeCharacter({
  classId = 'duelist',
  primarySkillId = 'heavy',
  seed = 701,
  layouts = {weapon: {colors: ['白'], groups: [[0]]}},
  assignments = [],
}) {
  const state = createGame(classId, seed);
  state.level = 100;
  equipGemAttributes(state);
  state.skillId = primarySkillId;
  state.autoFlask = false;
  for (const slot of state.flasks) slot.mode = 'off';
  state.gemInstances = {};
  state.gemRuntime = {};

  for (const [slot, layout] of Object.entries(layouts)) {
    const item = slot === 'weapon'
      ? state.equipment.weapon
      : generateItem(state, 1, 'normal', slot);
    state.equipment[slot] = item;
    item.sockets = createSocketLayout(layout.colors, layout.groups);
  }

  const instances = assignments.map(assignment => {
    const instance = createGemInstance(state, assignment.definitionId, {
      level: assignment.level ?? 1,
      xp: assignment.xp ?? 0,
    });
    const socketResult = socketGemInstance(state, {
      itemId: state.equipment[assignment.slot].id,
      socketIndex: assignment.socketIndex,
      instanceId: instance.id,
    });
    assert.ok(socketResult.ok, socketResult.message);
    return {...assignment, instance};
  });

  state.playerHp = getStats(state).maxHp;
  state.mana = getStats(state).manaCap;
  state.running = true;
  advanceGame(state, 0.25);
  assert.ok(state.enemy, 'starting an encounter should create its single enemy');
  Object.assign(state.enemy, {
    hp: 1_000_000_000,
    maxHp: 1_000_000_000,
    damage: 0,
    interval: 10,
  });
  state.playerHp = getStats(state).maxHp;
  state.mana = getStats(state).manaCap;
  return {state, instances};
}

function runtimeFor(state, instanceId) {
  assert.ok(state.gemRuntime && typeof state.gemRuntime === 'object',
    'active skill instances should have a gemRuntime map');
  const runtime = gemRuntimeFor(state, instanceId);
  assert.ok(runtime, 'missing runtime for active instance ' + instanceId);
  assert.deepEqual(Object.keys(runtime).sort(), runtimeFields,
    'runtime rows should contain exactly the unified contract fields');
  assert.ok(Number.isFinite(runtime.actionTimer), 'actionTimer should be numeric');
  assert.ok(Number.isFinite(runtime.cooldownRemaining), 'cooldownRemaining should be numeric');
  assert.ok(Number.isSafeInteger(runtime.castCount), 'castCount should be an integer');
  assert.ok(Number.isSafeInteger(runtime.vaalSouls), 'vaalSouls should be an integer');
  assert.ok(Number.isSafeInteger(runtime.storedUses), 'storedUses should be an integer');
  assert.ok(Number.isSafeInteger(runtime.trapCharges), 'trapCharges should be an integer');
  assert.ok(Number.isFinite(runtime.trapChargeTimer), 'trapChargeTimer should be numeric');
  assert.ok(Number.isSafeInteger(runtime.cooldownCharges), 'cooldownCharges should be an integer');
  assert.ok(Number.isFinite(runtime.cooldownChargeTimer), 'cooldownChargeTimer should be numeric');
  assert.ok(Number.isSafeInteger(runtime.cooldownCapacitySeen), 'cooldownCapacitySeen should be an integer');
  assert.ok(['mana', 'life', 'none'].includes(runtime.reservationPool));
  return runtime;
}

function releaseOnly(state, instances, targetInstance) {
  for (const entry of instances) {
    const definition = gemDefinition(entry.definitionId);
    if (definition?.roles?.includes('active')) {
      gemRuntimeFor(state, entry.instance.id).actionTimer = 0;
    }
  }
  const targetRuntime = gemRuntimeFor(state, targetInstance.id);
  targetRuntime.actionTimer = 100;
  targetRuntime.cooldownRemaining = 0;
  state.mana = getStats(state).manaCap;

  const manaBefore = state.mana;
  const damageBefore = state.enemy.directDamage;
  advanceGame(state, 0.25);
  return {
    damage: state.enemy.directDamage - damageBefore,
    rawDamage: state.lastHit?.raw ?? 0,
    manaSpent: manaBefore - state.mana,
    runtime: targetRuntime,
  };
}

test('相同定义的两个主动实例独立计时并分别保留经验', () => {
  const {state, instances} = makeCharacter({
    primarySkillId: 'fireball',
    layouts: {weapon: {colors: ['白', '白'], groups: [[0, 1]]}},
    assignments: [
      {slot: 'weapon', socketIndex: 0, definitionId: 'fireball', xp: 71},
      {slot: 'weapon', socketIndex: 1, definitionId: 'fireball', xp: 159},
    ],
  });
  const first = instances[0].instance;
  const second = instances[1].instance;
  const firstRuntime = runtimeFor(state, first.id);
  const secondRuntime = runtimeFor(state, second.id);

  gemRuntimeFor(state, first.id).actionTimer = 2;
  gemRuntimeFor(state, second.id).actionTimer = 0.1;
  advanceGame(state, 0.25);

  assert.equal(firstRuntime.castCount, 1);
  assert.equal(secondRuntime.castCount, 0);
  assert.ok(secondRuntime.actionTimer > firstRuntime.actionTimer,
    'the ready instance should reset its own timer while the other keeps winding up');
  assert.equal(state.gemInstances[first.id].xp, 71);
  assert.equal(state.gemInstances[second.id].xp, 159);
});

test('一个主动实例的冷却不会阻止同拍另一实例释放', () => {
  const {state, instances} = makeCharacter({
    primarySkillId: 'fireball',
    layouts: {weapon: {colors: ['白', '白'], groups: [[0, 1]]}},
    assignments: [
      {slot: 'weapon', socketIndex: 0, definitionId: 'fireball'},
      {slot: 'weapon', socketIndex: 1, definitionId: 'fireball'},
    ],
  });
  const firstRuntime = runtimeFor(state, instances[0].instance.id);
  const secondRuntime = runtimeFor(state, instances[1].instance.id);

  gemRuntimeFor(state, instances[0].instance.id).actionTimer = 2;
  firstRuntime.cooldownRemaining = 1;
  gemRuntimeFor(state, instances[1].instance.id).actionTimer = 2;
  secondRuntime.cooldownRemaining = 0;
  advanceGame(state, 0.25);

  assert.equal(firstRuntime.castCount, 0);
  assert.equal(secondRuntime.castCount, 1);
  assert.equal(firstRuntime.cooldownRemaining, 0.75);
});

test('同拍动作按装备部位、孔位和连组起始孔排序，并逐个支付魔力', () => {
  const {state, instances} = makeCharacter({
    layouts: {
      weapon: {colors: ['白', '白', '白'], groups: [[0], [1], [2]]},
      helmet: {colors: ['白'], groups: [[0]]},
    },
    assignments: [
      {slot: 'helmet', socketIndex: 0, definitionId: 'heavy'},
      {slot: 'weapon', socketIndex: 2, definitionId: 'heavy'},
      {slot: 'weapon', socketIndex: 0, definitionId: 'heavy'},
    ],
  });
  const runtimes = instances.map(entry => runtimeFor(state, entry.instance.id));
  for (const entry of instances) {
    const runtime = gemRuntimeFor(state, entry.instance.id);
    runtime.actionTimer = 100;
    runtime.cooldownRemaining = 0;
  }

  const oneCastCost = gemManaCost('heavy', 1);
  // Regeneration happens before actions; include that tick and on-hit
  // recovery in the budget instead of accidentally funding two casts.
  const stats = getStats(state);
  state.mana = 0.01;
  const available = state.mana + stats.manaRegen * .25;
  assert.ok(available >= oneCastCost &&
    available + stats.manaPerHit < oneCastCost * 2);
  advanceGame(state, 0.25);

  assert.deepEqual(runtimes.map(runtime => runtime.castCount), [0, 0, 1]);
  assert.ok(state.mana < oneCastCost, 'later actions should be unable to pay after the first release');
  assert.ok(runtimes[0].actionTimer > runtimes[2].actionTimer &&
    runtimes[1].actionTimer > runtimes[2].actionTimer,
    'unpaid actions should remain ready after the earliest equipped action releases');
});

test('辅助效果只作用于同组且符合 PoE 技能类型的主动', () => {
  const bareHeavy = makeCharacter({
    assignments: [{slot: 'weapon', socketIndex: 0, definitionId: 'heavy'}],
  });
  const linkedHeavy = makeCharacter({
    layouts: {weapon: {colors: ['白', '白'], groups: [[0, 1]]}},
    assignments: [
      {slot: 'weapon', socketIndex: 0, definitionId: 'heavy'},
      {slot: 'weapon', socketIndex: 1, definitionId: 'pob-support-melee-physical-damage'},
    ],
  });
  const bareHeavyHit = releaseOnly(
    bareHeavy.state,
    bareHeavy.instances,
    bareHeavy.instances[0].instance,
  );
  const linkedHeavyHit = releaseOnly(
    linkedHeavy.state,
    linkedHeavy.instances,
    linkedHeavy.instances[0].instance,
  );
  assert.ok(linkedHeavyHit.damage > bareHeavyHit.damage,
    'Melee Physical Damage should increase a compatible linked melee attack');
  assert.ok(linkedHeavyHit.manaSpent > bareHeavyHit.manaSpent,
    'an eligible support should contribute its mana multiplier');

  const bareHeavyPair = makeCharacter({
    layouts: {weapon: {colors: ['白', '白'], groups: [[0, 1]]}},
    assignments: [
      {slot: 'weapon', socketIndex: 0, definitionId: 'heavy'},
      {slot: 'weapon', socketIndex: 1, definitionId: 'heavy'},
    ],
  });
  const supportedHeavyPair = makeCharacter({
    layouts: {weapon: {colors: ['白', '白', '白'], groups: [[0, 1, 2]]}},
    assignments: [
      {slot: 'weapon', socketIndex: 0, definitionId: 'heavy'},
      {slot: 'weapon', socketIndex: 1, definitionId: 'heavy'},
      {slot: 'weapon', socketIndex: 2, definitionId: 'pob-support-melee-physical-damage'},
    ],
  });
  const bareFirstHeavyState = structuredClone(bareHeavyPair.state);
  const bareSecondHeavyState = structuredClone(bareHeavyPair.state);
  const supportedFirstHeavyState = structuredClone(supportedHeavyPair.state);
  const supportedSecondHeavyState = structuredClone(supportedHeavyPair.state);
  const bareFirstHeavyHit = releaseOnly(
    bareFirstHeavyState,
    bareHeavyPair.instances,
    bareFirstHeavyState.gemInstances[bareHeavyPair.instances[0].instance.id],
  );
  const bareSecondHeavyHit = releaseOnly(
    bareSecondHeavyState,
    bareHeavyPair.instances,
    bareSecondHeavyState.gemInstances[bareHeavyPair.instances[1].instance.id],
  );
  const supportedFirstHeavyHit = releaseOnly(
    supportedFirstHeavyState,
    supportedHeavyPair.instances,
    supportedFirstHeavyState.gemInstances[supportedHeavyPair.instances[0].instance.id],
  );
  const supportedSecondHeavyHit = releaseOnly(
    supportedSecondHeavyState,
    supportedHeavyPair.instances,
    supportedSecondHeavyState.gemInstances[supportedHeavyPair.instances[1].instance.id],
  );
  assert.ok(supportedFirstHeavyHit.damage > bareFirstHeavyHit.damage);
  assert.ok(supportedSecondHeavyHit.damage > bareSecondHeavyHit.damage,
    'a compatible same-group support should affect each linked active skill');

  const bareFireball = makeCharacter({
    primarySkillId: 'fireball',
    assignments: [{slot: 'weapon', socketIndex: 0, definitionId: 'fireball'}],
  });
  const linkedFireball = makeCharacter({
    primarySkillId: 'fireball',
    layouts: {weapon: {colors: ['白', '白'], groups: [[0, 1]]}},
    assignments: [
      {slot: 'weapon', socketIndex: 0, definitionId: 'fireball'},
      {slot: 'weapon', socketIndex: 1, definitionId: 'pob-support-melee-physical-damage'},
    ],
  });
  const bareFireballHit = releaseOnly(
    bareFireball.state,
    bareFireball.instances,
    bareFireball.instances[0].instance,
  );
  const linkedFireballHit = releaseOnly(
    linkedFireball.state,
    linkedFireball.instances,
    linkedFireball.instances[0].instance,
  );
  assert.equal(linkedFireballHit.damage, bareFireballHit.damage);
  assert.equal(linkedFireballHit.manaSpent, bareFireballHit.manaSpent);

  const isolatedHeavy = makeCharacter({
    layouts: {weapon: {colors: ['白', '白', '白'], groups: [[0, 1], [2]]}},
    assignments: [
      {slot: 'weapon', socketIndex: 0, definitionId: 'heavy'},
      {slot: 'weapon', socketIndex: 1, definitionId: 'pob-support-melee-physical-damage'},
      {slot: 'weapon', socketIndex: 2, definitionId: 'heavy'},
    ],
  });
  const bareSecondHeavy = makeCharacter({
    layouts: {weapon: {colors: ['白', '白', '白'], groups: [[0, 1], [2]]}},
    assignments: [
      {slot: 'weapon', socketIndex: 0, definitionId: 'heavy'},
      {slot: 'weapon', socketIndex: 2, definitionId: 'heavy'},
    ],
  });
  const isolatedHit = releaseOnly(
    isolatedHeavy.state,
    isolatedHeavy.instances,
    isolatedHeavy.instances[2].instance,
  );
  const bareSecondHit = releaseOnly(
    bareSecondHeavy.state,
    bareSecondHeavy.instances,
    bareSecondHeavy.instances[1].instance,
  );
  assert.equal(isolatedHit.damage, bareSecondHit.damage);
  assert.equal(isolatedHit.manaSpent, bareSecondHit.manaSpent);
});

test('保存读取保留当前运行态，离线结算与在线推进一致并共用单敌人', () => {
  const {state, instances} = makeCharacter({
    primarySkillId: 'fireball',
    layouts: {weapon: {colors: ['白', '白'], groups: [[0, 1]]}},
    assignments: [
      {slot: 'weapon', socketIndex: 0, definitionId: 'fireball', xp: 71},
      {slot: 'weapon', socketIndex: 1, definitionId: 'heavy', xp: 159},
    ],
  });
  const firstRuntime = runtimeFor(state, instances[0].instance.id);
  const secondRuntime = runtimeFor(state, instances[1].instance.id);
  Object.assign(firstRuntime, {
    actionTimer: 0.5,
    cooldownRemaining: 0.75,
    castCount: 2,
    vaalSouls: 12,
    storedUses: 1,
    reservationPool: 'mana',
  });
  secondRuntime.actionTimer = 0.25;

  const restored = deserializeGame(serializeGame(state));
  assert.deepEqual(restored.gemRuntime, state.gemRuntime);
  assert.deepEqual(restored.gemInstances, state.gemInstances);

  const online = structuredClone(restored);
  const offline = structuredClone(restored);
  advanceGame(online, 10);
  claimOffline(offline, 10);

  assert.deepEqual(offline.gemRuntime, online.gemRuntime);
  assert.deepEqual(offline.gemInstances, online.gemInstances);
  assert.equal(offline.elapsed, online.elapsed);
  assert.equal(offline.mana, online.mana);
  assert.equal(offline.kills, online.kills);
  assert.equal(offline.enemy.hp, online.enemy.hp);
  assert.equal(offline.enemy.directDamage, online.enemy.directDamage);
  assert.ok(online.enemy && !Array.isArray(online.enemy));
  assert.equal(Object.hasOwn(online, 'enemies'), false);
  assert.ok(online.enemy.directDamage > 0, 'active groups should damage the current enemy');
});

test('尸体爆炸须装备亵渎，尸体生命使用当前区域普通怪生命值', () => {
  const ground = makeCharacter({
    classId: 'warrior',
    seed: 702,
    layouts: {weapon: {colors: ['白'], groups: [[0]]}},
    assignments: [{slot: 'weapon', socketIndex: 0, definitionId: 'pob-ground-slam'}],
  });
  const groundHit = releaseOnly(ground.state, ground.instances, ground.instances[0].instance);
  assert.equal(groundHit.runtime.castCount, 1);
  assert.ok(groundHit.damage > 0, 'ground-target skill should hit the current single enemy');

  const corpseAction = makeCharacter({
    classId: 'witch',
    primarySkillId: 'fireball',
    seed: 703,
    layouts: {weapon: {colors: ['白'], groups: [[0]]}},
    assignments: [{slot: 'weapon', socketIndex: 0, definitionId: 'pob-detonate-dead'}],
  });
  const lowArea = structuredClone(corpseAction.state);
  const highArea = structuredClone(corpseAction.state);
  lowArea.zoneId = 0;
  lowArea.highestZone = Math.max(0, lowArea.highestZone);
  highArea.zoneId = 10;
  highArea.highestZone = 10;
  assert.equal(lowArea.allies.corpseProfile, null);
  assert.equal(highArea.allies.corpseProfile, null);

  const lowCorpseHp = monsterStats(currentArea(lowArea), false, lowArea.riftTier).maxHp;
  const highCorpseHp = monsterStats(currentArea(highArea), false, highArea.riftTier).maxHp;
  assert.ok(highCorpseHp > lowCorpseHp, 'the test areas should have different ordinary-monster life');
  const instanceId = corpseAction.instances[0].instance.id;
  const lowHit = releaseOnly(lowArea, corpseAction.instances, lowArea.gemInstances[instanceId]);
  const highEntries = corpseAction.instances.map(entry => ({
    ...entry,
    instance: highArea.gemInstances[entry.instance.id],
  }));
  const highHit = releaseOnly(highArea, highEntries, highArea.gemInstances[instanceId]);

  assert.equal(lowHit.runtime.castCount, 1);
  assert.equal(highHit.runtime.castCount, 1);
  assert.ok(lowHit.damage > 0, 'Detonate Dead retains its spell portion without a corpse');
  assert.equal(highHit.rawDamage, lowHit.rawDamage,
    'without Desecrate no corpse explosion scales with area life');
  assert.equal(lowArea.enemy.virtualCorpsesConsumed ?? 0, 0);
  assert.equal(highArea.enemy.virtualCorpsesConsumed ?? 0, 0);

  for (const state of [lowArea, highArea]) {
    const helmet = generateItem(state, 1, 'normal', 'helmet');
    helmet.sockets = createSocketLayout(['白'], [[0]]);
    state.equipment.helmet = helmet;
    const desecrate = createGemInstance(state, 'pob-desecrate');
    const result = socketGemInstance(state, {
      itemId: helmet.id, socketIndex: 0, instanceId: desecrate.id,
    });
    assert.ok(result.ok, result.message);
  }
  const lowExplosion = releaseOnly(lowArea, corpseAction.instances,
    lowArea.gemInstances[instanceId]);
  const highExplosion = releaseOnly(highArea, highEntries,
    highArea.gemInstances[instanceId]);
  assert.equal(lowArea.lastHit.activeSegmentPart, 'corpse-explosion');
  assert.equal(highArea.lastHit.activeSegmentPart, 'corpse-explosion');
  assert.equal(lowArea.enemy.virtualCorpsesConsumed, 1);
  assert.equal(highArea.enemy.virtualCorpsesConsumed, 1);
  assert.ok(highExplosion.rawDamage > lowExplosion.rawDamage,
    'with Desecrate the explosion reads the larger current-area ordinary-monster life');
});
