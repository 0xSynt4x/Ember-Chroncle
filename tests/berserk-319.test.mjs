import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, claimOffline, createGame, deserializeGame, getStats, perform, serializeGame}
  from '../src/core/engine.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {applyActiveEffectStats, canCastActiveEffect, castActiveEffect,
  liveActiveEffects, resolveActiveEffect} from '../src/skills/active-effects.mjs';
import {newRage, tickBerserkRage} from '../src/combat/rage.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const ID = 'pob-berserk';
const near = (actual, expected, label = '') =>
  assert.ok(Math.abs(actual - expected) < 1e-8, `${label}: ${actual} != ${expected}`);

function setup(main = 'heavy', {quality = 0, rage = 50} = {}) {
  const state = createGame('warrior', 319);
  state.level = 100;
  equipGemAttributes(state);
  state.equipment.weapon.sockets = createSocketLayout(['白', '白', '白'], [[0], [1], [2]]);
  const instances = [main, ID, 'pob-warlords-mark'].map((id, index) => {
    const instance = createGemInstance(state, id, {level: 20, quality: id === ID ? quality : 0});
    const result = perform(state, 'gem-socket', {slot: 'weapon', index, id: instance.id});
    assert.ok(result.ok, result.message);
    gemRuntimeFor(state, instance.id).cooldownRemaining = 100;
    return instance;
  });
  state.running = true;
  state.autoFlask = false;
  state.playerHp = getStats(state).maxHp;
  state.mana = getStats(state).manaCap;
  advanceGame(state, .25);
  Object.assign(state.enemy, {hp: 1e9, maxHp: 1e9, damage: 0, interval: 10, monsterMods: []});
  state.rage = {...newRage(), value: rage, lastGain: state.elapsed};
  state.mana = getStats(state).manaCap;
  return {state, instance: instances[1]};
}
function cast(state, instance) {
  const runtime = gemRuntimeFor(state, instance.id);
  runtime.cooldownRemaining = 0;
  runtime.actionTimer = 100;
  advanceGame(state, .25);
  return runtime;
}

test('Berserk resolves the 3.19 attack-only more buffs and default quality without a fixed duration', () => {
  const first = resolveActiveEffect(ID, 1, 0);
  const last = resolveActiveEffect(ID, 20, 20);
  assert.equal(first.duration, null);
  assert.equal(first.durationType, 'rage');
  near(first.stats.berserkAttackMorePct, .15);
  near(first.stats.attackSpeedMorePct, .15);
  near(first.stats.movementSpeedMorePct, .25);
  near(first.stats.lessDamageTaken, .15);
  near(last.stats.berserkAttackMorePct, .2);
  near(last.stats.attackSpeedMorePct, .2);
  near(last.stats.movementSpeedMorePct, .3);
  near(last.stats.lessDamageTaken, .19);
  near(last.stats.attackPct, .2);
  near(last.stats.characterSizePct, .25);
});

test('Berserk requires five Rage before payment and cannot be refreshed while active', () => {
  const {state, instance} = setup('heavy', {rage: 4});
  assert.equal(canCastActiveEffect(state, instance, 20, 0), false);
  const runtime = cast(state, instance);
  assert.equal(runtime.castCount, 0);
  assert.equal(state.activeEffects.length, 0);
  near(state.mana, getStats(state).manaCap, 'failed cast pays no mana');
  state.rage.value = 5;
  state.rage.lastGain = state.elapsed;
  cast(state, instance);
  assert.equal(runtime.castCount, 1);
  assert.equal(liveActiveEffects(state).length, 1);
  assert.equal(canCastActiveEffect(state, instance, 20, 0), false);
  assert.equal(castActiveEffect(state, instance, 20, 0), null);
});

test('Berserk multiplies existing more pools and grants no spell hit damage or cast speed', () => {
  const {state, instance} = setup();
  const before = getStats(state);
  cast(state, instance);
  const after = getStats(state);
  near(after.skillMultiplier / before.skillMultiplier, 1.2, 'attack damage more');
  near(before.interval / after.interval, 1.2, 'attack speed more');
  const stats = {attackSpeedMorePct: .4, movementSpeedMorePct: .2, lessDamageTaken: .1};
  applyActiveEffectStats(state, stats);
  near(1 + stats.attackSpeedMorePct, 1.4 * 1.2);
  near(1 + stats.movementSpeedMorePct, 1.2 * 1.3);
  near(1 - stats.lessDamageTaken, .9 * .81);

  const spell = setup('fireball', {quality: 20});
  const spellBefore = getStats(spell.state);
  cast(spell.state, spell.instance);
  const spellAfter = getStats(spell.state);
  near(spellAfter.skillMultiplier, spellBefore.skillMultiplier, 'spell damage unchanged');
  near(spellAfter.interval, spellBefore.interval, 'cast speed unchanged');
  near(spellAfter.attackPct - spellBefore.attackPct, .2, 'quality remains attack-only');
});

test('Berserk consumes five Rage in its first second then twenty percent more each second and ends at zero', () => {
  const instance = {id: 'berserk', definitionId: ID};
  const state = {elapsed: 0, rage: {...newRage(), value: 50, lastGain: 0}, activeEffects: []};
  const effect = castActiveEffect(state, instance, 20, 0, {durationFactor: 100});
  assert.ok(effect);
  const step = seconds => {
    for (let time = 0; time < seconds; time += .25) {
      state.elapsed += .25;
      tickBerserkRage(state, .25);
    }
  };
  step(1);
  assert.equal(state.rage.value, 45);
  step(1);
  assert.equal(state.rage.value, 39);
  step(1);
  assert.equal(state.rage.value, 32);
  near(effect.rageLossProgress, .2);
  step(3.25);
  assert.equal(state.rage.value, 0);
  assert.equal(liveActiveEffects(state).length, 0, 'duration support cannot preserve the buff');
});

test('Berserk cooldown waits for depletion and online, offline and saved Rage loss remain identical', () => {
  const {state, instance} = setup();
  const runtime = cast(state, instance);
  assert.equal(runtime.castCount, 1);
  advanceGame(state, 1);
  near(runtime.cooldownRemaining, 5, 'no cooldown recovery during buff');
  assert.equal(state.rage.value, 45);
  const saved = serializeGame(state);
  const online = deserializeGame(saved), offline = deserializeGame(saved);
  assert.deepEqual(online.activeEffects, state.activeEffects);
  const malformed = JSON.parse(saved);
  delete malformed.activeEffects[0].rageLossProgress;
  assert.throws(() => deserializeGame(JSON.stringify(malformed)), /主动效果状态无效/);
  advanceGame(online, 6);
  claimOffline(offline, 6);
  assert.deepEqual(offline.rage, online.rage);
  assert.deepEqual(offline.activeEffects, online.activeEffects);
  assert.deepEqual(offline.gemRuntime[instance.id], online.gemRuntime[instance.id]);
  assert.equal(online.rage.value, 0);
  assert.equal(liveActiveEffects(online).length, 0);
  assert.ok(online.gemRuntime[instance.id].cooldownRemaining > 0);
  assert.ok(online.gemRuntime[instance.id].cooldownRemaining < 5, 'cooldown starts after depletion');
  online.rage = {...newRage(), value: 50, lastGain: online.elapsed};
  const remaining = online.gemRuntime[instance.id].cooldownRemaining;
  advanceGame(online, remaining - .25);
  assert.equal(online.gemRuntime[instance.id].castCount, 1, 'cannot recast during remaining cooldown');
  advanceGame(online, .25);
  assert.equal(online.gemRuntime[instance.id].castCount, 2, 'recasts after the full post-buff cooldown');
});
