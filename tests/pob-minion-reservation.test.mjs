import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, deserializeGame, getStats, perform, serializeGame} from '../src/core/engine.mjs';
import {applyAuras, persistentSkillRuntime} from '../src/skills/auras.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';

function selectSkitterbots(state, allocateDexterity) {
  state.level = 20;
  if (allocateDexterity) {
    const allocated = perform(state, 'allocate-path', {nodeId:'pob-32245'});
    assert.equal(allocated.ok, true, allocated.message);
  }
  const selected = perform(state, 'skill', {skillId:'summon-skitterbots'});
  assert.equal(selected.ok, true, selected.message);
}

test('PoB reservation skills reserve mana and automatically maintain their source actors', () => {
  const state = createGame('witch', 7821);
  selectSkitterbots(state, true);
  const stats = getStats(state);

  assert.equal(stats.minionSkillActive, true);
  assert.equal(stats.minionReservationActive, true);
  assert.equal(stats.minionReservation.manaPercent, 35);
  const efficiency = 1 + stats.manaReservationEfficiency;
  assert.equal(stats.minionReservation.mana, Math.ceil(stats.maxMana * .35 / efficiency - 1e-9));
  assert.equal(stats.manaCap, stats.maxMana - stats.minionReservation.mana);

  state.running = true;
  advanceGame(state, 1);
  assert.deepEqual(state.allies.units.map(unit => unit.actor).sort(), [
    'SkitterbotCold', 'SkitterbotLightning',
  ]);
  const loaded = deserializeGame(serializeGame(state));
  assert.equal(getStats(loaded).minionReservation.active, true);
  assert.deepEqual(loaded.allies.units.map(unit => unit.actor).sort(), [
    'SkitterbotCold', 'SkitterbotLightning',
  ]);
});

test('a reservation skill with unmet PoB attribute requirements stays suspended', () => {
  const state = createGame('witch', 7822);
  selectSkitterbots(state, false);
  const stats = getStats(state);

  assert.equal(stats.minionSkillActive, false);
  assert.equal(stats.minionReservationActive, false);
  assert.equal(stats.minionReservation.active, false);
  assert.equal(stats.manaCap, stats.maxMana);
  state.running = true;
  advanceGame(state, 1);
  assert.equal(state.allies.units.length, 0);
});

test('minion and player auras may leave less unreserved mana than a skill costs', () => {
  const state = createGame('witch', 7823);
  state.level = 100;
  const haste = createGemInstance(state, 'pob-haste', {level:20});
  const socketed = perform(state, 'gem-socket', {slot:'weapon', index:1, id:haste.id});
  assert.equal(socketed.ok, true, socketed.message);

  const stats = {
    strength:200, dexterity:200, intelligence:0,
    maxMana:100, manaCap:100, manaCost:30, manaReservationEfficiency:.08,
    elementalDamagePct:0, armor:0, evasionRating:0, accuracy:0, critChance:0,
    resistance:0, dotPct:0, regen:0,
  };
  const persistentSkills = persistentSkillRuntime(state, stats);
  assert.deepEqual(persistentSkills.map(skill => skill.instanceId), [haste.id]);
  applyAuras(state, stats, {available:true,manaPercent:35}, persistentSkills);

  assert.equal(stats.minionReservationActive, true);
  assert.equal(stats.minionReservation.mana, 33);
  assert.equal(stats.auraReservations[haste.id].cost, 47);
  assert.equal(stats.manaCap, 20);
  assert.ok(stats.manaCap < stats.manaCost);
});
