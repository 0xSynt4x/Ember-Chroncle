import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, generateItem, getStats, perform} from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

test('Spellslinger triggers linked spells on attack with its own cooldown', () => {
  const state = createGame('scion', 4242);
  state.level = 100;
  equipGemAttributes(state);
  const body = generateItem(state, 1, 'normal', 'body');
  state.inventory.push(body);
  assert.ok(perform(state, 'equip', {id: body.id, slot: 'body'}).ok);
  state.equipment.body.sockets = createSocketLayout(['白', '白'], [[0, 1]]);
  const spellslinger = createGemInstance(state, 'pob-spellslinger', {level: 20});
  const arc = createGemInstance(state, 'lightning', {level: 20});
  assert.ok(perform(state, 'gem-socket', {slot: 'body', index: 0, id: spellslinger.id}).ok);
  assert.ok(perform(state, 'gem-socket', {slot: 'body', index: 1, id: arc.id}).ok);
  const stats = getStats(state);
  state.running = true;
  state.mana = stats.manaCap;
  advanceGame(state, .25);
  Object.assign(state.enemy, {hp: 1e9, maxHp: 1e9, damage: 0, interval: 10});
  advanceGame(state, 3);
  assert.ok(state.spellslingerReadyAt?.[arc.id] > 0, 'linked spell was triggered and is on cooldown');
  assert.ok(state.enemy.hp < 1e9, 'triggered spell dealt damage');
});
