import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,generateItem,perform,getStats,serializeGame,deserializeGame} from '../src/core/engine.mjs';
import {createGemInstance,gemInventory} from '../src/skills/gem-instances.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {resolvePobPersistentAuraGem} from '../src/skills/pob-persistent-effect-rules.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {ITEM_BASES,applyBase} from '../src/items/item-bases.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

function prepared(seed=102){
  const state=createGame('witch',seed);
  state.level=100;
  equipGemAttributes(state);
  state.inventory.push(state.equipment.weapon);
  const weaponType=state.equipment.weapon.weaponType;
  const weapon=generateItem(state,100,'normal','weapon',weaponType);
  const base=ITEM_BASES.find(item=>item.slot==='weapon'&&item.weaponType===weaponType&&item.socketLimit>=3);
  assert.ok(base,`no three-socket base for ${weaponType}`);
  applyBase(weapon,base,()=>.5);
  weapon.sockets=createSocketLayout(['白','白','白'],[[0],[1],[2]]);
  state.equipment.weapon=weapon;
  return state;
}

function equipPersistent(state,definitionId,index,{level=20,quality=0}={}){
  const instance=createGemInstance(state,definitionId,{level,quality});
  const result=perform(state,'gem-socket',{slot:'weapon',index,id:instance.id});
  assert.ok(result.ok,`${definitionId}: ${result.message}`);
  return instance;
}

function unsocket(state,index){
  const instanceId=state.equipment.weapon.sockets.gemIds[index];
  const result=perform(state,'gem-unsocket',{slot:'weapon',index});
  assert.ok(result.ok,result.message);
  return instanceId;
}

test('persistent PoE effects activate from equipped gem instances and stop when unsocketed',()=>{
  const state=prepared();
  const baseline=getStats(state);
  const starterIds=gemInventory(state).map(instance=>instance.id);
  const haste=equipPersistent(state,'pob-haste',1);
  const active=getStats(state);

  assert.ok(active.attackSpeed>baseline.attackSpeed);
  assert.equal(active.persistentSkillStatus[haste.id].active,true);
  assert.equal(active.persistentSkillStatus[haste.id].pool,'mana');
  assert.equal(equippedGemGroups(state).flatMap(group=>group.persistent).find(member=>member.instance.id===haste.id).definition.id,'pob-haste');
  assert.deepEqual(gemInventory(state).map(instance=>instance.id),starterIds);

  assert.equal(unsocket(state,1),haste.id);
  assert.equal(getStats(state).attackSpeed,baseline.attackSpeed);
  assert.equal(getStats(state).persistentSkillStatus[haste.id],undefined);
  assert.deepEqual(gemInventory(state).map(instance=>instance.id),[...starterIds,haste.id]);
});

test('each persistent instance retains its own reservation pool and budget status',()=>{
  const state=prepared(103);
  const starterIds=gemInventory(state).map(instance=>instance.id);
  const haste=equipPersistent(state,'pob-haste',1);
  const vitality=equipPersistent(state,'pob-vitality',2);
  assert.ok(perform(state,'gem-reservation',{instanceId:haste.id,pool:'life'}).ok);
  assert.ok(perform(state,'gem-reservation',{instanceId:vitality.id,pool:'mana'}).ok);

  const active=getStats(state);
  assert.equal(gemRuntimeFor(state,haste.id).reservationPool,'life');
  assert.equal(gemRuntimeFor(state,vitality.id).reservationPool,'mana');
  assert.equal(active.persistentSkillStatus[haste.id].pool,'life');
  assert.equal(active.persistentSkillStatus[vitality.id].pool,'mana');
  assert.equal(active.auraReservations[haste.id].pool,'life');
  assert.equal(active.auraReservations[vitality.id].pool,'mana');
  const expectedLifeCost=Math.ceil(active.fullLife*.5/(1+active.lifeReservationEfficiency)-1e-9);
  assert.equal(active.auraReservations[haste.id].cost,expectedLifeCost);
  assert.ok(active.manaCap<getStats(prepared(103)).manaCap);

  const oldVitalityReservation=active.auraReservations[vitality.id];
  assert.ok(perform(state,'gem-reservation',{instanceId:haste.id,pool:'mana'}).ok);
  const moved=getStats(state);
  assert.equal(moved.persistentSkillStatus[haste.id].pool,'mana');
  assert.equal(moved.persistentSkillStatus[vitality.id].pool,'mana');
  assert.equal(moved.auraReservations[vitality.id].cost,oldVitalityReservation.cost);
  assert.equal(gemRuntimeFor(state,vitality.id).reservationPool,'mana');
});

test('instance levels and per-instance reservations survive save and load',()=>{
  const state=prepared(104);
  const haste=equipPersistent(state,'pob-haste',1,{level:17,quality:20});
  const vitality=equipPersistent(state,'pob-vitality',2,{level:12});
  assert.ok(perform(state,'gem-reservation',{instanceId:haste.id,pool:'life'}).ok);
  assert.ok(perform(state,'gem-reservation',{instanceId:vitality.id,pool:'mana'}).ok);
  const expectedStats=getStats(state);

  const restored=deserializeGame(serializeGame(state));
  assert.deepEqual(restored.gemInstances,state.gemInstances);
  assert.deepEqual(restored.gemRuntime,state.gemRuntime);
  assert.deepEqual(restored.equipment.weapon.sockets,state.equipment.weapon.sockets);
  assert.equal(gemRuntimeFor(restored,haste.id).reservationPool,'life');
  assert.equal(gemRuntimeFor(restored,vitality.id).reservationPool,'mana');
  assert.deepEqual(getStats(restored),expectedStats);
  assert.equal(resolvePobPersistentAuraGem('pob-haste',haste.level,haste.quality).reservation.manaPct,.5);
});
