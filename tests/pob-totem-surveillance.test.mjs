import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, claimOffline, createGame, deserializeGame, getStats, perform, serializeGame} from '../src/core/engine.mjs';
import {outgoing} from '../src/combat/defense.mjs';
import {tickAllies, woundAlly} from '../src/combat/allies.mjs';
import {SPECTRE_CATALOG} from '../src/data/spectre-catalog.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {grantMechanicGem} from './mechanic-sources.mjs';
import {setGemInstanceProgress} from './support-fixtures.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';

const CAUSTIC_SPECTRE='Metadata/Monsters/Bandits/BanditBowPoisonArrow';
const CAUSTIC_ACTION='MonsterCausticArrowAtAnimationSpeed';

const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-7);
const reload=state=>deserializeGame(serializeGame(state));

function actionTimer(state,value){
  const active=equippedGemGroups(state).flatMap(group=>group.active).find(member=>member.instance);
  assert.ok(active,'an active gem instance is required');
  gemRuntimeFor(state,active.instance.id).actionTimer=value;
}

function action(state,type,payload){
  const result=perform(state,type,payload);
  assert.ok(result.ok,type+': '+result.message);
}

function surveillanceEncounter(seed=544){
  const state=createGame('duelist',seed);
  state.level=100;
  equipGemAttributes(state);
  action(state,'allocate-path',{nodeId:'pob-544'});
  grantMechanicGem(state,'ally','totem');
  state.running=true;
  state.autoFlask=false;
  state.stunTimer=60;
  advanceGame(state,.25);
  Object.assign(state.enemy,{hp:1e9,maxHp:1e9,interval:10,damage:1});
  advanceGame(state,4.25);
  assert.equal(state.allies.units.filter(unit=>unit.kind==='totem'&&unit.hp>0).length,2);
  resetTarget(state);
  return state;
}

function resetTarget(state){
  Object.assign(state.enemy,{hp:1e9,maxHp:1e9,interval:10,damage:1,actions:0,
    ailments:[],shock:0,shockTime:0,directDamage:0,dotDamage:0,cullDamage:0});
  state.enemyTimer=0;
  actionTimer(state,0);
  state.lastHit=null;
  state.stunTimer=0;
  for(const unit of state.allies.units)unit.timer=0;
}

function withTotemCount(source,count){
  const state=structuredClone(source);
  state.allies.units=state.allies.units.filter(unit=>unit.kind==='totem').slice(0,count);
  state.allies.ready=state.elapsed+100;
  return state;
}

function enemyDamage(state,count,kind){
  const sample=withTotemCount(state,count);
  const stats=getStats(sample);
  return kind==='dot'
    ?outgoing(sample,sample.enemy,100,null,'ignite',stats,undefined,false,0,'fire')
    :outgoing(sample,sample.enemy,100,{physical:1},undefined,stats);
}

function playerHit(source,count){
  const state=withTotemCount(source,count);
  const stats=getStats(state);
  actionTimer(state,stats.interval);
  state.seed=20000;
  advanceGame(state,.25);
  assert.equal(state.lastHit?.at,state.elapsed);
  return state.lastHit.amount;
}

function totemHit(source,count,withPassive){
  const state=withTotemCount(source,count);
  for(const unit of state.allies.units){unit.timer=1.4;unit.travel=0;}
  const stats=getStats(state);
  if(!withPassive)stats.enemyDamageTakenPctPerTotem=0;
  const damageBefore=state.allies.damage;
  tickAllies(state,stats,()=>{});
  return state.allies.damage-damageBefore;
}

function damagingAilmentTick(source,count){
  const state=withTotemCount(source,count);
  state.stunTimer=60;
  state.enemy.ailments=[{kind:'ignite',rate:100,remaining:2,damageType:'fire',sourceUnitId:999}];
  state.enemy.dotDamage=0;
  advanceGame(state,.25);
  return state.enemy.dotDamage;
}

