import assert from 'node:assert/strict';
import test from 'node:test';
import {CLASSES} from '../src/core/data.mjs';
import {createGame, deserializeGame, perform, serializeGame} from '../src/core/engine.mjs';
import {createGemInstance, gemInstance, gemInventory} from '../src/skills/gem-instances.mjs';

test('new characters begin with starter gems: class skill equipped plus support gifts', () => {
  for (const {id: classId} of CLASSES) {
    const state = createGame(classId, 912);
    const item = state.equipment.weapon;
    const instanceId = item.sockets.gemIds[0];

    assert.equal(typeof instanceId, 'string');
    assert.equal(Object.keys(state.gemInstances).length, 5); // starter gems decision
    assert.equal(gemInstance(state, instanceId).definitionId, state.skillId);
    assert.deepEqual(item.sockets.linkGroups, [[0, 1]]);
  }
});

test('current saves preserve gem instances and reject malformed instance references', () => {
  const state = createGame('witch', 913);
  const restored = deserializeGame(serializeGame(state));
  assert.deepEqual(restored.gemInstances, state.gemInstances);
  assert.deepEqual(restored.equipment.weapon.sockets, state.equipment.weapon.sockets);

  const invalidInstance = structuredClone(state);
  const instanceId = invalidInstance.equipment.weapon.sockets.gemIds[0];
  invalidInstance.gemInstances[instanceId].quality = 21;
  assert.throws(() => deserializeGame(serializeGame(invalidInstance)), /宝石实例或孔位引用无效/);

  const legacyLayout = structuredClone(state);
  legacyLayout.equipment.weapon.sockets = {colors: ['白', '白'], links: 2};
  assert.throws(() => deserializeGame(serializeGame(legacyLayout)), /插槽或连接无效|宝石实例或孔位引用无效/);
});

test('equipment actions swap and unsocket exact gem instances', () => {
  const state = createGame('witch', 914);
  const originalId = state.equipment.weapon.sockets.gemIds[0];
  const starterInventory = gemInventory(state).map(instance => instance.id);
  const incoming = createGemInstance(state, 'fireball', {level: 3, xp: 17, quality: 4});

  assert.equal(perform(state, 'gem-socket', {slot: 'weapon', index: 0, id: incoming.id}).ok, true);
  assert.equal(state.equipment.weapon.sockets.gemIds[0], incoming.id);
  assert.equal(gemInventory(state).some(instance => instance.id === originalId), true);

  const result = perform(state, 'gem-unsocket', {slot: 'weapon', index: 0});
  assert.equal(result.ok, true);
  assert.equal(state.equipment.weapon.sockets.gemIds[0], null);
  assert.deepEqual(gemInventory(state).map(instance => instance.id).sort(), [...starterInventory, originalId, incoming.id].sort());
  assert.deepEqual(deserializeGame(serializeGame(state)).gemInstances, state.gemInstances);
});
