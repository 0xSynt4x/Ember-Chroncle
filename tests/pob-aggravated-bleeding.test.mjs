import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {advanceGame,createGame,deserializeGame,generateItem,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {ITEM_BASES,applyBase} from '../src/items/item-bases.mjs';
import {passiveStats} from '../src/data/pob-passive-effects.mjs';
import {POB_NODES} from '../src/data/pob-tree-data.mjs';
import {readTree} from '../tools/import-pob-tree.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {socketLayoutWithMainLink} from './socket-fixtures.mjs';
import {linkSupports} from './support-fixtures.mjs';

const nodeIds=[57651,12215];
const source='25% chance to Aggravate Bleeding on targets you Critically Strike with Attacks';
const hitSource='10% chance to Aggravate Bleeding on targets you Hit with Attacks';
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,`${actual} != ${expected}`);

function build({nodes=nodeIds,skillId='cleave',weaponType=skillId==='fireball'?'wand':'axe'}={}){
  const s=createGame(skillId==='fireball'?'witch':'duelist',8127);
  s.level=100;
  const weapon=generateItem(s,1,'normal','weapon',weaponType);
  const base=ITEM_BASES.filter(item=>item.slot==='weapon'&&item.weaponType===weaponType)
    .sort((a,b)=>Object.values(a.requirements||{}).reduce((sum,value)=>sum+value,0)-Object.values(b.requirements||{}).reduce((sum,value)=>sum+value,0))[0];
  assert.ok(base,`Missing test weapon: ${weaponType}`);
  applyBase(weapon,base,()=>0);
  weapon.sockets=socketLayoutWithMainLink(['白']);
  s.inventory.push(weapon);
  const equipped=perform(s,'equip',{id:weapon.id,slot:'weapon'});
  assert.ok(equipped.ok,equipped.message);
  equipGemAttributes(s);
  const main=Object.values(s.gemInstances).find(instance=>instance.definitionId===skillId)
    ??createGemInstance(s,skillId,{level:20});
  main.level=20;
  const socketed=perform(s,'gem-socket',{slot:'weapon',index:0,id:main.id});
  assert.ok(socketed.ok,socketed.message);
  for(const id of nodes){
    const result=perform(s,'allocate-path',{nodeId:`pob-${id}`});
    assert.ok(result.ok,`Could not allocate PoB node ${id}: ${result.message}`);
  }
  const stats=getStats(s);
  s.running=true;
  s.playerHp=stats.maxHp;
  s.mana=stats.manaCap;
  gemRuntimeFor(s,main.id).actionTimer=0;
  s.enemyTimer=0;
  s.enemy={name:'加剧流血测试靶',hp:1e9,maxHp:1e9,damage:0,interval:10,isBoss:false,actions:0,
    ailments:[{kind:'bleed',rate:100,remaining:5}],chill:0,chillTime:0,shock:0,shockTime:0,stun:0,
    startedAt:0,directDamage:0,dotDamage:0,cullDamage:0,moving:false};
  s.deployments.targetAt=0;
  return s;
}

function hitAt(sourceState,seed){
  const s=structuredClone(sourceState);
  s.seed=seed;
  const main=Object.values(s.gemInstances).find(instance=>instance.definitionId===s.skillId);
  assert.ok(main,'expected the selected active gem instance to remain in its equipped group');
  gemRuntimeFor(s,main.id).actionTimer=getStats(s).interval;
  advanceGame(s,.25);
  return s;
}

function nextSeed(seed,count){
  let value=seed|0;
  for(let i=0;i<count;i++){
    value^=value<<13;value^=value>>>17;value^=value<<5;
    value>>>=0;
  }
  return value||1;
}

function findSeed(states,predicate,limit=5000){
  for(let sample=1;sample<=limit;sample++){
    const seed=(sample*7919)>>>0||1;
    const results=states.map(state=>hitAt(state,seed));
    if(predicate(...results,seed))return {seed,results};
  }
  assert.fail(`No deterministic seed matched within ${limit} samples`);
}

function dotTick({aggravated=false,moving=false}={}){
  const s=build();
  s.enemy.ailments[0].aggravated=aggravated;
  s.enemy.moving=moving;
  const main=Object.values(s.gemInstances).find(instance=>instance.definitionId===s.skillId);
  gemRuntimeFor(s,main.id).actionTimer=0;
  advanceGame(s,.25);
  return s.enemy.dotDamage;
}

