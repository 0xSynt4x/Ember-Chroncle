import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,claimOffline,createGame,deserializeGame,generateItem,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {ITEM_BASES,applyBase} from '../src/items/item-bases.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {gearStats} from '../src/items/equipment-stats.mjs';
import {SKILLS} from '../src/core/data.mjs';
import {makePobMod,pobModStats} from '../src/items/pob-mods.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const MOD='CullingStrikeOnBleedingEnemiesUber1';
const bleed=()=>({kind:'bleed',rate:1,remaining:5});

function addAxe(state,{cull=false,slot='weapon'}={}){
  const base=ITEM_BASES.find(item=>item.english==='Rusted Hatchet');
  assert.ok(base);
  const item=generateItem(state,100,'normal','weapon','axe');
  applyBase(item,base,()=>0);
  item.rarity='rare';
  item.influences=['elder'];
  if(cull)item.suffixes=[makePobMod(item,MOD,()=>0)];
  state.inventory.push(item);
  const equipped=perform(state,'equip',{id:item.id,slot});
  assert.ok(equipped.ok,equipped.message);
  return item;
}

function build({mainCull=true,offhandCull=false,bleedSupport=false,skillId='cleave'}={}){
  const state=createGame('warrior',1049);
  state.level=100;
  equipGemAttributes(state);
  addAxe(state,{cull:mainCull,slot:'weapon'});
  state.equipment.weapon.sockets=createSocketLayout(['白','白'],[[0,1]]);
  const active=createGemInstance(state,skillId,{level:20});
  const socketed=perform(state,'gem-socket',{slot:'weapon',index:0,id:active.id});
  assert.ok(socketed.ok,socketed.message);
  if(offhandCull)addAxe(state,{cull:offhandCull,slot:'offhand'});
  if(bleedSupport){
    const support=createGemInstance(state,'bleed-support',{level:20});
    const linked=perform(state,'gem-socket',{slot:'weapon',index:1,id:support.id});
    assert.ok(linked.ok,linked.message);
  }
  state.running=true;
  advanceGame(state,.25);
  const stats=getStats(state);
  const hitBase=stats.damage*stats.skillMultiplier*SKILLS.find(skill=>skill.id===skillId).power;
  state.enemy.hp=hitBase*6;
  state.enemy.maxHp=hitBase*50;
  state.enemy.damage=0;
  state.enemy.interval=10;
  state.enemy.ailments=[];
  return state;
}

function hit(state,seed=1,seconds=.25){
  state.seed=seed;
  delete state.lastHit;
  for(const active of equippedGemGroups(state).flatMap(group=>group.active)){
    gemRuntimeFor(state,active.instance.id).actionTimer=getStats(state).interval;
  }
  advanceGame(state,seconds);
  return state;
}

function armActiveSkills(state){
  const interval=getStats(state).interval;
  for(const active of equippedGemGroups(state).flatMap(group=>group.active)){
    gemRuntimeFor(state,active.instance.id).actionTimer=interval;
  }
}

function findHit(state,predicate,limit=10000,seconds=.25){
  for(let sample=1;sample<=limit;sample++){
    const seed=Math.imul(sample,2654435761)>>>0||1;
    const result=structuredClone(state);
    hit(result,seed,seconds);
    if(predicate(result))return result;
  }
  assert.fail(`No matching hit was found in ${limit} deterministic seeds`);
}

test('Elder weapon culling stays local and requires an attack against a bleeding target',()=>{
  const state=build();
  const stats=getStats(state);
  assert.deepEqual(stats.weaponCullBleedingByHand,[.1]);
  assert.equal(stats.cullingStrike,undefined);
  assert.deepEqual(pobModStats(state.equipment.weapon.suffixes[0]),{
    local:{weaponCullBleeding:.1,physicalPct:.3},global:{},
  });
  const unmodified=structuredClone(state.equipment.weapon);
  unmodified.suffixes=[];
  assert.equal(gearStats(state.equipment.weapon,state,true).weapon.damage,
    gearStats(unmodified,state,true).weapon.damage*1.3);

  const noBleed=structuredClone(state);
  noBleed.enemy.ailments=[];
  const ordinary=findHit(noBleed,s=>s.lastHit?.amount>0&&s.enemy?.hp>0);
  assert.equal(ordinary.enemy.cullDamage,0);

  const bleeding=structuredClone(noBleed);
  bleeding.enemy.ailments=[bleed()];
  const culled=findHit(bleeding,s=>s.combatTelemetry.at(-1)?.cull>0);
  assert.ok(culled.lastHit?.amount>0);
  assert.ok(culled.combatTelemetry.at(-1).cull>0);
});

