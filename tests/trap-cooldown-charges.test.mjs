// Cooldown traps store 3 uses (PoE original), refilled one by one over
// the recovery-scaled cooldown; throw speed gates the throw rate.
import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, generateItem, getStats, perform,
  serializeGame, deserializeGame} from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

function seismic() {
  const state = createGame('witch', 911);
  state.level = 100;
  equipGemAttributes(state);
  perform(state, 'gem-unsocket', {slot:'weapon', index:0});
  const item = generateItem(state, 60, 'normal', 'body');
  state.inventory.push(item);
  perform(state, 'equip', {id:item.id, slot:'body'});
  state.equipment.body.sockets = createSocketLayout(['白', '白'], [[0, 1]]);
  const instance = createGemInstance(state, 'pob-seismic-trap', {level:20});
  assert.ok(perform(state, 'gem-socket',
    {slot:'body', index:0, id:instance.id}).ok);
  state.running = true;
  state.playerHp = getStats(state).maxHp;
  state.mana = getStats(state).manaCap;
  advanceGame(state, .25);
  Object.assign(state.enemy, {hp:1e12, maxHp:1e12, damage:0, interval:10});
  return {state, instance};
}

test('seismic trap bursts its 3 stored uses then refills one per cooldown', () => {
  const {state, instance} = seismic();
  const runtime = () => state.gemRuntime[instance.id];
  assert.equal(getStats(state).cooldown, 8);
  for (let t = 0; t < 3; t++) {
    state.mana = getStats(state).manaCap;
    advanceGame(state, 1);
  }
  assert.equal(runtime().castCount, 3, 'three stored uses thrown back to back');
  assert.equal(runtime().trapCharges, 0);
  for (let t = 0; t < 5; t++) {
    state.mana = getStats(state).manaCap;
    advanceGame(state, 1);
  }
  assert.equal(runtime().castCount, 3, 'no throw while charges refill');
  state.mana = getStats(state).manaCap;
  advanceGame(state, 1);
  assert.equal(runtime().castCount, 4, 'one charge back after the 8s cooldown');
});

test('trap charges survive a save round-trip and old saves refill to full', () => {
  const {state, instance} = seismic();
  state.mana = getStats(state).manaCap;
  advanceGame(state, 1);
  assert.equal(state.gemRuntime[instance.id].trapCharges, 2);
  state.running = false; state.enemy = null;
  state.deployments.instances = []; state.deployments.targetAt = null;
  const restored = deserializeGame(serializeGame(state));
  assert.equal(restored.gemRuntime[instance.id].trapCharges, 2);
  const raw = JSON.parse(serializeGame(state));
  for (const runtime of Object.values(raw.gemRuntime)) {
    delete runtime.trapCharges;
    delete runtime.trapChargeTimer;
  }
  const legacy = deserializeGame(JSON.stringify(raw));
  assert.equal(legacy.gemRuntime[instance.id].trapCharges, 3);
});
