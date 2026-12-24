import test from 'node:test';
import assert from 'node:assert/strict';
import {SKILLS} from '../src/core/data.mjs';
import {POB_NODES} from '../src/data/pob-tree-data.mjs';
import {canUseWeapon} from '../src/core/class-rules.mjs';
import {advanceGame, claimOffline, createGame, deserializeGame, generateItem, getStats, perform, serializeGame} from '../src/core/engine.mjs';
import {supportBonuses} from '../src/core/systems.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const fieldMedicine = POB_NODES.find(node => node.pobId === 41137);
const reload = state => deserializeGame(serializeGame(state));

function build({multistrike = false} = {}) {
  const state = createGame('scion', 817);
  state.level = 100;
  state.autoFlask = false;

  const skill = SKILLS.find(candidate => candidate.id === 'cleave');
  const weaponType = skill.weapons.find(type => canUseWeapon(state.classId, type));
  state.equipment.weapon = generateItem(state, 1, 'normal', 'weapon', weaponType);
  state.equipment.weapon.sockets=createSocketLayout(multistrike?['白','白']:['白'],multistrike?[[0,1]]:[[0]]);
  equipGemAttributes(state);
  const active=createGemInstance(state,'cleave');
  const socketed=perform(state,'gem-socket',{slot:'weapon',index:0,id:active.id});
  assert.ok(socketed.ok,socketed.message);
  if(multistrike){
    const support=createGemInstance(state,'multistrike',{level:20});
    const linked=perform(state,'gem-socket',{slot:'weapon',index:1,id:support.id});
    assert.ok(linked.ok,linked.message);
  }

  const allocated = perform(state, 'allocate-path', {nodeId:'pob-41137'});
  assert.ok(allocated.ok, allocated.message);
  assert.equal(getStats(state).lifeFlaskChargeOnHit, 1);
  state.flaskCharges = 0;
  state.running = true;
  advanceGame(state, .25);
  Object.assign(state.enemy, {hp:1e7, maxHp:1e7, damage:0, interval:10, evasion:0});
  state.enemyTimer = 10;
  state.lastHit = undefined;
  return state;
}

function hit(state) {
  const active=equippedGemGroups(state).flatMap(group=>group.active)[0];
  assert.ok(active,'the active gem should remain socketed');
  const runtime=gemRuntimeFor(state,active.instance.id);
  runtime.actionTimer=getStats(state).interval;
  runtime.cooldownRemaining=0;
  delete state.lastHit;
  advanceGame(state, .25);
  assert.ok(state.lastHit?.amount > 0, 'the player attack should hit the enemy');
}

test('PoB Field Medicine maps #41137 to one life flask charge on a valid non-critical hit', () => {
  assert.deepEqual(fieldMedicine.stats, {flaskPct:.3, lifeFlaskChargeOnHit:1});
  assert.match(fieldMedicine.description, /命中敌人时生命药剂获得充能 \+1/);

  const state = build();
  let nonCritical;
  for (let seed = 1; seed <= 1024; seed++) {
    const candidate = structuredClone(state);
    candidate.seed = seed;
    hit(candidate);
    if (!candidate.lastHit.crit) {
      nonCritical = candidate;
      break;
    }
  }

  assert.ok(nonCritical, 'a deterministic seed should produce a non-critical hit');
  assert.equal(nonCritical.flaskCharges, 1);
  assert.equal(nonCritical.fieldMedicineReadyAt, nonCritical.lastHit.at + 1);
});

test('repeated hits and rapid attacks grant at most one charge per second, with the existing 30 charge cap', () => {
  const state = build({multistrike:true});
  assert.equal(supportBonuses(state).repeat, 3);

  hit(state);
  assert.equal(state.actionCount, 1);
  assert.equal(state.flaskCharges, 1, 'all three Multistrike hits share one Field Medicine charge interval');
  const readyAt = state.fieldMedicineReadyAt;

  hit(state);
  hit(state);
  hit(state);
  assert.equal(state.elapsed, readyAt - .25);
  assert.equal(state.flaskCharges, 1, 'rapid later hits cannot bypass the one second throttle');

  hit(state);
  assert.equal(state.elapsed, readyAt);
  assert.equal(state.flaskCharges, 2, 'a hit at the next eligible second grants one charge');

  const capped = build();
  capped.flaskCharges = 30;
  hit(capped);
  assert.equal(capped.flaskCharges, 30);
  assert.equal(capped.fieldMedicineReadyAt, capped.lastHit.at + 1);
});

test('Field Medicine throttle persists through save restore and matches online and offline combat', () => {
  const state = build({multistrike:true});
  hit(state);
  const saved = reload(state);
  assert.equal(saved.fieldMedicineReadyAt, state.fieldMedicineReadyAt);
  assert.equal(saved.flaskCharges, state.flaskCharges);

  const online = reload(saved);
  const offline = reload(saved);
  offline.lastSaved = online.lastSaved;
  advanceGame(online, 8);
  claimOffline(offline, 8);
  assert.deepEqual(offline, online);
  assert.ok(online.flaskCharges > saved.flaskCharges);
  assert.doesNotThrow(() => deserializeGame(serializeGame(online)));
});

test('save restore rejects invalid Field Medicine clock values', () => {
  const state = build();
  const raw = JSON.parse(serializeGame(state));
  for (const fieldMedicineReadyAt of [-1, raw.elapsed + 1.01, Number.NaN]) {
    const forged = {...raw, fieldMedicineReadyAt};
    assert.throws(() => deserializeGame(serializeGame(forged)), /战地医术药剂充能时间/);
  }
});