test('PoB nodes 57651 and 12215 map the attack-critical aggravation modifier, and Bloodletting maps attack hits',(t)=>{
  if(!existsSync(new URL('../PathOfBuilding-dev/src/TreeData/3_29/tree.lua',import.meta.url))){ t.skip('local PoB source snapshot not present'); return; }
  const sourceNodes=Object.values(readTree().nodes);
  const modCache=readFileSync(new URL('../PathOfBuilding-dev/src/Data/ModCache.lua',import.meta.url),'utf8');
  assert.ok(modCache.includes(`c["${source}"]={{}," to Aggravate Bleeding on targets you Critically Strike  "}`),
    'PoB ModCache must retain the exact critical-strike condition');
  assert.deepEqual(sourceNodes.filter(candidate=>candidate.stats?.includes(source)).map(candidate=>candidate.skill).sort((a,b)=>a-b),
    [...nodeIds].sort((a,b)=>a-b),'only the two requested nodes carry this exact PoB source line');
  for(const id of nodeIds){
    const node=POB_NODES.find(candidate=>candidate.pobId===id);
    const original=sourceNodes.find(candidate=>candidate.skill===id);
    assert.ok(node,`Missing PoB node ${id}`);
    assert.ok(original?.stats.includes(source),`PoB source line changed for #${id}`);
    assert.ok(original?.reminderText?.some(line=>line.includes('as though the target was moving')));
    assert.equal(node.description,'攻击暴击时加剧流血几率 +25%');
    assert.deepEqual(node.conditions,[{tags:['攻击'],stats:{aggravateBleedChance:.25}}]);
    assert.equal(node.unsupported,undefined);
    assert.equal(passiveStats(node,{equipment:{}},{tags:['法术']}).aggravateBleedChance,undefined);
    assert.equal(passiveStats(node,{equipment:{}},{tags:['攻击']}).aggravateBleedChance,.25);
    assert.equal(original.name,'Aggravate Bleeding On Critical Strike Chance');
  }
  const bloodlettingSource=sourceNodes.find(candidate=>candidate.skill===26294);
  const bloodletting=POB_NODES.find(candidate=>candidate.pobId===26294);
  assert.ok(bloodlettingSource?.stats.includes(hitSource));
  assert.equal(bloodletting.stats.bleedDotMultiplier,.15,'Bloodletting retains its existing bleed damage');
  assert.deepEqual(bloodletting.conditions,[{tags:['攻击'],stats:{aggravateBleedOnHitChance:.1}}]);
  assert.equal(bloodletting.unsupported,undefined);
  assert.equal(passiveStats(bloodletting,{equipment:{}},{tags:['法术']}).aggravateBleedOnHitChance,undefined);
  assert.equal(passiveStats(bloodletting,{equipment:{}},{tags:['攻击']}).aggravateBleedOnHitChance,.1);
});

test('attack criticals roll once against additive PoB chance and aggravate only active bleeding',()=>{
  const one=build({nodes:[57651]}),both=build();
  near(getStats(one).aggravateBleedChance,.25);
  near(getStats(both).aggravateBleedChance,.5);
  const {results:[single,dual]}=findSeed([one,both],(a,b)=>
    a.lastHit?.crit===true&&b.lastHit?.crit===true&&
    a.enemy.ailments.length===1&&b.enemy.ailments.length===1&&
    a.enemy.ailments[0].aggravated!==true&&b.enemy.ailments[0].aggravated===true
  );
  assert.equal(single.lastHit.crit,true);
  assert.equal(dual.lastHit.crit,true);
  assert.equal(single.enemy.ailments[0].aggravated,undefined);
  assert.equal(dual.enemy.ailments[0].aggravated,true);
  assert.equal(single.seed,dual.seed,'both probabilities consume exactly one deterministic roll');
});

test('noncritical hits, misses, spell criticals and targets without active bleeding do not aggravate',()=>{
  const attack=build();
  const {seed:noncritSeed,results:[noncrit]}=findSeed([attack],hit=>hit.lastHit?.crit===false&&hit.lastHit?.amount>0);
  assert.equal(noncrit.enemy.ailments[0].aggravated,undefined);
  assert.equal(noncrit.seed,nextSeed(noncritSeed,4),'a noncritical hit consumes no aggravation roll');

  const missState=build();
  missState.zoneId=11;
  const missStats=getStats(missState);
  assert.ok(missStats.hitChance<1);
  const {seed:missSeed,results:[miss]}=findSeed([missState],hit=>hit.lastHit===undefined&&hit.enemy.ailments[0].remaining>0);
  assert.equal(miss.enemy.ailments[0].aggravated,undefined);
  assert.equal(miss.seed,nextSeed(missSeed,1),'a miss consumes no critical or aggravation roll');

  const spell=build({skillId:'fireball'});
  near(getStats(spell).aggravateBleedChance,0);
  const {results:[spellCrit]}=findSeed([spell],hit=>hit.lastHit?.crit===true);
  assert.equal(spellCrit.enemy.ailments.find(a=>a.kind==='bleed')?.aggravated,undefined);

  const empty=build();
  empty.enemy.ailments=[];
  const {seed:emptySeed,results:[noBleed]}=findSeed([empty],hit=>hit.lastHit?.crit===true);
  assert.equal(noBleed.enemy.ailments.some(a=>a.aggravated===true),false);
  assert.equal(noBleed.seed,nextSeed(emptySeed,4),'a target without active bleeding consumes no aggravation roll');
});

