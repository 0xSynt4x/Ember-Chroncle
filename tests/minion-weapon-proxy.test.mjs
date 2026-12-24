import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame,generateItem,getStats,perform} from '../src/core/engine.mjs';
import {minionCanCast,minionConfigFor} from '../src/combat/allies.mjs';
import {minionEquipmentFor} from '../src/skills/minion-equipment.mjs';
import {MINION_GEM_DATA} from '../src/data/minion-gem-data.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

function castState(skillId,weaponType='sword'){
  const state=createGame('scion',8261);
  state.level=100;
  equipGemAttributes(state);
  state.equipment.weapon=generateItem(state,1,'normal','weapon',weaponType);
  state.equipment.weapon.sockets=createSocketLayout(['白'],[[0]]);
  const instance=createGemInstance(state,skillId,{level:20});
  const socketed=perform(state,'gem-socket',{slot:'weapon',index:0,id:instance.id});
  assert.ok(socketed.ok,socketed.message);
  const selected=perform(state,'skill',{skillId});
  assert.ok(selected.ok,selected.message);
  return state;
}

function rangedArmsSpec(){
  const definition=MINION_GEM_DATA.find(gem=>gem.id==='animate-weapon-ranged-arms');
  assert.ok(definition,'missing Animate Weapon of Ranged Arms catalog entry');
  return {family:definition.sourceFamily,variant:definition.variant,sourceStats:{}};
}

function canCast(state){
  const minionSpec=minionConfigFor(state);
  return minionCanCast(state,{minionSkillActive:true,minionSpec});
}

test('Animate Weapon of Ranged Arms accepts bows and wands but rejects melee weapons',()=>{
  const spec=rangedArmsSpec();
  for(const weaponType of ['bow','wand']){
    const state=castState('animate-weapon',weaponType);
    assert.equal(minionEquipmentFor(state,spec,getStats(state))!==null,true,weaponType+' is a ranged weapon');
  }

  const state=castState('animate-weapon','sword');
  assert.equal(minionEquipmentFor(state,spec,getStats(state))!==null,false,'a melee weapon cannot proxy a ranged animated weapon');
});

test('Animate Guardian requires an actual equipped item',()=>{
  const state=castState('animate-guardian');
  for(const slot of Object.keys(state.equipment))state.equipment[slot]=null;
  assert.equal(canCast(state),false,'an unequipped guardian has no item to animate');

  const helmet=generateItem(state,1,'normal','helmet');
  state.equipment.helmet=helmet;
  assert.equal(canCast(state),true,'an equipped item enables the guardian proxy');

  state.equipment.helmet={...helmet,id:undefined};
  assert.equal(canCast(state),false,'a truthy placeholder is not an equippable item');
});
