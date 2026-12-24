import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceGame, createGame, deserializeGame, generateItem, getStats, perform, serializeGame,
} from '../src/core/engine.mjs';
import {applyBase, basesFor} from '../src/items/item-bases.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';

const reload = state => deserializeGame(serializeGame(state));

test('Heavy Strike preserves a stun longer than one second across save and resume', () => {
  const s = createGame('warrior', 1);
  s.level = 100;
  s.zoneId = s.highestZone = 8;
  const maul = generateItem(s, 1, 'normal', 'weapon', 'mace');
  applyBase(maul, basesFor('weapon', 'mace').find(base => base.english === 'Driftwood Maul'));
  maul.sockets=createSocketLayout(['红'],[[0]]);
  s.inventory.push(maul);
  for (const id of [49318, 34666, 15438, 29034, 46756, 57923, 43822, 8500]) {
    const result = perform(s, 'allocate-path', {nodeId: `pob-${id}`});
    assert.ok(result.ok, result.message);
  }
  assert.ok(perform(s, 'equip', {id: maul.id, slot: 'weapon'}).ok);
  const heavy=createGemInstance(s,'heavy',{level:1,quality:0});
  const installed=perform(s,'gem-socket',{slot:'weapon',index:0,id:heavy.id});
  assert.ok(installed.ok,installed.message);
  assert.equal(getStats(s).stunDuration, 2.45);
  const active=equippedGemGroups(s).flatMap(group=>group.active)
    .find(member=>member.instance?.id===heavy.id);
  assert.ok(active);
  gemRuntimeFor(s,active.instance.id).actionTimer=0;

  s.running = true;
  const fighting = reload(s);
  advanceGame(fighting, .25);
  assert.ok(fighting.enemy);
  const stats = getStats(fighting);
  // Armour mitigates most of the typed damage here, so size the dummy
  // from a fraction of it to clear the stun threshold.
  fighting.enemy.maxHp = stats.typedDamage * 1.6;
  fighting.enemy.hp = fighting.enemy.maxHp * .8;
  fighting.enemy.damage = 0;
  fighting.enemy.interval = 10;
  fighting.enemyTimer = 0;
  const expectedStun = .35 * (1 + 2.45);
  let stunned = null;
  for (let seed = 1; seed <= 60 && !stunned; seed++) {
    const candidate = structuredClone(fighting);
    candidate.seed = seed;
    gemRuntimeFor(candidate, heavy.id).actionTimer = stats.interval;
    advanceGame(candidate, .25);
    if (candidate.actionCount === 1 && candidate.enemy?.hp > 0 &&
        Math.abs(candidate.enemy.stun - expectedStun) < 1e-8) stunned = candidate;
  }
  assert.ok(stunned, 'a seeded Heavy Strike hit should stun for the full duration');
  assert.equal(stunned.enemy.stun, expectedStun);
  const resumed = reload(stunned);
  assert.equal(resumed.enemy.stun, stunned.enemy.stun);
  advanceGame(resumed, .25);
  assert.equal(resumed.enemy.stun, stunned.enemy.stun - .25);
  assert.equal(resumed.enemyTimer, stunned.enemyTimer);
});
