import test from 'node:test';
import assert from 'node:assert/strict';
import {monsterBaseArmour,monsterBaseEvasion,monsterBaseAccuracy,monsterBaseExperience,hitChanceVsEvasion,armourReductionVsHit,bossResistance,monsterConversionMore} from '../src/data/monster-data.mjs';
import {enemyDefense,incomingParts} from '../src/combat/defense.mjs';
import {createGame,getStats,monsterStats} from '../src/core/engine.mjs';

test('3.19 base tables armour/evasion/accuracy/experience',()=>{
  assert.equal(monsterBaseArmour(1),16);
  assert.equal(monsterBaseArmour(68),28790);
  assert.equal(monsterBaseEvasion(68),4739);
  assert.equal(monsterBaseAccuracy(83),518);
  assert.equal(monsterBaseExperience(68),10255);
});
test('hit chance and armour formulas are original',()=>{
  assert.ok(Math.abs(hitChanceVsEvasion(518,7860)-1.25*518/(518+Math.pow(7860/5,.9)))<1e-9);
  assert.equal(hitChanceVsEvasion(100000,0),1);
  assert.equal(armourReductionVsHit(5000,1000),.5);
  assert.equal(armourReductionVsHit(1e9,1),.75);
});
test('boss resistance by act part',()=>{
  assert.deepEqual(bossResistance(3,false),{fire:.15,cold:.15,lightning:.15,chaos:.07});
  assert.deepEqual(bossResistance(8,false),{fire:.3,cold:.3,lightning:.3,chaos:.2});
  assert.deepEqual(bossResistance(10,true),{fire:.4,cold:.4,lightning:.4,chaos:.25});
  assert.equal(monsterConversionMore(20),0);
  assert.equal(monsterConversionMore(80),3);
});
test('monster stats carry armour evasion accuracy; incoming is physical base',()=>{
  const s=createGame('shadow',5);
  const stats=monsterStats({level:68,act:10},true,0,true);
  assert.equal(stats.armour,28790);
  assert.equal(stats.evasion,4739);
  assert.equal(stats.accuracy,290);
  const r=getStats(s);
  s.enemy={hp:100,maxHp:100,level:68,act:10,inMap:true,isBoss:true,monsterMods:[],ailments:[]};
  const parts=incomingParts(s,r,1000,false,false);
  assert.ok(parts.attack>0);
  assert.equal(parts.spell,0);
  const def=enemyDefense(s,s.enemy,r);
  assert.equal(def.resistance.fire,.4);
  assert.equal(def.monsterArmour,0);
});
