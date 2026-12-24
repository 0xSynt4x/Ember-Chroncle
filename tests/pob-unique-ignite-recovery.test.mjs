import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceGame,claimOffline,createGame,deserializeGame,generateItem,getStats,perform,serializeGame,survivalReport} from '../src/core/engine.mjs';
import {POB_UNIQUES,applyPobUnique} from '../src/items/pob-uniques.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {survivalReportView} from '../src/ui/survival-report-view.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';

const near=(actual,expected,message)=>assert.ok(Math.abs(actual-expected)<1e-7,message||`${actual} != ${expected}`);
const unique=name=>{const def=POB_UNIQUES.find(item=>item.english===name);assert.ok(def,`missing ${name}`);return def;};
const ignited=state=>state.enemy?.ailments?.some(ailment=>ailment.kind==='ignite'&&ailment.rate>0&&ailment.remaining>0);

function installSkillGroup(state,skillId,supports=[]){
  for(const group of equippedGemGroups(state)){
    for(const active of group.active){
      if(!active.instance)continue;
      const removed=perform(state,'gem-unsocket',{slot:group.equipmentSlot,index:active.socketIndex});
      assert.ok(removed.ok,removed.message);
    }
  }
  const body=generateItem(state,100,'normal','body');
  const count=supports.length+1;
  body.sockets=createSocketLayout(Array(count).fill('白'),[Array.from({length:count},(_,index)=>index)]);
  state.equipment.body=body;
  const instances=[createGemInstance(state,skillId,{level:20}),...supports.map(id=>createGemInstance(state,id,{level:20}))];
  for(const [index,instance] of instances.entries()){
    const placed=perform(state,'gem-socket',{slot:'body',index,id:instance.id});
    assert.ok(placed.ok,placed.message);
  }
  return instances[0];
}

function readyActiveGem(state){
  const active=equippedGemGroups(state).flatMap(group=>group.active).find(member=>member.instance);
  assert.ok(active,'expected an equipped active gem instance');
  gemRuntimeFor(state,active.instance.id).actionTimer=getStats(state).interval;
  return active.instance;
}

function character({uniqueName,roll=.5,skillId='fireball',supports=[],seed=7311}){
  const classId=skillId==='cleave'?'warrior':skillId.startsWith('summon-')?'scion':uniqueName==="Xoph's Nurture"?'ranger':'witch';
  const state=createGame(classId,seed);state.level=100;equipGemAttributes(state);
  const fallback=state.equipment.weapon,def=unique(uniqueName);
  const item=generateItem(state,100,'unique','weapon',def.weaponType,def.id);
  applyPobUnique(item,def.id,()=>roll);state.equipment.weapon=item;state.inventory.push(fallback);
  installSkillGroup(state,skillId,supports);
  state.autoFlask=false;
  return {state,item,def};
}

function startArena(state){
  state.running=true;state.mana=getStats(state).manaCap;
  advanceGame(state,.25);assert.ok(state.enemy);
  Object.assign(state.enemy,{hp:1e9,maxHp:1e9,damage:0,interval:10});
  state.enemy.ailments=[];
  state.playerHp=getStats(state).maxHp*.5;
  readyActiveGem(state);
  if(state.lifeLog)state.lifeLog.igniteRecovery=0;
  return state;
}

function advanceUntilIgnited(state,seconds=60){
  const deadline=state.elapsed+seconds;
  while(!ignited(state)&&state.elapsed<deadline)advanceGame(state,.25);
  assert.ok(ignited(state),'the equipped skill or its summons should create an ignite');
}

test('Razor and Xoph ignite recovery lines map to percentage and rolled life stats',()=>{
  const razor=unique('Razor of the Seventh Sun'),xoph=unique("Xoph's Nurture");
  const razorLine=razor.lines.find(line=>line.text==='Recover 1% of Life when you Ignite an Enemy');
  assert.equal(razorLine.mapped,true);assert.deepEqual(razorLine.keys,['lifeOnIgnitePct']);assert.equal(razorLine.scale,.01);
  const xophLine=xoph.lines.find(line=>line.text==='Recover (40-60) Life when you Ignite an Enemy');
  assert.equal(xophLine.mapped,true);assert.deepEqual(xophLine.keys,['lifeOnIgnite']);assert.equal(xophLine.scale,1);
  assert.deepEqual(xophLine.ranges,[{min:40,max:60,step:1}]);
  for(const [roll,expected] of [[0,40],[1,60]]){
    const {state}=character({uniqueName:"Xoph's Nurture",roll,seed:7312});
    assert.equal(getStats(state).lifeOnIgnite,expected);
  }
  const {state:razorBuild}=character({uniqueName:'Razor of the Seventh Sun',skillId:'cleave'});
  near(getStats(razorBuild).lifeOnIgnitePct,.01);
});

