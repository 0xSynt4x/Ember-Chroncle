import assert from 'node:assert/strict';
import test from 'node:test';
import {CLASSES} from '../src/core/data.mjs';
import {createGame, deserializeGame, perform, serializeGame} from '../src/core/engine.mjs';
import {createGemInstance, gemDefinition, gemInstance, gemInventory, isGemAvailable, isSealedGemVariant} from '../src/skills/gem-instances.mjs';
import {SKILLS, SUPPORTS} from '../src/skills/skill-data.mjs';
import {post319GemVersion} from '../src/data/version-exclusions.mjs';

test('new characters begin with class-colour requirement-level-1 gems only', () => {
  const classColors = {warrior:['red'], ranger:['green'], witch:['blue'],
    duelist:['red','green'], templar:['red','blue'], shadow:['green','blue'],
    scion:['red','green','blue']};
  const expectedCounts = {warrior:13, ranger:21, witch:17, duelist:34,
    templar:30, shadow:38, scion:51};
  for (const {id: classId} of CLASSES) {
    const pool = [...SKILLS, ...SUPPORTS].filter(gem => gem.unlockLevel === 1
      && isGemAvailable(gem.id) && !isSealedGemVariant(gem.id)
      && !post319GemVersion(gem.id)
      && (gemDefinition(gem.id)?.attributeColors || [])
        .some(color => classColors[classId].includes(color)));
    const state = createGame(classId, 912);
    const item = state.equipment.weapon;
    const instanceId = item.sockets.gemIds[0];
    const warehouse = gemInventory(state);
    assert.equal(warehouse.length, expectedCounts[classId], classId + ' warehouse count');
    assert.deepEqual(new Set(warehouse.map(instance => instance.definitionId)),
      new Set(pool.map(gem => gem.id)), classId + ' warehouse pool');
    assert.ok(warehouse.every(instance => instance.level === 1 && instance.quality === 0),
      classId + ' all level 1');
    assert.equal(Object.keys(state.gemInstances).length, pool.length + 1);
    assert.equal(gemInstance(state, instanceId).definitionId, state.skillId);
    assert.deepEqual(item.sockets.linkGroups, [[0, 1]]);
  }
  // Witch regression: blue requirement-level-1 actives, not just 4 supports,
  // and no red/green gems.
  const witch = createGame('witch', 912);
  const activeIds = new Set(SKILLS.map(gem => gem.id));
  assert.ok(gemInventory(witch).filter(instance => activeIds.has(instance.definitionId)).length >= 10);
  assert.ok(gemInventory(witch).every(instance =>
    gemDefinition(instance.definitionId).attributeColors.includes('blue')));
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