function summonedCompanionEncounter(seed=2718){
  const state=createGame('duelist',seed);
  state.level=100;
  equipGemAttributes(state);
  action(state,'allocate-path',{nodeId:'pob-544'});
  action(state,'skill',{skillId:'summon'});
  state.playerHp=getStats(state).maxHp;
  state.mana=getStats(state).manaCap;
  state.running=true;
  state.autoFlask=false;
  advanceGame(state,.25);
  Object.assign(state.enemy,{hp:1e9,maxHp:1e9,interval:10,damage:1});
  advanceGame(state,4.25);
  assert.ok(state.allies.mode==='minion'&&state.allies.units.length>0,
    'the current minion skill automatically deploys its minions');
  return state;
}

function summonedCompanionHit(source,withPassive){
  const companionState=summonedCompanionEncounter();
  const totemState=withTotemCount(source,1);
  companionState.allies.units=[companionState.allies.units[0],totemState.allies.units[0]];
  companionState.allies.units[0].timer=1;
  companionState.allies.units[0].travel=0;
  companionState.allies.units[1].timer=0;
  companionState.allies.units[1].travel=0;
  const stats=getStats(companionState);
  if(!withPassive)stats.enemyDamageTakenPctPerTotem=0;
  const before=companionState.allies.damage;
  tickAllies(companionState,stats,()=>{});
  return companionState.allies.damage-before;
}

function summonedCompanionDot(){
  const state=createGame('scion',31415);
  state.level=100;
  equipGemAttributes(state);
  action(state,'allocate-path',{nodeId:'pob-544'});
  action(state,'skill',{skillId:'raise-spectre'});
  setGemInstanceProgress(state,'raise-spectre',{level:20,xp:0});
  action(state,'ally',{id:'spectre',spectreId:CAUSTIC_SPECTRE});
  state.running=true;
  state.autoFlask=false;
  state.playerHp=getStats(state).maxHp;
  state.mana=getStats(state).manaCap;
  advanceGame(state,.25);
  Object.assign(state.enemy,{hp:1e9,maxHp:1e9,damage:0,interval:10});

  let unit=state.allies.units.find(candidate=>candidate.actor===CAUSTIC_SPECTRE);
  for(let step=0;!unit&&step<24;step++){
    advanceGame(state,.25);
    unit=state.allies.units.find(candidate=>candidate.actor===CAUSTIC_SPECTRE);
  }
  assert.ok(unit);
  const actionData=SPECTRE_CATALOG.find(profile=>profile.id===CAUSTIC_SPECTRE)
    .actions.find(entry=>entry.id===CAUSTIC_ACTION);
  assert.ok(actionData);
  unit.actionRules=[actionData];
  unit.actionCycleIndex=0;
  unit.actionReadyAt={};
  unit.accuracy=100;
  unit.timer=0;
  unit.travel=0;
  for(let step=0;step<80&&!state.enemy.ailments.some(effect=>
    effect.sourceActionId===CAUSTIC_ACTION&&effect.kind==='native-dot'&&effect.rate>0);step++){
    advanceGame(state,.25);
  }
  const dot=state.enemy.ailments.find(effect=>effect.sourceActionId===CAUSTIC_ACTION&&
    effect.kind==='native-dot'&&effect.rate>0);
  assert.ok(dot);
  return {state,dot};
}

test('Surveillance scales direct and damage-over-time output by zero, one, or multiple live totems',()=>{
  const state=surveillanceEncounter();
  const direct=[0,1,2].map(count=>enemyDamage(state,count,'direct'));
  const dot=[0,1,2].map(count=>enemyDamage(state,count,'dot'));
  for(const damage of [direct,dot]){
    near(damage[1]/damage[0],1.01);
    near(damage[2]/damage[0],1.02);
  }
  near(playerHit(state,1)/playerHit(state,0),1.01);
  near(playerHit(state,2)/playerHit(state,0),1.02);
  near(damagingAilmentTick(state,2)/damagingAilmentTick(state,0),1.02);
});