test('a successful attack can apply bleed and use the weapon cull on that same hit',()=>{
  const withBleed=build({bleedSupport:true});
  const withoutCull=build({mainCull:false,bleedSupport:true});
  const firstHit=findHit(withBleed,s=>s.lastHit?.amount>0&&s.enemy?.hp>0&&
    s.enemy.ailments.some(ailment=>ailment.kind==='bleed'&&ailment.remaining>0),500);
  assert.equal(firstHit.combatTelemetry.at(-1)?.cull,undefined,'the hit that applies bleeding does not already qualify');
  const culled=findHit(firstHit,s=>s.combatTelemetry.at(-1)?.cull>0);
  assert.ok(culled.lastHit?.amount>0);
  assert.ok(culled.combatTelemetry.at(-1).cull>0);
  assert.ok(getStats(withoutCull).weaponCullBleedingByHand.every(value=>value===0));
});

test('Berserker prevents weapon culling after a real successful hit below the threshold',()=>{
  const state=build();
  state.enemy.monsterMods=['berserker'];
  state.enemy.ailments=[bleed()];
  const survived=findHit(state,current=>current.lastHit?.amount>0&&current.enemy?.hp>0
    &&current.enemy.hp<current.enemy.maxHp*.1,500);
  assert.equal(survived.enemy.cullDamage,0);
  assert.equal(survived.combatTelemetry.at(-1)?.cull,undefined);
});

test('dual wield rotates main hand and off hand per attempted strike, including misses',()=>{
  const offhandCull=build({mainCull:false,offhandCull:true});
  assert.deepEqual(getStats(offhandCull).weaponCullBleedingByHand,[0,.1]);
  offhandCull.enemy.ailments=[bleed()];
  const afterMain=findHit(offhandCull,s=>s.lastHit?.amount>0&&s.enemy?.hp>0);
  assert.equal(afterMain.weaponSwingIndex,1);
  assert.equal(afterMain.enemy.cullDamage,0);

  const afterOffhand=structuredClone(afterMain);
  const offhandHit=findHit(afterOffhand,s=>s.combatTelemetry.at(-1)?.cull>0);
  assert.equal(offhandHit.weaponSwingIndex,0);

  const misses=build({mainCull:false,offhandCull:true});
  misses.zoneId=misses.bosses.length-1;
  misses.highestZone=misses.bosses.length-1;
  assert.ok(getStats(misses).hitChance<.95);
  const missHp=misses.enemy.hp;
  const miss=findHit(misses,s=>s.weaponSwingIndex===1&&s.enemy.hp===missHp);
  assert.equal(miss.weaponSwingIndex,1,'a missed attempted strike still advances the hand');
});

test('the weapon-local condition does not cull from spells and survives save/offline restoration',()=>{
  const spell=build({skillId:'fireball'});
  spell.enemy.ailments=[bleed()];
  const spellStats=getStats(spell);
  assert.deepEqual(spellStats.weaponCullBleedingByHand,[.1]);
  const cast=hit(spell,15);
  assert.ok(cast.lastHit?.amount>0);
  assert.equal(cast.enemy?.cullDamage||0,0);

  const dual=build({mainCull:false,offhandCull:true});
  dual.enemy.ailments=[bleed()];
  dual.weaponSwingIndex=1;
  armActiveSkills(dual);
  const restored=deserializeGame(serializeGame(dual));
  assert.equal(restored.weaponSwingIndex,1);

  const online=structuredClone(restored);
  const offline=structuredClone(restored);
  advanceGame(online,.25);
  claimOffline(offline,.25);
  for(const key of ['elapsed','seed','weaponSwingIndex','enemy','kills'])assert.deepEqual(offline[key],online[key],key);
  assert.ok(online.combatTelemetry.at(-1)?.cull>0,'the restored off-hand performs the next culling hit');
});
