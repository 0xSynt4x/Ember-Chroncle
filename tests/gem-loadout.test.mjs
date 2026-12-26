import assert from 'node:assert/strict';
import test from 'node:test';
import {SLOTS} from '../src/core/data.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {
  POB_GEM_DEFINITIONS,
  POB_GEM_DEFINITION_COUNTS,
} from '../src/data/pob-gem-definitions.mjs';
import {createGemInstance, isGemAvailable, validateGemInstances} from '../src/skills/gem-instances.mjs';
import {activeGemOrder, equippedGemGroups, supportedActiveGems, validateGemLoadout} from '../src/skills/gem-loadout.mjs';

function emptyEquipment() {
  return Object.fromEntries(SLOTS.map(({id}) => [id, null]));
}

function instance(id, definitionId, quality = 0) {
  return {id, definitionId, level: 1, xp: 0, quality};
}

test('runtime definitions cover all source records and preserve both hybrid roles', () => {
  assert.equal(POB_GEM_DEFINITIONS.length, 822);
  const phaseCounts = Object.fromEntries(
    ['in-scope', 'deferred', 'user-deferred'].map(phaseStatus => [
      phaseStatus,
      POB_GEM_DEFINITIONS.filter(definition => definition.phaseStatus === phaseStatus).length,
    ]),
  );
  // 682/136 includes the 7 link gems (6 link actives + Frigid Bond) moved
  // from deferred to in-scope when link gems were wired (2026-12-26 user
  // decision, see src/skills/gem-scope.mjs); the definition rows were
  // hand-marked pending regeneration from the locked PoB snapshot.
  assert.deepEqual(phaseCounts, {
    'in-scope': 682,
    deferred: 136,
    'user-deferred': 4,
  });
  assert.equal(POB_GEM_DEFINITION_COUNTS.phaseStatusCounts['in-scope'], phaseCounts['in-scope']);
  assert.equal(POB_GEM_DEFINITION_COUNTS.completionDenominator, 477);
  const hybrid = POB_GEM_DEFINITIONS.find(definition =>
    definition.roles.includes('active') && definition.roles.includes('support'));
  assert.ok(hybrid);
  assert.equal(hybrid.definitionCategory, 'support-hybrid');
  assert.equal(isGemAvailable(hybrid.id), hybrid.phaseStatus === 'in-scope');
});

test('equipped active gems follow equipment, socket and link-group order', () => {
  const state = {
    sequence: 3,
    gemInstances: {
      'gem-1': instance('gem-1', 'split', 2),
      'gem-2': instance('gem-2', 'projectiles'),
      'gem-3': instance('gem-3', 'fireball', 3),
    },
    inventory: [],
    equipment: emptyEquipment(),
  };
  state.equipment.weapon = {
    id: 'weapon-1',
    sockets: createSocketLayout(['绿', '红', '蓝'], [[0, 1], [2]]),
  };
  state.equipment.offhand = {
    id: 'offhand-1',
    sockets: createSocketLayout(['蓝'], [[0]]),
  };
  state.gemInstances['gem-4'] = instance('gem-4', 'lightning');
  state.equipment.offhand.sockets.gemIds[0] = 'gem-4';
  state.equipment.weapon.sockets.gemIds[0] = 'gem-1';
  state.equipment.weapon.sockets.gemIds[1] = 'gem-2';
  state.equipment.weapon.sockets.gemIds[2] = 'gem-3';
  state.sequence = 4;

  const groups = equippedGemGroups(state);
  assert.deepEqual(groups.map(group => [group.equipmentSlot, group.start]), [
    ['weapon', 0], ['weapon', 2], ['offhand', 0],
  ]);
  assert.deepEqual(activeGemOrder(state).map(active => active.instance.id), ['gem-1', 'gem-3', 'gem-4']);
  assert.equal(groups[0].members[0].qualityBonus, 10);
  assert.equal(groups[1].members[0].qualityBonus, 10);
  assert.deepEqual(supportedActiveGems(groups[0], () => true).map(pair => [
    pair.activeInstanceId, pair.supportInstanceId, pair.valid,
  ]), [['gem-1', 'gem-2', true]]);
  assert.equal(validateGemLoadout(state), true);
});

test('a dual-role definition creates active and support sources in one link group', () => {
  const hybrid = POB_GEM_DEFINITIONS.find(definition =>
    definition.roles.includes('active') && definition.roles.includes('support') && definition.phaseStatus === 'in-scope');
  const state = {
    sequence: 0,
    gemInstances: {},
    inventory: [],
    equipment: emptyEquipment(),
  };
  const gem = createGemInstance(state, hybrid.id);
  const item = {id: 'weapon-1', sockets: createSocketLayout(['白'], [[0]])};
  item.sockets.gemIds[0] = gem.id;
  state.equipment.weapon = item;

  const group = equippedGemGroups(state)[0];
  assert.equal(group.active.length, 1);
  assert.equal(group.supports.length, 1);
  assert.deepEqual(group.sources.map(source => source.id.split(':').at(-1)), ['active', 'support']);
});

test('deferred definitions cannot create or validate a playable instance', () => {
  const deferred = POB_GEM_DEFINITIONS.find(definition => definition.phaseStatus !== 'in-scope');
  assert.ok(deferred);
  assert.equal(isGemAvailable(deferred.id), false);
  const state = {sequence: 0, gemInstances: {}, inventory: [], equipment: emptyEquipment()};
  assert.throws(() => createGemInstance(state, deferred.id), /暂不开放/);
  state.gemInstances['gem-1'] = instance('gem-1', deferred.id);
  assert.throws(() => validateGemInstances(state), /暂不开放/);
});

test('legacy socket records are rejected instead of synthesized into link groups', () => {
  const state = {
    sequence: 1,
    gemInstances: {'gem-1': instance('gem-1', 'split')},
    inventory: [],
    equipment: emptyEquipment(),
  };
  state.equipment.weapon = {id: 'weapon-1', sockets: {colors: ['绿'], links: 1}};
  assert.throws(() => equippedGemGroups(state), /布局无效|必须是数组/);
});

