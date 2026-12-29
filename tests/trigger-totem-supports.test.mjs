import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, getStats, perform} from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

function setup(definitionIds, seed = 7, classId = 'shadow') {
  const state = createGame(classId, seed);
  state.level = 100;
  equipGemAttributes(state);
  const weapon = state.equipment.weapon;
  weapon.sockets = createSocketLayout(
    Array(definitionIds.length).fill('白'),
    [definitionIds.map((_, index) => index)],
  );
  const instances = definitionIds.map((id, index) => {
    const instance = createGemInstance(state, id);
    instance.level = 20;
    const result = perform(state, 'gem-socket', {slot:'weapon', index, id:instance.id});
    assert.ok(result.ok, result.message);
    return instance;
  });
  state.running = true;
  state.playerHp = getStats(state).maxHp;
  state.mana = getStats(state).manaCap;
  advanceGame(state, .25);
  assert.ok(state.enemy);
  Object.assign(state.enemy, {hp:1e12, maxHp:1e12, damage:0, interval:10, monsterMods:[]});
  state.mana = getStats(state).manaCap;
  return {state, instances};
}

test('Cast On Critical Strike triggers the linked spell and it does not self-cast', () => {
  const {state} = setup(['viper', 'fireball', 'pob-support-cast-on-critical-strike']);
  const before = state.enemy.hp;
  advanceGame(state, 20);
  assert.ok(state.enemy.hp < before, 'attack + triggered spell should deal damage');
  assert.ok(Object.keys(state.triggerReadyAt ?? {}).length > 0, 'trigger should have fired');
});

test('triggered spell alone deals no damage without the attack partner firing crits', () => {
  const {state} = setup(['fireball', 'pob-support-cast-on-critical-strike']);
  const before = state.enemy.hp;
  advanceGame(state, 5);
  assert.equal(state.enemy.hp, before, 'no partner attack: spell stays uncastable');
});

test('Cast While Channelling triggers periodically', () => {
  const {state} = setup(['cyclone', 'fireball', 'pob-support-cast-while-channelling'], 7, 'duelist');
  const before = state.enemy.hp;
  advanceGame(state, 20);
  assert.ok(state.enemy.hp < before);
  assert.ok(Object.keys(state.triggerReadyAt ?? {}).length > 0);
});

test('Spell Totem places a totem that casts the spell', () => {
  const {state, instances} = setup(['fireball', 'pob-support-spell-totem']);
  advanceGame(state, 10);
  const totems = state.deployments.instances.filter(d => d.kind === 'totem');
  assert.ok(totems.length >= 1, 'a totem deployment should exist');
  assert.equal(totems[0].sourceId, instances[0].id);
  assert.equal(totems[0].duration, 8);
  assert.ok(state.enemy.hp < state.enemy.maxHp, 'totem pulses should deal damage');
});

test('Multiple Totems places two at once', () => {
  const {state} = setup(['fireball', 'pob-support-spell-totem', 'pob-support-multiple-totems']);
  advanceGame(state, 10);
  const total = state.deployments.instances
    .filter(d => d.kind === 'totem').reduce((sum, d) => sum + d.count, 0);
  assert.ok(total >= 2, `expected at least 2 totems, got ${total}`);
});

test('Ballista Totem summons ballistae for a bow attack', () => {
  const {state} = setup(['split', 'pob-support-ballista-totem'], 7, 'ranger');
  advanceGame(state, 15);
  const total = state.deployments.instances
    .filter(d => d.kind === 'totem').reduce((sum, d) => sum + d.count, 0);
  assert.ok(total >= 1, 'ballista totem should be placed');
  assert.ok(state.enemy.hp < state.enemy.maxHp);
});
