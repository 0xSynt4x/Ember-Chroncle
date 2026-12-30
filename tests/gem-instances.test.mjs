import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GEM_DEFINITIONS,
  createGemInstance,
  gemDefinition,
  gemInstance,
  gemInventory,
  gemLevelCap,
  gemXpForLevel,
  socketGemInstance,
  unsocketGemInstance,
  validateGemInstances,
} from '../src/skills/gem-instances.mjs';

function newState() {
  return {
    sequence: 0,
    gemInstances: {},
    equipment: {
      weapon: {id:'item-weapon',sockets: {colors: ['红', '绿'], gemIds: [null, null], linkGroups: [[0, 1]]}},
      helmet: {id:'item-helmet',sockets: {colors: ['蓝'], gemIds: [null], linkGroups: [[0]]}},
    },
    inventory: [],
  };
}

const socket = (state, item, socketIndex, instanceId) =>
  socketGemInstance(state, {itemId:item.id, socketIndex, instanceId});
const unsocket = (state, item, socketIndex) =>
  unsocketGemInstance(state, {itemId:item.id, socketIndex});

test('static runtime and PoB catalog definitions resolve by ID', () => {
  assert.ok(gemDefinition('fireball'));
  assert.ok(gemDefinition('haste'));
  // The 28 custom mechanic supports (incl. mechanic-trigger-attack and
  // insight) were deleted 2026-12-25; their definitions must not resolve.
  assert.equal(gemDefinition('mechanic-trigger-attack'), null);
  assert.equal(gemDefinition('insight'), null);
  assert.ok(gemDefinition('pob-haste'));
  assert.equal(gemDefinition('missing-gem'), null);
  assert.equal(Object.hasOwn(GEM_DEFINITIONS, 'fireball'), true);
  assert.equal(gemLevelCap('pob-portal'), 1);
  assert.equal(gemXpForLevel(1), 250);
  assert.equal(gemXpForLevel(20), 0);
  assert.throws(() => gemXpForLevel(0), RangeError);
});

test('creation uses state.sequence, independent instance IDs and progression defaults', () => {
  const state = newState();
  const first = createGemInstance(state, 'fireball');
  const second = createGemInstance(state, 'fireball', {level: 4, xp: 100, quality: 20});

  assert.match(first.id, /^gem-[0-9a-f]{8}-[0-9a-f-]{27}-1$/);
  assert.match(second.id, /^gem-[0-9a-f]{8}-[0-9a-f-]{27}-2$/);
  assert.notEqual(first.id, second.id);
  assert.deepEqual({...first, id: 'x'}, {id: 'x', definitionId: 'fireball', level: 1, xp: 0, quality: 0});
  assert.deepEqual({...second, id: 'x'}, {id: 'x', definitionId: 'fireball', level: 4, xp: 100, quality: 20});
  assert.equal(state.sequence, 2);
  assert.equal(gemInstance(state, first.id), first);
  assert.equal(gemInstance(state, 'unknown-instance'), null);
  assert.deepEqual(gemInventory(state), [first, second]);
  assert.equal(validateGemInstances(state), true);
});

test('creation skips occupied sequence IDs and failed options do not allocate IDs', () => {
  const state = newState();
  state.entityNamespace = '123e4567-e89b-42d3-a456-426614174000';
  const occupied = `gem-${state.entityNamespace}-1`;
  state.gemInstances[occupied] = {id: occupied, definitionId: 'fireball', level: 1, xp: 0, quality: 0};

  assert.throws(() => createGemInstance(state, 'unknown-gem'), RangeError);
  assert.throws(() => createGemInstance(state, 'fireball', {level: 0}), RangeError);
  assert.throws(() => createGemInstance(state, 'fireball', {xp: 200000000}), RangeError);
  assert.throws(() => createGemInstance(state, 'fireball', {quality: 21}), RangeError);
  assert.throws(() => createGemInstance(state, 'fireball', {rank: 2}), TypeError);
  assert.throws(() => createGemInstance(state, 'fireball', null), TypeError);
  assert.equal(state.sequence, 0);

  const next = createGemInstance(state, 'fireball');
  assert.equal(next.id, `gem-${state.entityNamespace}-2`);
  assert.equal(state.sequence, 2);
});