test('a player skill heals once on the first ignite, counts actual recovery, and ignores later hits and burn ticks',()=>{
  const {state}=character({uniqueName:'Razor of the Seventh Sun',skillId:'cleave',seed:7313});
  startArena(state);const stats=getStats(state),expected=stats.fullLife*.01;
  advanceUntilIgnited(state);near(state.lifeLog.igniteRecovery,expected);
  const report=survivalReport(state);near(report.igniteRecovery,expected);
  assert.match(survivalReportView(report,value=>value),/点燃回复/);
  state.playerHp=stats.maxHp*.5;
  const credited=state.lifeLog.igniteRecovery;
  readyActiveGem(state);advanceGame(state,.25);
  assert.equal(state.lastHit.at,state.elapsed,'the already-ignited target should still receive a player hit');
  near(state.lifeLog.igniteRecovery,credited);
  state.playerAilments.freeze=1;const dotBefore=state.enemy.dotDamage;
  advanceGame(state,.25);assert.ok(state.enemy.dotDamage>dotBefore,'the ignite should tick');
  near(state.lifeLog.igniteRecovery,credited);
  state.playerAilments.freeze=0;
  const loaded=deserializeGame(serializeGame(state));near(loaded.lifeLog.igniteRecovery,credited);
  const capped=character({uniqueName:'Razor of the Seventh Sun',skillId:'cleave',seed:7321}).state;
  startArena(capped);capped.playerHp=getStats(capped).maxHp;advanceUntilIgnited(capped);
  assert.equal(capped.lifeLog.igniteRecovery,0);
});

test('Xoph rolls 40–60 life, caps at full life, and stops applying after a weapon swap',()=>{
  for(const [roll,expected] of [[0,40],[1,60]]){
    const {state}=character({uniqueName:"Xoph's Nurture",roll,seed:7314+roll});
    startArena(state);state.playerHp=getStats(state).maxHp*.5;advanceUntilIgnited(state);
    near(state.lifeLog.igniteRecovery,expected);
  }
  const capped=character({uniqueName:"Xoph's Nurture",roll:0,seed:7316}).state;
  startArena(capped);capped.playerHp=getStats(capped).maxHp;advanceUntilIgnited(capped);
  assert.equal(capped.lifeLog.igniteRecovery,0);
  const swap=character({uniqueName:"Xoph's Nurture",roll:1,seed:7317}).state;
  assert.equal(getStats(swap).lifeOnIgnite,60);
  const fallback=swap.inventory.find(item=>item.slot==='weapon');
  const changed=perform(swap,'equip',{id:fallback.id,slot:'weapon'});assert.ok(changed.ok,changed.message);
  assert.equal(getStats(swap).lifeOnIgnite,0);
});

test('Elemental Focus prevents the player ignite and its recovery',()=>{
  const {state}=character({uniqueName:"Xoph's Nurture",supports:['elemental-focus'],seed:7318});
  startArena(state);advanceGame(state,30);
  assert.equal(ignited(state),false);assert.equal(state.lifeLog.igniteRecovery,0);
});

test('a summon ignite credits the owner once and offline simulation preserves the recovered amount',()=>{
  const {state}=character({uniqueName:"Xoph's Nurture",roll:0,skillId:'summon-flame-golem',seed:7319});
  startArena(state);advanceUntilIgnited(state);
  const ignite=state.enemy.ailments.find(ailment=>ailment.kind==='ignite'&&ailment.remaining>0);
  assert.ok(state.allies.units.some(unit=>unit.id===ignite.sourceUnitId),'ignite should retain its minion owner');
  near(state.lifeLog.igniteRecovery,40);
  advanceGame(state,.75);near(state.lifeLog.igniteRecovery,40,'repeat summon hits on the burning enemy must not heal again');
  const saved=deserializeGame(serializeGame(state));near(saved.lifeLog.igniteRecovery,40);
  const live=structuredClone(saved),offline=structuredClone(saved);
  claimOffline(offline,10);advanceGame(live,10);
  assert.deepEqual(offline,live);near(survivalReport(offline).igniteRecovery,offline.lifeLog.igniteRecovery);
  assert.ok(offline.lifeLog.igniteRecovery>=40,'new ignites after the prior ailment expires can recover again');
});

test('unignited saved Xoph builds accrue the same recovery online and offline',()=>{
  const {state}=character({uniqueName:"Xoph's Nurture",roll:0,seed:7320});startArena(state);
  const live=structuredClone(state),offline=structuredClone(state);
  claimOffline(offline,30);advanceGame(live,30);
  assert.deepEqual(offline,live);assert.ok(offline.lifeLog.igniteRecovery>0);
  const loaded=deserializeGame(serializeGame(offline));
  near(loaded.lifeLog.igniteRecovery,offline.lifeLog.igniteRecovery);
  assert.deepEqual(loaded.equipment.weapon.uniqueValues,offline.equipment.weapon.uniqueValues);
});
