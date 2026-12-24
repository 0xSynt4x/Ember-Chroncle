import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, deserializeGame, getStats, perform, serializeGame} from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

function activeSkillCharacter(definitionId, seed) {
  const state = createGame('witch', seed);
  state.level = 100;
  equipGemAttributes(state);
  const removed = perform(state, 'gem-unsocket', {slot:'weapon', index:0});
  assert.ok(removed.ok, removed.message);
  const instance = createGemInstance(state, definitionId);
  const socketed = perform(state, 'gem-socket', {slot:'weapon', index:0, id:instance.id});
  assert.ok(socketed.ok, socketed.message);
  state.running = true;
  state.playerHp = getStats(state).maxHp;
  state.mana = getStats(state).manaCap;
  advanceGame(state, .25);
  assert.ok(state.enemy);
  Object.assign(state.enemy, {hp:1e9, maxHp:1e9, damage:0, interval:10});
  const stats = getStats(state);
  const runtime = gemRuntimeFor(state, instance.id);
  runtime.actionTimer = stats.interval;
  runtime.cooldownRemaining = 0;
  state.mana = stats.manaCap;
  advanceGame(state, .25);
  return {state, instance, runtime, stats};
}

test('a PoB mine action records its source, duration, detonation, cooldown, and save reference', () => {
  const {state, instance, stats} = activeSkillCharacter('pob-smoke-mine', 901);
  const [deployment] = state.deployments.instances;

  assert.ok(deployment, 'the ready mine skill should create a deployment');
  assert.equal(deployment.kind, 'mine');
  assert.equal(deployment.sourceId, instance.id);
  assert.equal(deployment.duration, 8);
  assert.equal(deployment.status, 'cooldown');
  assert.equal(deployment.detonation, 'detonated');
  assert.equal(deployment.cooldown, 5);
  const member = equippedGemGroups(state).flatMap(group => group.members).find(row => row.instance === instance);
  const speed = (20 + member.qualityBonus) / 100;
  assert.equal(stats.smokeMineSpeed, 0);
  assert.equal(state.enemy.hp, state.enemy.maxHp);
  assert.equal(state.enemy.blindUntil, state.elapsed + 4);
  assert.equal(getStats(state).enemyBlindEvasionReduction, .2);
  assert.equal(state.smokeMineBuff.movementSpeed, speed);
  assert.equal(getStats(state).movementSpeed, stats.movementSpeed + speed);
  assert.equal(state.smokeMineBuff.until, state.elapsed + 1);
  const boostedMovementSpeed = getStats(state).movementSpeed;
  assert.equal(state.mana, stats.manaCap - stats.manaCost);
  assert.ok(stats.manaCost > 0);
  assert.equal(state.blinkReadyAt, state.elapsed + stats.cooldown);
  const restored = deserializeGame(serializeGame(state));
  assert.equal(restored.deployments.instances[0].sourceId, instance.id);
  assert.deepEqual(restored.smokeMineBuff, state.smokeMineBuff);
  assert.equal(getStats(restored).movementSpeed, boostedMovementSpeed);
  const forgedBuff = JSON.parse(serializeGame(state));
  forgedBuff.smokeMineBuff.until = state.elapsed + 2;
  assert.throws(() => deserializeGame(serializeGame(forgedBuff)), /烟雾地雷增益状态/);
  forgedBuff.smokeMineBuff.until = state.smokeMineBuff.until;
  forgedBuff.smokeMineBuff.movementSpeed = .99;
  assert.throws(() => deserializeGame(serializeGame(forgedBuff)), /烟雾地雷增益状态/);
  restored.running = true;
  advanceGame(restored, .75);
  assert.equal(getStats(restored).movementSpeed, boostedMovementSpeed);
  advanceGame(restored, .25);
  advanceGame(state, 1);
  assert.equal(restored.smokeMineBuff, null);
  assert.equal(state.smokeMineBuff, null);
  assert.equal(getStats(restored).enemyBlindEvasionReduction, .2);
  assert.equal(getStats(state).movementSpeed, stats.movementSpeed);
  advanceGame(restored, 3);
  assert.equal(getStats(restored).enemyBlindEvasionReduction, 0);

  const forged = JSON.parse(serializeGame(state));
  forged.deployments.instances[0].sourceId = 'missing-gem-instance';
  assert.throws(() => deserializeGame(serializeGame(forged)), /部署状态/);
});

test('Smoke Mine locks level and quality at detonation and never deals a weapon hit', () => {
  const {state, instance, runtime} = activeSkillCharacter('pob-smoke-mine', 904);
  instance.level = 20;
  instance.quality = 15;
  state.blinkReadyAt = state.elapsed;
  const source = GEM_LEVEL_DATA[instance.definitionId];
  const row = source.levelRows[19];
  const member = equippedGemGroups(state).flatMap(group => group.members).find(row => row.instance === instance);
  runtime.cooldownRemaining = 0;
  runtime.actionTimer = getStats(state).interval;
  advanceGame(state, .25);
  const velocity = 'base_movement_velocity_+%';
  const expected = (row.statValues[velocity] + source.qualityStats[velocity] * (15 + member.qualityBonus)) / 100;
  assert.ok(Math.abs(getStats(state).smokeMineSpeed - expected) < 1e-9);
  assert.equal(state.enemy.blindUntil, state.elapsed + row.statValues.base_skill_effect_duration / 1000);
  assert.equal(state.enemy.hp, state.enemy.maxHp);
  assert.ok(runtime.cooldownRemaining > 0);
});

test('a PoB Fire Trap applies source hit and burning, detonates, and preserves deployment identity', () => {
  const {state, instance} = activeSkillCharacter('pob-fire-trap', 903);
  const [trap] = state.deployments.instances;

  assert.ok(trap, 'the equipped Fire Trap should create a deployment');
  assert.equal(trap.kind, 'trap');
  assert.equal(trap.sourceId, instance.id);
  assert.equal(trap.duration, 4);
  assert.equal(trap.status, 'cooldown');
  assert.equal(trap.detonation, 'detonated');
  assert.ok(state.enemy.hp < state.enemy.maxHp, 'the trap should deal its source-backed fire hit');
  assert.ok(state.enemy.ailments.some(effect => effect.kind === 'native-dot' && effect.damageType === 'fire'), 'the hit should apply Fire Trap burning');

  const restored = deserializeGame(serializeGame(state));
  assert.equal(restored.deployments.instances[0].sourceId, instance.id);
  assert.equal(restored.deployments.instances[0].duration, 4);
});
test('a PoB brand keeps its source-backed lifetime and schedules repeated single-target actions', () => {
  const {state, instance, runtime, stats} = activeSkillCharacter('pob-storm-brand', 902);
  const [brand] = state.deployments.instances;
  assert.ok(brand, 'the ready brand skill should create a deployment');
  assert.equal(brand.kind, 'brand');
  assert.equal(brand.sourceId, instance.id);
  assert.equal(brand.duration, 5);
  assert.equal(brand.interval, Math.max(.25, stats.interval));
  assert.equal(brand.status, 'active');

  const actionsAtPlacement = state.enemy.actions;
  runtime.cooldownRemaining = 100;
  runtime.actionTimer = 0;
  advanceGame(state, 3);

  assert.ok(state.enemy.actions > actionsAtPlacement, 'the active brand should trigger again on its own interval');
  assert.equal(state.deployments.instances.length, 1);
  assert.equal(state.deployments.instances[0].sourceId, instance.id);
});