test('instance validation enforces level, XP, quality, definition and ID/key boundaries', () => {
  const state = newState();
  const instance = createGemInstance(state, 'fireball', {
    level: 19,
    xp: gemXpForLevel(19) - 1,
    quality: 20,
  });
  assert.equal(validateGemInstances(state), true);
  assert.equal(instance.xp, gemXpForLevel(19) - 1);

  const invalidInstances = [
    {...instance, definitionId: 'unknown-gem'},
    {...instance, id: 'gem-9'},
    {...instance, level: 0},
    {...instance, level: 21},
    {...instance, xp: gemXpForLevel(19) + 1},
    {...instance, quality: -1},
    {...instance, quality: 21},
    {...instance, extra: true},
  ];
  for (const invalid of invalidInstances) {
    state.gemInstances[instance.id] = invalid;
    assert.throws(() => validateGemInstances(state));
  }

  state.gemInstances[instance.id] = {...instance, level: 20, xp: 0};
  assert.equal(validateGemInstances(state), true);
  state.gemInstances[instance.id] = {...instance, level: 20, xp: 1};
  assert.throws(() => validateGemInstances(state), /经验/);

  // Portal is deferred (2026-12-25), so a Portal instance is rejected as
  // unavailable even though its definition and level cap still resolve.
  state.gemInstances[instance.id] = {...instance, definitionId: 'pob-portal', level: 1, xp: 0};
  assert.throws(() => validateGemInstances(state), /暂不开放/);

  // A capped in-scope gem (Empower, cap 3) still enforces zero XP at cap.
  assert.equal(gemLevelCap('pob-support-empower'), 3);
  const cappedDefinition = {...instance, definitionId: 'pob-support-empower', level: 3, xp: 0};
  state.gemInstances[instance.id] = cappedDefinition;
  assert.equal(validateGemInstances(state), true);
  state.gemInstances[instance.id] = {...cappedDefinition, xp: 1};
  assert.throws(() => validateGemInstances(state), /经验/);
  state.gemInstances[instance.id] = {...cappedDefinition, level: 4};
  assert.throws(() => validateGemInstances(state), /等级/);
});

test('socket and inventory views track a single reference and replacement returns the old gem', () => {
  const state = newState();
  const first = createGemInstance(state, 'fireball');
  const second = createGemInstance(state, 'pob-haste');
  const weapon = state.equipment.weapon;

  assert.deepEqual(socket(state, weapon, 0, first.id), {
    ok:true, message:'宝石已装入插槽。',
    instanceId: first.id, displacedInstanceId: null, swapped: false,
  });
  assert.deepEqual(weapon.sockets.gemIds, [first.id, null]);
  assert.deepEqual(gemInventory(state), [second]);

  assert.deepEqual(socket(state, weapon, 0, second.id), {
    ok:true, message:'宝石已装入插槽。',
    instanceId: second.id, displacedInstanceId: first.id, swapped: false,
  });
  assert.deepEqual(weapon.sockets.gemIds, [second.id, null]);
  assert.deepEqual(gemInventory(state), [first]);
  assert.equal(validateGemInstances(state), true);
});

test('socketting an already socketed instance atomically swaps its previous socket', () => {
  const state = newState();
  const first = createGemInstance(state, 'fireball');
  const second = createGemInstance(state, 'pob-haste');
  const weapon = state.equipment.weapon;
  socket(state, weapon, 0, first.id);
  socket(state, weapon, 1, second.id);

  const result = socket(state, weapon, 0, second.id);
  assert.deepEqual(result, {ok:true,message:'宝石已装入插槽。',instanceId:second.id,displacedInstanceId:first.id,swapped:true});
  assert.deepEqual(weapon.sockets.gemIds, [second.id, first.id]);
  assert.deepEqual(gemInventory(state), []);
  assert.equal(validateGemInstances(state), true);
});

