import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, deserializeGame, getStats, perform, serializeGame} from '../src/core/engine.mjs';
import {GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {prepareSupportSockets} from './support-fixtures.mjs';

const PERSISTENT_GEMS = [
  {id:'herald-of-agony', reservationPercent:25, classId:'ranger'},
  {id:'herald-of-purity', reservationPercent:25, classId:'duelist'},
  {id:'summon-skitterbots', reservationPercent:35, classId:'witch'},
];

function choose(state, skillId) {
  const result = perform(state, 'skill', {skillId});
  assert.equal(result.ok, true, result.message);
}

function prepared(skillId, classId='witch') {
  const state = createGame(classId, 9301);
  state.level = 100;
  equipGemAttributes(state);
  choose(state, skillId);
  return state;
}

test('the three persistent minion gems apply the PoB reservation ratio at every gem level', () => {
  for (const gem of PERSISTENT_GEMS) {
    const state = prepared(gem.id, gem.classId);
    const rows = GEM_LEVEL_DATA[gem.id].levelRows;
    assert.equal(rows.length, 40, `${gem.id} has the full PoB level table`);
    for (const row of rows) {
      state.gems[gem.id] = {level:row.level, xp:0};
      const stats = getStats(state);
      assert.equal(stats.minionReservation.manaPercent, gem.reservationPercent, `${gem.id} level ${row.level}`);
      assert.equal(stats.minionReservation.mana, Math.ceil(stats.maxMana * gem.reservationPercent / 100 - 1e-9),
        `${gem.id} level ${row.level} reserves the rounded PoB mana share`);
    }
  }
});

test('missing attributes suspend each gem and adding legal attributes restores its reservation', () => {
  for (const gem of PERSISTENT_GEMS) {
    const state = createGame(gem.classId, 9302);
    state.level = 100;
    state.gems[gem.id] = {level:20, xp:0};
    choose(state, gem.id);
    assert.equal(getStats(state).minionReservation.active, false, `${gem.id} pauses while its PoB attributes are unmet`);
    equipGemAttributes(state);
    assert.equal(getStats(state).minionReservation.active, true, `${gem.id} resumes when its attribute requirements are met`);
  }
});

test('supported reservation can exceed the mana budget, then resumes when the multiplier is removed', () => {
  const state = prepared('herald-of-agony', 'ranger');
  const supports = ['divine-sentinel', 'minion-damage', 'fresh-meat', 'brutality'];
  prepareSupportSockets(state, supports.length);
  for (const id of supports) state.gems[id] = {level:20, xp:0};
  for (const id of supports) {
    const result = perform(state, 'support', {id});
    assert.equal(result.ok, true, result.message);
  }
  let stats = getStats(state);
  assert.ok(stats.minionReservation.manaPercent > 100);
  assert.equal(stats.minionReservation.active, false, 'the reservation is suspended when its supported cost exceeds the mana pool');

  const removed = perform(state, 'support', {id:'divine-sentinel'});
  assert.equal(removed.ok, true, removed.message);
  stats = getStats(state);
  assert.ok(stats.minionReservation.manaPercent < 100);
  assert.equal(stats.minionReservation.active, true, 'removing the excessive multiplier restores the reservation');
});

test('Skitterbots maintain both invulnerable minions, chill and shock, and round-trip through saves', () => {
  const state = prepared('summon-skitterbots');
  state.running = true;
  advanceGame(state, 1);
  assert.deepEqual(state.allies.units.map(unit => unit.actor).sort(), ['SkitterbotCold', 'SkitterbotLightning']);
  assert.ok(state.allies.units.every(unit => unit.conditions?.invulnerable));
  assert.ok(state.enemy.chill > 0, 'the chilling bot applies chill to the current enemy');
  assert.ok(state.enemy.shock > 0, 'the shocking bot applies shock to the current enemy');

  const loaded = deserializeGame(serializeGame(state));
  assert.equal(getStats(loaded).minionReservation.active, true);
  assert.deepEqual(loaded.allies.units.map(unit => unit.actor).sort(), ['SkitterbotCold', 'SkitterbotLightning']);
  assert.ok(loaded.enemy.chill > 0);
  assert.ok(loaded.enemy.shock > 0);
});

test('Herald of Agony maintains its crawler only while virulence and reservation remain active', () => {
  const state = prepared('herald-of-agony', 'ranger');
  state.allies.virulence = 1;
  state.allies.virulenceUntil = state.elapsed + 4;
  state.allies.virulenceDecayAt = state.elapsed + 1;
  state.running = true;
  advanceGame(state, 0.5);
  assert.equal(state.allies.units.filter(unit => unit.actor === 'HeraldOfAgonySpiderPlated').length, 1);
  assert.equal(state.allies.units[0].conditions.virulence.stacks, 1);

  const loaded = deserializeGame(serializeGame(state));
  assert.equal(loaded.allies.virulence, state.allies.virulence);
  assert.deepEqual(loaded.allies.units.map(unit => unit.actor), ['HeraldOfAgonySpiderPlated']);

  loaded.allies.virulence = 0;
  advanceGame(loaded, 0.5);
  assert.equal(loaded.allies.units.some(unit => unit.actor === 'HeraldOfAgonySpiderPlated'), false,
    'the crawler leaves when its virulence condition ends');
});

test('Herald of Purity reserves mana and preserves the no-kill summon condition across save/load', () => {
  const state = prepared('herald-of-purity', 'duelist');
  state.running = true;
  advanceGame(state, 1);
  assert.equal(getStats(state).minionReservation.active, true);
  assert.equal(state.allies.units.some(unit => unit.family === 'herald-of-purity'), false,
    'the reservation alone does not summon a Sentinel of Purity before an eligible kill');

  const loaded = deserializeGame(serializeGame(state));
  assert.equal(getStats(loaded).minionReservation.manaPercent, 25);
  assert.equal(getStats(loaded).minionReservation.active, true);
  assert.equal(loaded.allies.units.some(unit => unit.family === 'herald-of-purity'), false);
});