test('totem hits benefit once, while deaths, withdrawal, and a new encounter use the live deployed count',()=>{
  const state=surveillanceEncounter();
  for(const count of [1,2]){
    const ordinary=totemHit(state,count,false);
    const exposed=totemHit(state,count,true);
    near(exposed/ordinary,1+count*.01);
  }

  const wounded=withTotemCount(state,2),stats=getStats(wounded);
  const base=enemyDamage(wounded,0,'direct');
  woundAlly(wounded,stats,1e9,wounded.allies.units[0]);
  assert.equal(wounded.allies.units.filter(unit=>unit.kind==='totem'&&unit.hp>0).length,1);
  near(outgoing(wounded,wounded.enemy,100,{physical:1},undefined,getStats(wounded))/base,1.01);
  woundAlly(wounded,getStats(wounded),1e9,wounded.allies.units[0]);
  assert.equal(wounded.allies.units.filter(unit=>unit.kind==='totem'&&unit.hp>0).length,0);
  near(outgoing(wounded,wounded.enemy,100,{physical:1},undefined,getStats(wounded)),base);

  const recalled=surveillanceEncounter();
  action(recalled,'support',{id:'mechanic-ally-totem'});
  assert.equal(recalled.allies.units.length,0);
  near(outgoing(recalled,recalled.enemy,100,{physical:1},undefined,getStats(recalled)),base);

  const switched=withTotemCount(state,1);
  const previousEnemy=switched.enemy;
  switched.enemy.hp=0;
  advanceGame(switched,.25);
  assert.equal(switched.enemy,null);
  advanceGame(switched,.25);
  assert.ok(switched.enemy&&switched.enemy!==previousEnemy);
  assert.equal(switched.allies.units.filter(unit=>unit.kind==='totem'&&unit.hp>0).length,1);
  near(outgoing(switched,switched.enemy,100,{physical:1},undefined,getStats(switched))/
    outgoing({...switched,allies:{...switched.allies,units:[]}},switched.enemy,100,{physical:1},undefined,getStats(switched)),1.01);
});

test('the actual summoned companion hit also receives Surveillance target exposure once',()=>{
  const state=surveillanceEncounter();
  const baseline=summonedCompanionHit(state,false);
  const exposed=summonedCompanionHit(state,true);
  near(exposed/baseline,1.01);

  const forged=summonedCompanionEncounter();
  forged.allies.units[0].damageScale=-1;
  assert.throws(()=>reload(forged),/随从或图腾/);
});

test('a summoned spectre DoT uses the same single target exposure multiplier',()=>{
  const {state,dot}=summonedCompanionDot();
  const stats=getStats(state);
  const baseline=outgoing(state,state.enemy,dot.rate*.25,null,dot.kind,stats,
    undefined,false,0,dot.damageType);
  const exposed=structuredClone(state);
  exposed.allies.units.push({kind:'totem',hp:1});
  const exposedDamage=outgoing(exposed,exposed.enemy,dot.rate*.25,null,dot.kind,getStats(exposed),
    undefined,false,0,dot.damageType);
  near(exposedDamage/baseline,1.01);
});

test('saved exposure state has identical online and offline damage for deployed totems and minion-sourced damage over time',()=>{
  const initial=surveillanceEncounter(1729);
  initial.enemy.ailments=[{kind:'ignite',rate:100,remaining:8,damageType:'fire',sourceUnitId:321}];
  const saved=reload(initial);
  assert.equal(saved.allies.units.filter(unit=>unit.kind==='totem'&&unit.hp>0).length,2);
  const online=structuredClone(saved),offline=structuredClone(saved);
  for(let step=0;step<24;step++)advanceGame(online,.25);
  claimOffline(offline,6);
  assert.deepEqual(offline,online);
  assert.ok(online.enemy.dotDamage>0);
  assert.ok(online.allies.damage>0);
});