test('socket exchange crosses equipment layouts and no-op placement preserves references', () => {
  const state = newState();
  const first = createGemInstance(state, 'fireball');
  const second = createGemInstance(state, 'pob-haste');
  const weapon = state.equipment.weapon;
  const helmet = state.equipment.helmet;
  socket(state, weapon, 1, first.id);
  socket(state, helmet, 0, second.id);

  const noOp = socket(state, helmet, 0, second.id);
  assert.deepEqual(noOp, {ok:true,message:'宝石已装入插槽。',instanceId:second.id,displacedInstanceId:null,swapped:false});
  const result = socket(state, weapon, 1, second.id);
  assert.deepEqual(result, {ok:true,message:'宝石已装入插槽。',instanceId:second.id,displacedInstanceId:first.id,swapped:true});
  assert.deepEqual(weapon.sockets.gemIds, [null, second.id]);
  assert.deepEqual(helmet.sockets.gemIds, [first.id]);
  assert.equal(validateGemInstances(state), true);
});

test('unsocketing returns the instance to the derived inventory', () => {
  const state = newState();
  const instance = createGemInstance(state, 'fireball');
  socket(state, state.equipment.weapon, 0, instance.id);

  assert.deepEqual(unsocket(state, state.equipment.weapon, 0), {
    ok:true,message:'宝石已卸回仓库。',instanceId:instance.id,instance,
  });
  assert.deepEqual(state.equipment.weapon.sockets.gemIds, [null, null]);
  assert.deepEqual(gemInventory(state), [instance]);
  assert.deepEqual(unsocket(state, state.equipment.weapon, 0), {
    ok:true,message:'插槽为空。',instanceId:null,instance:null,
  });
});

test('dangling references tolerated as orphans, duplicates fail validation', () => {
  const state = newState();
  const instance = createGemInstance(state, 'fireball');
  state.equipment.weapon.sockets.gemIds = ['missing', null];
  assert.equal(validateGemInstances(state), true);

  state.equipment.weapon.sockets.gemIds = [instance.id, instance.id];
  assert.throws(() => validateGemInstances(state), /重复引用/);
  state.equipment.weapon.sockets.gemIds = [instance.id, null];
  state.equipment.helmet.sockets.gemIds = [instance.id];
  assert.throws(() => validateGemInstances(state), /重复引用/);
});

test('socket operations reject invalid targets and references without partial updates', () => {
  const state = newState();
  const instance = createGemInstance(state, 'fireball');
  const before = JSON.stringify(state);

  assert.equal(socket(state, state.equipment.weapon, 2, instance.id).ok, false);
  assert.equal(socket(state, state.equipment.weapon, 0, 'missing').ok, false);
  assert.match(socketGemInstance(state, {itemId:'missing-item',socketIndex:0,instanceId:instance.id}).message, /目标装备/);
  assert.equal(unsocket(state, state.equipment.weapon, -1).ok, false);
  assert.equal(JSON.stringify(state), before);
});

test('layout, sequence and stale references are validated before mutation', () => {
  const state = newState();
  state.sequence = -1;
  assert.throws(() => validateGemInstances(state), /序列号/);
  assert.throws(() => createGemInstance(state, 'fireball'), /序列号/);
  state.sequence = 0;
  // Orphan reference tolerated (dead gem data, socket clearable by
  // unsocketing) instead of bricking validation/saving.
  state.equipment.weapon.sockets.gemIds = ['missing', null];
  assert.ok(createGemInstance(state, 'fireball').id);
  state.equipment.weapon.sockets.gemIds = undefined;
  state.equipment.helmet.sockets = {colors: ['蓝'], gemIds: [null], links: 1};
  assert.throws(() => validateGemInstances(state));
  state.equipment.helmet.sockets = {colors: ['蓝'], gemIds: [null], linkGroups: [[0, 1]]};
  assert.throws(() => validateGemInstances(state));
});
