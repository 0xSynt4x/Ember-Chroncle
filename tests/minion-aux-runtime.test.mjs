import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceGame, createGame, deserializeGame, generateItem, getStats, perform, serializeGame} from '../src/core/engine.mjs';
import {GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {createGemInstance, gemDefinition, isGemAvailable} from '../src/skills/gem-instances.mjs';
import {SKILLS} from '../src/skills/skill-data.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const STEP = .25;

function prepareWeapon(state, skillId) {
  const skill = SKILLS.find(candidate => candidate.id === skillId);
  assert.ok(skill, 'missing skill ' + skillId);
  if (!skill.weapons.includes(state.equipment.weapon?.weaponType)) {
    const weapon = generateItem(state, 1, 'normal', 'weapon', skill.weapons[0]);
    state.inventory.push(weapon);
    const equipped = perform(state, 'equip', {id:weapon.id, slot:'weapon'});
    assert.ok(equipped.ok, equipped.message);
  }
  state.equipment.weapon.sockets = createSocketLayout(['白', '白'], [[0], [1]]);
  state.socketSlot = 'weapon';
}

function socketGem(state, skillId, socketIndex) {
  const instance = createGemInstance(state, skillId, {level:20});
  const result = perform(state, 'gem-socket', {slot:'weapon', index:socketIndex, id:instance.id});
  assert.ok(result.ok, skillId + ': ' + result.message);
  assert.equal(state.equipment.weapon.sockets.gemIds[socketIndex], instance.id);
  assert.equal(state.gemInstances[instance.id].definitionId, skillId);
  return instance;
}

function character(seed = 19001, sourceSkillId = 'summon', classId = 'witch') {
  const state = createGame(classId, seed);
  state.level = 100;
  equipGemAttributes(state);
  prepareWeapon(state, sourceSkillId);
  socketGem(state, sourceSkillId, 0);
  const selected = perform(state, 'skill', {skillId:sourceSkillId});
  assert.ok(selected.ok, selected.message);
  state.running = true;
  state.autoFlask = false;
  state.playerHp = getStats(state).maxHp;
  state.mana = getStats(state).manaCap;
  advanceGame(state, STEP);
  assert.ok(state.enemy);
  Object.assign(state.enemy, {hp:1e9, maxHp:1e9, damage:0, interval:10});
  advanceUntil(state, current => current.allies.units.length > 0,
    sourceSkillId + ' should summon its minion source');
  return state;
}

function selectAutomaticSkill(state, skillId) {
  const instance = socketGem(state, skillId, 1);
  const selected = perform(state, 'skill', {skillId});
  assert.ok(selected.ok, selected.message);
  assert.equal(state.skillId, skillId);
  assert.deepEqual(state.equipment.weapon.sockets.linkGroups, [[0], [1]]);
  assert.equal(state.gemInstances[instance.id].definitionId, skillId);
}

function advanceUntil(state, predicate, message, seconds = 30) {
  const deadline = state.elapsed + seconds;
  while (!predicate(state) && state.elapsed < deadline) advanceGame(state, STEP);
  assert.ok(predicate(state), message);
}

function castAuxiliary(skillId, seed = 19001) {
  const current = character(seed);
  selectAutomaticSkill(current, skillId);
  current.allies.corpses = 3;
  current.mana = getStats(current).manaCap;
  const manaBefore = current.mana;
  const corpsesConsumedBefore = current.allies.corpsesConsumed;
  advanceUntil(current, value => value.allies.lastAutoAction?.skillId === skillId,
    skillId + ' should trigger in idle combat');
  const action = current.allies.lastAutoAction;
  assert.equal(action.manaCost, GEM_LEVEL_DATA[skillId].manaCosts[19]);
  assert.ok(current.mana < manaBefore, skillId + ' should spend mana');
  return {state:current, action, corpsesConsumedBefore};
}

test('Flesh Offering consumes a corpse and grants level-20 attack, cast and movement speed for its PoB duration', () => {
  const {state, corpsesConsumedBefore} = castAuxiliary('flesh-offering');
  const offering = state.allies.offering;
  assert.equal(state.allies.corpses, 0);
  assert.equal(state.allies.corpsesConsumed, corpsesConsumedBefore + 3);
  assert.equal(offering.skillId, 'flesh-offering');
  assert.equal(offering.corpseCount, 3);
  assert.equal(offering.expiresAt - offering.startedAt, 8);
  assert.equal(offering.attackSpeedPct, 30);
  assert.equal(offering.castSpeedPct, 30);
  assert.equal(offering.movementSpeedPct, 29);
  const activeStats = getStats(state);
  assert.equal(activeStats.minionAttackSpeed, .3);
  assert.equal(activeStats.minionCastSpeed, .3);
  assert.equal(activeStats.minionMovementSpeed, .29);

  const restored = deserializeGame(serializeGame(state));
  assert.deepEqual(restored.allies.offering, offering);
  assert.equal(getStats(restored).minionAttackSpeed, .3);
  const withoutOffering = deserializeGame(serializeGame(restored));
  withoutOffering.allies.offering = null;
  const baseAttackSpeed = getStats(withoutOffering).minionAttackSpeed;
  restored.allies.corpses = 0;
  gemRuntimeFor(restored, restored.equipment.weapon.sockets.gemIds[0]).cooldownRemaining = 9;
  advanceGame(restored, 8);
  assert.equal(restored.allies.offering.expiresAt <= restored.elapsed, true);
  assert.equal(getStats(restored).minionAttackSpeed, baseAttackSpeed);
});

test('Bone Offering consumes a corpse, grants PoB level-20 block and persists its timed buff', () => {
  const {state, corpsesConsumedBefore} = castAuxiliary('bone-offering', 19002);
  const offering = state.allies.offering;
  assert.equal(state.allies.corpses, 0);
  assert.equal(state.allies.corpsesConsumed, corpsesConsumedBefore + 3);
  assert.equal(offering.corpseCount, 3);
  assert.equal(offering.expiresAt - offering.startedAt, 8);
  assert.equal(offering.blockChancePct, 35);
  assert.equal(offering.spellBlockChancePct, 34);
  assert.equal(getStats(state).minionBlock, .35);
  assert.equal(getStats(state).minionSpellBlock, .34);
  assert.equal(offering.blockedRegenPctPerSecond, .04);
  const blockedMinion = state.allies.units[0];
  blockedMinion.hp = blockedMinion.maxHp / 2;
  blockedMinion.blockedUntil = state.elapsed + 4;
  const healthBeforeBlockRegen = blockedMinion.hp;
  advanceGame(state, 1);
  assert.ok(Math.abs(blockedMinion.hp - healthBeforeBlockRegen - blockedMinion.maxHp * .04) < 1,
    'a recent block should activate PoB Bone Offering regeneration');
  const restored = deserializeGame(serializeGame(state));
  assert.deepEqual(restored.allies.offering, offering);
  assert.equal(getStats(restored).minionSpellBlock, .34);
});

test('Spirit Offering consumes a corpse and grants PoB level-20 minion critical stats', () => {
  const {state, corpsesConsumedBefore} = castAuxiliary('spirit-offering', 19003);
  const offering = state.allies.offering;
  assert.equal(state.allies.corpses, 0);
  assert.equal(state.allies.corpsesConsumed, corpsesConsumedBefore + 3);
  assert.equal(offering.corpseCount, 3);
  assert.equal(offering.expiresAt - offering.startedAt, 8);
  assert.equal(offering.criticalStrikeChancePct, 148);
  assert.equal(offering.criticalStrikeMultiplier, 39);
  assert.equal(getStats(state).minionCritChancePct, 1.48);
  assert.equal(getStats(state).minionCritMulti, .39);
  const restored = deserializeGame(serializeGame(state));
  assert.deepEqual(restored.allies.offering, offering);
  assert.equal(getStats(restored).minionCritChancePct, 1.48);
});

test('Dark Bargain sacrifices a socketed skeleton source minion for damage and preserves the sacrifice through restore', () => {
  const state = character(19004, 'summon');
  assert.ok(state.allies.units.some(unit => unit.kind === 'skeleton' || unit.family === 'summon-skeletons'));
  selectAutomaticSkill(state, 'dark-pact');
  state.mana = getStats(state).manaCap;
  const playerLifeBefore = state.playerHp;
  const enemyLifeBefore = state.enemy.hp;
  advanceUntil(state, current => current.allies.lastAutoAction?.skillId === 'dark-pact',
    'Dark Bargain should automatically cast with a skeleton');
  const action = state.allies.lastAutoAction;
  assert.equal(action.target, 'skeleton-chain');
  assert.equal(action.fallback, undefined);
  assert.ok(action.consumedUnitId);
  assert.equal(state.playerHp, playerLifeBefore);
  assert.ok(state.enemy.hp < enemyLifeBefore);
  const restored = deserializeGame(serializeGame(state));
  assert.deepEqual(restored.allies.lastAutoAction, action);
});

test('Dark Bargain falls back to player life in a socketed zombie-only army', () => {
  const state = character(19005, 'summon-zombie');
  const zombie = state.allies.units.find(unit => unit.kind === 'zombie');
  const zombieLifeBefore = zombie.hp;
  const playerLifeBefore = state.playerHp;
  selectAutomaticSkill(state, 'dark-pact');
  state.mana = getStats(state).manaCap;
  advanceUntil(state, current => current.allies.lastAutoAction?.skillId === 'dark-pact',
    'Dark Bargain should automatically cast without a skeleton');
  assert.equal(state.allies.lastAutoAction.fallback, 'player-life');
  assert.equal(state.allies.lastAutoAction.consumedUnitId, undefined);
  assert.ok(state.playerHp < playerLifeBefore);
  assert.equal(state.allies.units.find(unit => unit.id === zombie.id)?.hp, zombieLifeBefore,
    'Dark Bargain must not sacrifice a zombie as a skeleton substitute');
  assert.ok(state.enemy.hp < 1e9);
});

test('Bodyswap of Sacrifice stays usable as a built transfigured gem', () => {
  // Movement gems are discarded as a class (2026-12-25), but this built
  // transfigured variant sacrifices a minion instead of moving the player,
  // so it stays available and is only deferred out of the completion scope.
  const state = createGame('witch', 19006);
  const definition = gemDefinition('bodyswap-sacrifice');
  assert.ok(definition);
  assert.equal(definition.phaseStatus, 'in-scope');
  assert.equal(definition.phaseReason, 'transfigured-deferred');
  assert.equal(definition.completionStatus, 'deferred');
  assert.equal(isGemAvailable('bodyswap-sacrifice'), true);
  assert.equal(createGemInstance(state, 'bodyswap-sacrifice').definitionId, 'bodyswap-sacrifice');
});

test('Holy Relic boon is triggered by an owner attack and expires after its four-second PoB window', () => {
  const state = character(19007, 'summon-holy-relic', 'scion');
  const maxLife = getStats(state).maxHp;
  state.playerHp = maxLife - 100;
  const relic = state.allies.units.find(unit => unit.family === 'summon-holy-relic');
  const boon = relic.special.holyRelic;
  const baseRegen = getStats(state).regen;
  state.allies.holyRelicBoonUntil = 0;
  relic.queuedAction = null;
  relic.triggerQueued = false;
  relic.triggerReadyAt = 0;
  state.stunTimer = 1;
  const actionsWhileStunned = state.actionCount;
  advanceGame(state, .5);
  assert.equal(state.allies.holyRelicBoonUntil, 0, 'without an owner attack hit the boon stays inactive');
  assert.equal(state.actionCount, actionsWhileStunned);
  state.stunTimer = 0;
  advanceUntil(state, current => current.allies.holyRelicBoonUntil > current.elapsed,
    'an owner attack should trigger the Holy Relic boon');
  assert.ok(state.actionCount > actionsWhileStunned, 'the owner attack loop should resume');
  const expiresAt = state.allies.holyRelicBoonUntil;
  const activeRegen = boon.playerLifeRegenerationPerMinute * boon.skillBuffEffectMultiplier / 60;
  assert.ok(Math.abs(getStats(state).regen - baseRegen - activeRegen) < 1e-7);
  assert.ok(expiresAt - state.elapsed > 3.5 && expiresAt - state.elapsed <= 4);
  relic.hp = relic.maxHp - 50;
  advanceGame(state, STEP);
  assert.ok(relic.hp > relic.maxHp - 50, 'the active boon should regenerate a minion');
  const restored = deserializeGame(serializeGame(state));
  assert.equal(restored.allies.holyRelicBoonUntil, expiresAt);
  restored.stunTimer = 10;
  advanceGame(restored, expiresAt - restored.elapsed + STEP);
  assert.ok(restored.elapsed > expiresAt);
  assert.equal(getStats(restored).holyRelicBoonActive, false);
  assert.ok(Math.abs(getStats(restored).regen - baseRegen) < 1e-7,
    'the expired boon should stop player regeneration');
});
