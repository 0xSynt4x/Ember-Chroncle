import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, generateItem, getStats, perform} from '../src/core/engine.mjs';
import {POB_UNIQUES} from '../src/items/pob-uniques.mjs';
import {TREE_NODES} from '../src/core/data.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';

function encounter(classId, skillId) {
  const state = createGame(classId, 881);
  state.level = 100;
  equipGemAttributes(state);
  if (classId === 'warrior') allocateNearestStrengthNode(state);
  for (const group of equippedGemGroups(state)) {
    for (const active of group.active) {
      if (!active.instance) continue;
      const removed = perform(state, 'gem-unsocket', {slot:group.equipmentSlot, index:active.socketIndex});
      assert.ok(removed.ok, removed.message);
    }
  }
  const body = generateItem(state, 100, 'normal', 'body');
  body.sockets = createSocketLayout(['白'], [[0]]);
  state.equipment.body = body;
  const instance = createGemInstance(state, skillId, {level:20});
  const placed = perform(state, 'gem-socket', {slot:'body', index:0, id:instance.id});
  assert.ok(placed.ok, placed.message);
  const stats = getStats(state);
  assert.equal(stats.gemLayout.mainActive, true);
  state.playerHp = stats.maxHp;
  state.mana = stats.manaCap;
  state.running = true;
  state.autoFlask = false;
  state.enemy = {name:'传奇属性运行时目标',hp:1e8,maxHp:1e8,damage:1,interval:10,isBoss:false,actions:0,
    ailments:[],chill:0,chillTime:0,shock:0,shockTime:0,stun:0};
  return state;
}

function allocateNearestStrengthNode(state) {
  const nodes = new Map(TREE_NODES.map(node => [node.id, node]));
  const start = `start-${state.classId}`;
  const queue = [start];
  const previous = new Map([[start, null]]);
  let target;
  while (queue.length && !target) {
    const id = queue.shift();
    if (nodes.get(id)?.stats?.strength >= 10) {
      target = id;
      break;
    }
    for (const next of nodes.get(id)?.connections ?? []) {
      if (previous.has(next)) continue;
      previous.set(next, id);
      queue.push(next);
    }
  }
  assert.ok(target, 'the warrior tree has a reachable Strength node');
  const path = [];
  for (let id = target; id; id = previous.get(id)) path.push(id);
  for (const nodeId of path.reverse().slice(1)) {
    const allocated = perform(state, 'allocate-path', {nodeId});
    assert.ok(allocated.ok, allocated.message);
  }
}

function readyActiveGem(state) {
  const active = equippedGemGroups(state).flatMap(group => group.active).find(member => member.instance);
  assert.ok(active, 'expected an equipped active gem instance');
  gemRuntimeFor(state, active.instance.id).actionTimer = getStats(state).interval;
}

function equipUnique(state, name) {
  const definition = POB_UNIQUES.find(item => item.english === name);
  assert.ok(definition, name);
  const slot = definition.slot === 'ring' ? 'ring1' : definition.slot;
  const item = generateItem(state, 100, 'unique', slot, definition.weaponType, definition.id);
  state.inventory.push(item);
  const equipped = perform(state, 'equip', {id:item.id,slot});
  assert.ok(equipped.ok, equipped.message);
  return item;
}

test('Brain Rattler grants the imported 5% chance to deal double damage through the hit runtime', () => {
  const state = encounter('warrior', 'cleave');
  const control = structuredClone(state);
  const baseline = getStats(control).doubleDamageChance;
  equipUnique(state, 'Brain Rattler');
  const line = POB_UNIQUES.find(item => item.english === 'Brain Rattler').lines[0];
  assert.equal(line.text, '5% chance to deal Double Damage');
  assert.equal(line.mapped, true);
  assert.equal(getStats(state).doubleDamageChance - baseline, .05);
});

test('The Halcyon and Southbound add their PoB freeze duration to actual automatic hits', () => {
  const state = encounter('ranger', 'ice-shot');
  equipUnique(state, 'The Halcyon');
  assert.equal(getStats(state).freezeDurationPct, .3);
  equipUnique(state, 'Southbound');
  assert.equal(getStats(state).freezeDurationPct, 1.3);

  const stats = getStats(state);
  readyActiveGem(state);
  state.seed = 1;
  advanceGame(state, .25);
  assert.equal(state.lastHit?.at, state.elapsed);
  assert.ok(state.enemy.frozen > 0, 'the selected cold attack should freeze the test target');
  assert.ok(state.enemy.frozen >= 2.3 - 1e-9, `freeze duration ${state.enemy.frozen} should include both unique modifiers`);
});
