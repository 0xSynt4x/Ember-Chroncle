import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceGame, createGame, getStats} from '../src/core/engine.mjs';
import {createGemInstance, socketGemInstance} from '../src/skills/gem-instances.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';

test('equipped persistent gem instances gain kill experience independently', () => {
  const state = createGame('duelist', 813);
  const weapon = state.equipment.weapon;
  const activeInstanceId = weapon.sockets.gemIds[0];
  const persistent = createGemInstance(state, 'pob-haste');
  const socketed = socketGemInstance(state, {
    itemId: weapon.id,
    socketIndex: 1,
    instanceId: persistent.id,
  });
  assert.equal(socketed.ok, true, socketed.message);

  state.running = true;
  advanceGame(state, 0.25);
  assert.ok(state.enemy, 'starting combat should create its single enemy');
  Object.assign(state.enemy, {hp: 1, maxHp: 1, damage: 0, interval: 10});
  state.mana = getStats(state).manaCap;

  const runtime = gemRuntimeFor(state, activeInstanceId);
  runtime.actionTimer = 100;
  runtime.cooldownRemaining = 0;
  const killsBefore = state.kills;
  for (let tick = 0; tick < 8 && state.kills === killsBefore; tick++) advanceGame(state, 0.25);

  assert.equal(state.kills, killsBefore + 1);
  assert.ok(state.gemInstances[persistent.id].xp > 0);
});
