import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceGame,
  claimOffline,
  createGame,
  deserializeGame,
  generateItem,
  getStats,
  perform,
  serializeGame,
} from '../src/core/engine.mjs';
import {applyBase, ITEM_BASES} from '../src/items/item-bases.mjs';
import {socketLimit, validateSockets} from '../src/items/sockets.mjs';
import {createSocketLayout, socketGroups} from '../src/items/socket-layout.mjs';
import {POB_UNIQUES, pobUniqueStats} from '../src/items/pob-uniques.mjs';
import {grantCorruption} from '../src/items/corruption.mjs';
import {GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {createGemInstance, gemInventory} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {resolvePobSupportCandidates} from '../src/skills/pob-support-eligibility.mjs';

const roundTrip = state => deserializeGame(serializeGame(state));

function act(state, type, parameters = {}) {
  const result = perform(state, type, parameters);
  assert.ok(result.ok, type + ': ' + result.message);
  return result;
}

function reject(state, type, parameters = {}) {
  const before = structuredClone(state);
  const result = perform(state, type, parameters);
  assert.equal(result.ok, false, type);
  assert.deepEqual(state, before, type);
}

function unique(state, name, slot) {
  const definition = POB_UNIQUES.find(item => item.english === name);
  assert.ok(definition, 'missing unique fixture: ' + name);
  const itemSlot = slot ?? (definition.slot === 'ring' ? 'ring1' : definition.slot);
  return generateItem(state, 100, 'unique', itemSlot, definition.weaponType, definition.id);
}

function makeCharacter({
  classId = 'duelist',
  seed = 719,
  layouts = {weapon: {colors: ['白', '白'], groups: [[0, 1]]}},
  assignments = [],
} = {}) {
  const state = createGame(classId, seed);
  state.level = 100;
  state.autoFlask = false;
  equipGemAttributes(state);
  state.gemInstances = {};
  state.gemRuntime = {};

  for (const [slot, layout] of Object.entries(layouts)) {
    const item = slot === 'weapon'
      ? state.equipment.weapon
      : generateItem(state, 1, 'normal', slot);
    item.sockets = createSocketLayout(layout.colors, layout.groups);
    state.equipment[slot] = item;
  }

  for (const assignment of assignments) {
    placeGem(state, assignment.slot, assignment.socketIndex, assignment.definitionId, assignment);
  }
  state.playerHp = getStats(state).maxHp;
  state.mana = getStats(state).manaCap;
  return state;
}

function placeGem(state, slot, socketIndex, definitionId, options = {}) {
  const instance = createGemInstance(state, definitionId, {
    level: options.level ?? 1,
    xp: options.xp ?? 0,
    quality: options.quality ?? 0,
  });
  act(state, 'gem-socket', {slot, index: socketIndex, id: instance.id});
  return instance;
}

function supportCandidates(group) {
  return group.supports.flatMap(member => member.instance && member.definition ? [{
    definitionId: member.definition.id,
    instanceId: member.instance.id,
    effectiveLevel: member.instance.level,
    order: [member.socketIndex],
  }] : []);
}

test('unique socket limits, colors, and fixed layouts survive save and load', () => {
  const state = createGame('witch', 42);
  state.level = 100;
  state.currency.chromatic = 4;
  const crown = state.equipment.helmet = unique(state, 'Crown of the Tyrant');

  assert.equal(socketLimit(crown), 1);
  assert.equal(crown.sockets.colors.length, 1);
  crown.sockets.colors[0] = '蓝';
  // No deterministic socket channel; fixed count/link reject orbs.
  reject(state, 'socket', {id: 'add'});
  state.currency.jeweller = 1; state.currency.fusing = 1;
  reject(state, 'craft', {id:crown.id, currency:'jeweller'});
  reject(state, 'craft', {id:crown.id, currency:'fusing'});

  // Socket colour drives the crown's element; chromatic orbs reroll
  // it through crafting (red/green/blue only, white from Vaal).
  for (const [color, key, min, max] of [
    ['蓝', 'lightning', 16, 144],
    ['红', 'fire', 64, 96],
    ['绿', 'cold', 56, 88],
    ['蓝', 'lightning', 16, 144],
  ]) {
    crown.sockets.colors[0] = color;
    const stats = pobUniqueStats(crown, state).global;
    assert.deepEqual(Object.keys(stats).filter(field => field.endsWith('Min')), [key + 'Min']);
    assert.equal(stats[key + 'Min'], min);
    assert.equal(stats[key + 'Max'], max);
    act(state, 'craft', {id:crown.id, currency:'chromatic'});
    assert.ok(['红','绿','蓝'].includes(crown.sockets.colors[0]));
  }

  assert.equal(state.currency.chromatic, 0);
  assert.deepEqual(roundTrip(state).equipment.helmet.sockets, crown.sockets);
  crown.sockets = createSocketLayout(['蓝', '蓝'], [[0, 1]]);
  assert.throws(() => roundTrip(state), /插槽/);
});

test('quiver implicit and explicit sockets respect corruption limits', () => {
  const state = createGame('ranger', 93);
  state.level = 100;
  const item = unique(state, "Maloney's Mechanism");
  state.inventory.push(item);

  assert.equal(socketLimit(item), 3);
  assert.equal(item.sockets.colors.length, 3);
  item.sockets.colors = ['绿', '绿', '绿'];
  item.corrupted = true;
  assert.deepEqual(roundTrip(state).inventory[0].sockets, item.sockets);

  grantCorruption(state, item, 1);
  assert.equal(item.corruptionMods.length, 1);
  assert.equal(socketLimit(item), 2);
  assert.deepEqual(item.sockets.colors, ['绿', '绿']);
  assert.deepEqual(roundTrip(state).inventory[0].sockets, item.sockets);
});

test('fixed white unique sockets and zero-socket items reject alterations', () => {
  const state = createGame('witch', 74);
  state.level = 100;
  state.currency.chromatic = 2;
  const ring = state.equipment.ring1 = unique(state, "Malachai's Artifice");
  assert.deepEqual(ring.sockets.colors, ['白']);
  reject(state, 'socket', {id: 'paint0'});
  reject(state, 'craft', {id:ring.id, currency:'chromatic'});

  ring.sockets.colors[0] = '蓝';
  assert.throws(() => validateSockets(ring), /插槽/);
  ring.sockets.colors[0] = '白';

  const body = state.equipment.body = unique(state, "Kaom's Heart");
  assert.equal(socketLimit(body), 0);
  assert.equal(body.sockets, undefined);
  state.currency.jeweller = 1;
  reject(state, 'craft', {id:body.id, currency:'jeweller'});
});

test('ordinary equipment bases keep their PoB socket limits', () => {
  const expected = new Map([
    ['weapon', 3],
    ['offhand', 3],
    ['helmet', 4],
    ['body', 6],
    ['gloves', 4],
    ['boots', 4],
  ]);
  const state = createGame('duelist', 46);

  for (const [slot, limit] of expected) {
    const base = ITEM_BASES.find(item => item.slot === slot && item.socketLimit === limit);
    assert.ok(base, 'missing ' + slot + ' base with ' + limit + ' sockets');
    const item = generateItem(state, base.dropLevel, 'normal', slot, base.weaponType);
    applyBase(item, base, () => 0.5);
    assert.equal(socketLimit(item), limit, slot);
  }

  const twoHandedBase = ITEM_BASES.find(item => item.english === 'Corroded Blade');
  const oneHandedBase = ITEM_BASES.find(item => item.english === 'Rusted Spike');
  assert.equal(twoHandedBase.socketLimit, 6);
  assert.equal(oneHandedBase.socketLimit, 3);
});

test('socket orbs reroll count, links and colours through crafting only', () => {
  const state = makeCharacter();
  const body = generateItem(state, 1, 'normal', 'body');
  delete body.sockets;
  state.equipment.body = body;
  state.currency.jeweller = 10;
  state.currency.fusing = 10;
  state.currency.chromatic = 2;

  for (const action of ['add', 'link', 'paint0', 'body'])
    reject(state, 'socket', {id: action});
  act(state, 'craft', {id:body.id, currency:'jeweller'});
  assert.equal(state.currency.jeweller, 9);
  assert.ok(body.sockets.colors.length >= 1);
  assert.ok(body.sockets.colors.length <= socketLimit(body));
  assert.equal(validateSockets(body), undefined);
  act(state, 'craft', {id:body.id, currency:'chromatic'});
  assert.equal(state.currency.chromatic, 1);
  assert.ok(body.sockets.colors.every(color => ['红','绿','蓝'].includes(color)));
  act(state, 'craft', {id:body.id, currency:'fusing'});
  assert.equal(state.currency.fusing, 9);
  assert.equal(validateSockets(body), undefined);
  assert.deepEqual(socketGroups(body).flatMap(group => group.indexes),
    body.sockets.colors.map((_, index) => index));
});

test('gem instances can replace, move between, and leave socket layouts', () => {
  const state = makeCharacter({
    layouts: {weapon: {colors: ['红', '绿'], groups: [[0, 1]]}},
  });
  const fireball = placeGem(state, 'weapon', 0, 'fireball');
  const haste = placeGem(state, 'weapon', 1, 'pob-haste');

  assert.deepEqual(state.equipment.weapon.sockets.gemIds, [fireball.id, haste.id]);
  assert.deepEqual(gemInventory(state), []);

  act(state, 'gem-socket', {slot: 'weapon', index: 0, id: haste.id});
  assert.deepEqual(state.equipment.weapon.sockets.gemIds, [haste.id, fireball.id]);
  act(state, 'gem-unsocket', {slot: 'weapon', index: 0});
  assert.deepEqual(state.equipment.weapon.sockets.gemIds, [null, fireball.id]);
  assert.deepEqual(gemInventory(state).map(instance => instance.id), [haste.id]);

  const restored = roundTrip(state);
  assert.deepEqual(restored.equipment.weapon.sockets, state.equipment.weapon.sockets);
  assert.deepEqual(restored.gemInstances, state.gemInstances);
});

test('PoB skill types determine same-group support eligibility regardless of socket color', () => {
  const state = makeCharacter({
    layouts: {
      weapon: {colors: ['红', '绿'], groups: [[0, 1]]},
      body: {colors: ['蓝', '绿'], groups: [[0, 1]]},
    },
    assignments: [
      {slot: 'weapon', socketIndex: 0, definitionId: 'heavy'},
      {slot: 'weapon', socketIndex: 1, definitionId: 'pob-support-melee-physical-damage'},
      {slot: 'body', socketIndex: 0, definitionId: 'fireball'},
      {slot: 'body', socketIndex: 1, definitionId: 'pob-support-melee-physical-damage'},
    ],
  });
  const [meleeGroup, spellGroup] = equippedGemGroups(state);
  const [heavy] = meleeGroup.active;
  const [fireball] = spellGroup.active;

  assert.equal(meleeGroup.supports[0].qualityBonus, 0);
  assert.deepEqual(
    resolvePobSupportCandidates(GEM_LEVEL_DATA.heavy.skillTypes, supportCandidates(meleeGroup))
      .map(candidate => candidate.definitionId),
    ['pob-support-melee-physical-damage'],
  );
  assert.deepEqual(
    resolvePobSupportCandidates(GEM_LEVEL_DATA.fireball.skillTypes, supportCandidates(spellGroup)),
    [],
  );
  assert.equal(heavy.definition.id, 'heavy');
  assert.equal(fireball.definition.id, 'fireball');
});

test('equipment swaps preserve item layouts and gem instance placement through saves', () => {
  const state = makeCharacter({
    assignments: [{slot: 'weapon', socketIndex: 0, definitionId: 'heavy'}],
  });
  const original = state.equipment.weapon;
  const instanceId = original.sockets.gemIds[0];
  const replacement = generateItem(state, 1, 'normal', 'weapon', original.weaponType);
  replacement.sockets = createSocketLayout(['蓝', '蓝'], [[0], [1]]);
  state.inventory.push(replacement);

  act(state, 'equip', {id: replacement.id});
  assert.ok(state.inventory.includes(original));
  assert.deepEqual(original.sockets.gemIds, [instanceId, null]);
  assert.deepEqual(state.equipment.weapon.sockets.linkGroups, [[0], [1]]);

  const restored = roundTrip(state);
  act(restored, 'equip', {id: original.id});
  assert.equal(restored.equipment.weapon.id, original.id);
  assert.deepEqual(restored.equipment.weapon.sockets.gemIds, [instanceId, null]);
  assert.deepEqual(equippedGemGroups(restored)[0].active.map(member => member.instance.id), [instanceId]);
  assert.deepEqual(restored.inventory.find(item => item.id === replacement.id).sockets, replacement.sockets);
});

test('save validation rejects invalid links, colors, references, duplicate instances, and slots', () => {
  const state = makeCharacter({
    assignments: [{slot: 'weapon', socketIndex: 0, definitionId: 'heavy'}],
  });
  assert.deepEqual(roundTrip(state).gemInstances, state.gemInstances);

  for (const patch of [
    {linkGroups: [[0, 1, 2]]},
    {linkGroups: [[0], [0, 1]]},
    {colors: ['白', '黑']},
  ]) {
    const invalid = structuredClone(state);
    Object.assign(invalid.equipment.weapon.sockets, patch);
    assert.throws(() => roundTrip(invalid), /插槽|连组/);
  }

  // Orphan reference (gem data gone): tolerated so shared-stash
  // equipment taken out stays savable; unsocket clears it.
  const missingInstance = structuredClone(state);
  missingInstance.equipment.weapon.sockets.gemIds[0] = 'gem-missing';
  assert.equal(roundTrip(missingInstance).equipment.weapon.sockets.gemIds[0],
    'gem-missing');

  const duplicateInstance = structuredClone(state);
  duplicateInstance.equipment.weapon.sockets.gemIds[1] = duplicateInstance.equipment.weapon.sockets.gemIds[0];
  assert.throws(() => roundTrip(duplicateInstance), /重复引用/);

  const invalidSlot = structuredClone(state);
  invalidSlot.socketSlot = 'belt';
  assert.throws(() => roundTrip(invalidSlot), /插槽部位/);
});

test('online and offline settlement advance the same equipped gem instances', () => {
  const state = makeCharacter({
    layouts: {weapon: {colors: ['白', '白'], groups: [[0], [1]]}},
    assignments: [
      {slot: 'weapon', socketIndex: 0, definitionId: 'fireball'},
      {slot: 'weapon', socketIndex: 1, definitionId: 'heavy'},
    ],
  });
  state.running = true;
  advanceGame(state, 0.25);
  assert.ok(state.enemy);
  Object.assign(state.enemy, {
    hp: 1_000_000_000,
    maxHp: 1_000_000_000,
    damage: 0,
    interval: 10,
  });
  state.playerHp = getStats(state).maxHp;
  state.mana = getStats(state).manaCap;

  const online = structuredClone(state);
  const offline = structuredClone(state);
  for (let index = 0; index < 40; index++) advanceGame(online, 0.25);
  claimOffline(offline, 10);

  assert.deepEqual(offline.gemRuntime, online.gemRuntime);
  assert.deepEqual(offline.gemInstances, online.gemInstances);
  assert.equal(offline.elapsed, online.elapsed);
  assert.equal(offline.mana, online.mana);
  assert.equal(offline.kills, online.kills);
  assert.equal(offline.enemy.hp, online.enemy.hp);
  assert.equal(offline.enemy.directDamage, online.enemy.directDamage);
  assert.ok(Object.values(online.gemRuntime).some(runtime => runtime.castCount > 0));
});
