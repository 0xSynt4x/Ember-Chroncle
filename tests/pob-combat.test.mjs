import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,generateItem,getStats,perform,previewEquipment,runDummy,serializeGame,deserializeGame} from '../src/core/engine.mjs';
import {TREE_NODES} from '../src/core/talent-tree.mjs';
import {convertHit,calculateAilmentRates} from '../src/combat/conversion.mjs';
import {incoming} from '../src/combat/defense.mjs';

const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,`${actual} != ${expected}`);
const dummy=s=>runDummy(s,{seconds:30,boss:false,full:false});

test('PoB 13231 follows the current weapon through the swap preview, combat, and reload',()=>{
  const s=createGame('ranger',741);
  s.level=70;
  const bow=s.equipment.weapon;
  const nodeId=TREE_NODES.find(n=>n.pobId===13231).id;
  assert.ok(perform(s,'allocate-path',{nodeId}).ok);
  const without=()=>({...s,allocated:s.allocated.filter(id=>id!==nodeId)});
  const active=getStats(s),base=getStats(without());
  near(active.attackSpeed-base.attackSpeed,.04);
  assert.ok(active.interval<base.interval);
  const dagger=generateItem(s,1,'normal','weapon','dagger');
  s.inventory.push(dagger);
  const swap=previewEquipment(s,dagger);
  assert.ok(perform(s,'equip',{id:dagger.id}).ok);
  assert.equal(getStats(s).interval,swap.interval);
  assert.equal(getStats(s).interval,getStats(without()).interval);
  assert.deepEqual(dummy(s),dummy(without()));
  assert.ok(perform(s,'equip',{id:bow.id}).ok);
  const copy=deserializeGame(serializeGame(s));
  assert.equal(getStats(copy).interval,active.interval);
  assert.deepEqual(dummy(copy),dummy(s));
});

test('converted hits apply each type once, while damage-over-time multipliers add by ailment',()=>{
  const skill={tags:['攻击','范围'],effects:{convert:{cold:.5}}};
  const result={physicalPct:.2,coldPct:.1,elementalAttackPct:.3,chaosPct:.15,dotMultiplier:.1,
    physicalDotMultiplier:.25,bleedDotMultiplier:.05,chaosDotMultiplier:.2,poisonDotMultiplier:.1};
  const hit=convertHit({physicalBase:100,skill,result});
  near(hit.parts.physical,60);
  near(hit.parts.cold,80);
  const rates=calculateAilmentRates({packets:hit.basePackets,skill,result});
  near(rates.bleed,50*.7*1.2*1.4);
  near(rates.poison,50*.3*1.15*1.4);
});

test('spell suppression halves the elemental and chaos portions of a hit only',()=>{
  const s=createGame('witch',41);
  s.zoneId=8;
  const stats=getStats(s);
  const spell=incoming(s,stats,100,true,false),attack=incoming(s,stats,100,false,true);
  near(incoming(s,stats,100,false,false,true),attack+spell/2);
  near(incoming(s,stats,100,false,true,true),attack);
});