test('Bloodletting only aggravates existing bleeding on successful attack hits',()=>{
  const control=build({nodes:[]});
  const bloodletting=build({nodes:[26294]});
  near(getStats(bloodletting).aggravateBleedOnHitChance,.1);
  const {results:[plain,hit]}=findSeed([control,bloodletting],(a,b)=>
    a.lastHit?.crit===false&&b.lastHit?.crit===false&&a.lastHit?.amount>0&&b.lastHit?.amount>0&&
    a.enemy.ailments[0].aggravated!==true&&b.enemy.ailments[0].aggravated===true
  );
  assert.equal(plain.enemy.ailments[0].aggravated,undefined);
  assert.equal(hit.enemy.ailments[0].aggravated,true);
  const restored=deserializeGame(serializeGame(hit));
  assert.deepEqual(restored.enemy.ailments,hit.enemy.ailments);
  const live=structuredClone(hit);
  advanceGame(live,.25);
  advanceGame(restored,.25);
  assert.deepEqual(restored.enemy.ailments,live.enemy.ailments);
  near(restored.enemy.dotDamage,live.enemy.dotDamage);

  const singleBleed=build({nodes:[26294]});
  const multipleBleeds=build({nodes:[26294]});
  multipleBleeds.enemy.ailments.push({kind:'bleed',rate:50,remaining:3});
  const {results:[single,all]}=findSeed([singleBleed,multipleBleeds],(a,b)=>
    a.lastHit?.crit===false&&b.lastHit?.crit===false&&a.lastHit?.amount>0&&b.lastHit?.amount>0&&
    a.enemy.ailments[0].aggravated===true&&b.enemy.ailments.every(ailment=>ailment.aggravated===true)
  );
  assert.equal(single.enemy.ailments.length,1);
  assert.equal(all.enemy.ailments.length,2);
  assert.equal(single.seed,all.seed,'the successful hit roll aggravates all active bleeds together');

  const missedAttack=build({nodes:[26294]});
  missedAttack.zoneId=11;
  assert.ok(getStats(missedAttack).hitChance<1);
  const {results:[miss]}=findSeed([missedAttack],state=>state.lastHit===undefined);
  assert.equal(miss.enemy.ailments[0].aggravated,undefined);

  const spell=build({nodes:[26294],skillId:'fireball'});
  near(getStats(spell).aggravateBleedOnHitChance,0);
  const {results:[spellHit]}=findSeed([spell],state=>state.lastHit?.amount>0);
  assert.equal(spellHit.enemy.ailments[0].aggravated,undefined);

  const noBleed=build({nodes:[26294]});
  noBleed.enemy.ailments=[];
  const {results:[hitWithoutBleeding]}=findSeed([noBleed],state=>state.lastHit?.amount>0);
  assert.equal(hitWithoutBleeding.enemy.ailments.some(ailment=>ailment.aggravated===true),false);

  const newlyAppliedBleed=build({nodes:[26294]});
  newlyAppliedBleed.enemy.ailments=[];
  linkSupports(newlyAppliedBleed,['bleed-support']);
  const {results:[freshBleed]}=findSeed([newlyAppliedBleed],state=>
    state.lastHit?.amount>0&&state.enemy.ailments.some(ailment=>ailment.kind==='bleed')
  );
  assert.equal(freshBleed.enemy.ailments.some(ailment=>ailment.aggravated===true),false);
});

test('aggravated player bleeds deal moving-target damage and survive save/load with their timer and RNG',()=>{
  const base=build();
  const {seed,results:[aggravated]}=findSeed([base],hit=>
    hit.lastHit?.crit===true&&hit.enemy.ailments.length===1&&hit.enemy.ailments[0].aggravated===true
  );
  assert.equal(aggravated.enemy.ailments[0].remaining,4.75);

  const restored=deserializeGame(serializeGame(aggravated));
  assert.equal(restored.seed,aggravated.seed);
  assert.deepEqual(restored.enemy.ailments,aggravated.enemy.ailments);
  const live=structuredClone(aggravated);
  const before=live.enemy.dotDamage;
  advanceGame(live,.25);
  advanceGame(restored,.25);
  assert.equal(restored.seed,live.seed);
  assert.deepEqual(restored.enemy.ailments,live.enemy.ailments);
  near(restored.enemy.dotDamage,live.enemy.dotDamage);
  near(live.enemy.dotDamage-before,dotTick({aggravated:true}));
  near(dotTick({aggravated:true}),dotTick({moving:true}));
  near(dotTick({moving:true})/dotTick(),3);
  assert.equal(live.enemy.ailments[0].remaining,4.5);
  assert.equal(live.enemy.ailments[0].aggravated,true);
});

