import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {advanceGame,createGame,generateItem,getStats,perform} from '../src/core/engine.mjs';
import {tickUtility,utilityHit} from '../src/combat/combat-utility.mjs';
import {createCharges,rollChargeEvent} from '../src/combat/charges.mjs';
import {ITEM_BASES,applyBase} from '../src/items/item-bases.mjs';
import {RATIO_STATS,STAT_NAMES,TREE_NODES} from '../src/core/data.mjs';
import {POB_NODES} from '../src/data/pob-tree-data.mjs';
import {shortestTalentRoute} from '../src/core/talent-tree.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {prepareSupportSockets} from './support-fixtures.mjs';

const POB_ID=39657;
const NODE=TREE_NODES.find(node=>node.pobId===POB_ID);

function act(state,type,payload) {
  const result=perform(state,type,payload);
  assert.ok(result.ok,type+': '+result.message);
}

function encounter({classId='templar',skillId='heavy',weaponType='sceptre',supports=[]}={}) {
  const state=createGame(classId,871);
  state.level=100;
  equipGemAttributes(state);
  const allocated=new Set(state.allocated);
  const route=shortestTalentRoute([...allocated],state.classId,NODE.id);
  for(const nodeId of route) {
    if(allocated.has(nodeId))continue;
    act(state,'allocate-path',{nodeId});
    allocated.add(nodeId);
  }
  if(weaponType) {
    const base=ITEM_BASES.find(item=>item.weaponType===weaponType);
    const weapon=generateItem(state,1,'normal','weapon',weaponType);
    applyBase(weapon,base,()=>.5);
    state.inventory.push(weapon);
    act(state,'equip',{id:weapon.id,slot:'weapon'});
  }
  act(state,'skill',{skillId});
  if(supports.length) {
    prepareSupportSockets(state,supports.length);
    for(const id of supports)act(state,'support',{id});
  }
  const stats=getStats(state);
  state.playerHp=stats.maxHp;
  state.mana=stats.manaCap;
  state.autoFlask=false;
  state.running=true;
  advanceGame(state,.25);
  Object.assign(state.enemy,{hp:1e12,maxHp:1e12,interval:100,damage:0,stun:0});
  state.enemyTimer=100;
  delete state.recent.stunEnemy;
  act(state,'orb',{id:'retain'});
  return state;
}

function attack(state,seed,targetHp) {
  const stats=getStats(state);
  state.enemy.hp=state.enemy.maxHp=targetHp;
  state.enemy.stun=0;
  delete state.recent.stunEnemy;
  state.seed=seed;
  state.attackTimer=stats.interval;
  state.mana=stats.manaCap;
  advanceGame(state,.25);
}

test('PoB 3.29 Pain Forger maps the exact melee stun line and keeps its weapon-restricted lines',async()=>{
  const source=await readFile(new URL('../PathOfBuilding-dev/src/TreeData/3_29/tree.lua',import.meta.url),'utf8');
  const sourceLine='10% chance to gain a Power Charge when you Stun with Melee Damage';
  const pob=POB_NODES.find(node=>node.pobId===POB_ID);
  assert.ok(source.includes(sourceLine));
  assert.deepEqual(NODE.stats,{powerChargeOnMeleeStun:.1});
  assert.deepEqual(NODE.conditions.map(condition=>condition.stats),[
    {critChancePct:.6},{stunThresholdReduction:.1},
  ]);
  assert.equal(pob.stats.powerChargeOnMeleeStun,.1);
  assert.ok(!pob.unsupported?.includes(sourceLine));
  assert.equal(STAT_NAMES.powerChargeOnMeleeStun,'近战晕眩敌人时获得暴击球几率');
  assert.ok(RATIO_STATS.includes('powerChargeOnMeleeStun'));
});

test('Pain Forger rolls only on actual player melee stuns and preserves the 10 percent chance',()=>{
  const stats={powerChargeOnMeleeStun:.1};
  const below=createCharges({enabled:true,sources:stats});
  rollChargeEvent(below,'meleeStun',stats,()=>.099999);
  assert.deepEqual(below.stacks.power,[4]);
  const boundary=createCharges({enabled:true,sources:stats});
  rollChargeEvent(boundary,'meleeStun',stats,()=>.1);
  assert.deepEqual(boundary.stacks.power,[]);
  const generic=createCharges({enabled:true,sources:stats});
  rollChargeEvent(generic,'stun',stats,()=>0);
  assert.deepEqual(generic.stacks.power,[],'the passive is not a generic stun source');

  const base=encounter();
  assert.equal(getStats(base).powerChargeOnMeleeStun,.1);
  const targetHp=getStats(base).typedDamage*4;
  const outcomes=new Set();
  for(let seed=1;seed<=400&&outcomes.size<2;seed++) {
    const state=structuredClone(base);
    attack(state,seed,targetHp);
    const stunned=state.recent.stunEnemy===state.elapsed;
    if(stunned)outcomes.add(state.charges.stats.generated);
    else assert.equal(state.charges.stats.generated,0,'seed '+seed);
  }
  assert.deepEqual(outcomes,new Set([0,1]));
});

test('ranged attack stuns and minion freeze do not qualify as melee damage stuns',()=>{
  const ranged=encounter({classId:'ranger',skillId:'split',weaponType:'bow'});
  const rangedStats=getStats(ranged);
  assert.equal(rangedStats.powerChargeOnMeleeStun,.1);
  attack(ranged,1,rangedStats.typedDamage*4);
  assert.equal(ranged.recent.stunEnemy,ranged.elapsed,'control the case with a real ranged stun');
  assert.equal(ranged.charges.stats.generated,0);

  const minion=encounter({skillId:'summon-zombie',supports:['added-cold']});
  minion.seed=1;
  advanceGame(minion,15);
  assert.ok(minion.enemy.stun>0,'a minion cold hit freezes and stuns the enemy');
  assert.equal(minion.recent.stunEnemy,undefined,'the minion did not create a player melee stun event');
  assert.equal(minion.charges.stats.generated,0);
});

test('automatic melee retaliation also grants the Pain Forger power charge on stun',()=>{
  const base=encounter();
  act(base,'retaliation',{id:'crushingFist'});
  const stats={...getStats(base),noCrit:true};
  let stunned=false;
  for(const hp of [500,1000,2000,5000,10000,20000,50000,100000,200000]) {
    const state=structuredClone(base);
    state.enemy.hp=state.enemy.maxHp=hp;
    utilityHit(state,stats,true);
    const rolls=Array(128).fill(0);
    let index=0;
    for(let tick=0;tick<8&&!state.utility.casts;tick++) {
      tickUtility(state,stats,.25,()=>rolls[index++]??0,()=>{});
    }
    if(state.enemy.stun>0) {
      assert.equal(state.charges.stats.generated,1);
      stunned=true;
      break;
    }
  }
  assert.ok(stunned,'a successful melee retaliation stun rolls the passive');
});
