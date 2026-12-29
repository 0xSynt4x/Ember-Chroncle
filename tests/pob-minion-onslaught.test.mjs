import assert from 'node:assert/strict';
import test from 'node:test';
import {ITEM_BASES,applyBase} from '../src/items/item-bases.mjs';
import {advanceGame,createGame,deserializeGame,generateItem,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {allyClock,tickAllies} from '../src/combat/allies.mjs';
import {allyText} from '../src/ui/ally-view.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';

const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,`${actual} ≠ ${expected}`);
const reload=state=>deserializeGame(serializeGame(state));

function armedMinions(skillId='summon',seed=881){
  const state=createGame('witch',seed);
  state.level=100;
  
  equipGemAttributes(state);
  const base=ITEM_BASES.find(item=>item.english==='Calling Wand');
  const wand=generateItem(state,100,'normal','weapon',base.weaponType);
  applyBase(wand,base,()=>0);
  wand.rarity='rare';
  wand.sockets=createSocketLayout(['白'],[[0]]);
  state.equipment.weapon=wand;
  assert.ok(perform(state,'allocate-path',{nodeId:'pob-29381'}).ok);
  assert.ok(perform(state,'skill',{skillId}).ok);
  state.autoFlask=false;
  state.running=true;
  state.stunTimer=.35;
  advanceGame(state,.25);
  Object.assign(state.enemy,{hp:1e9,maxHp:1e9,interval:10,damage:0});
  advanceGame(state,.25);
  state.stunTimer=.35;
  assert.ok(state.allies.units.length>0);
  assert.equal(getStats(state).minionOnslaughtOnKillChance,.3);
  return state;
}

function killWithMinionHit(state,rollSeed=1){
  const [killer,...others]=state.allies.units;
  state.enemy.hp=.01;
  state.allies.targetAt=state.enemy.startedAt;
  killer.targetAt=state.enemy.startedAt;killer.travel=0;killer.timer=killer.interval;
  for(const unit of others){unit.targetAt=state.enemy.startedAt;unit.travel=.5;unit.timer=0;}
  state.seed=rollSeed;
  advanceGame(state,.25);
  assert.equal(state.enemy,null,'the minion action should kill the target');
  assert.equal(state.kills,1);
  return killer;
}

function killWithDot(state,sourceUnitId,rollSeed=1,includePlayerDot=false){
  const [killer,...others]=state.allies.units;
  state.enemy.hp=.01;
  state.enemy.ailments=[
    ...(includePlayerDot?[{kind:'decay',rate:100,remaining:1}]:[]),
    ...(sourceUnitId===undefined?[]:[{kind:'decay',rate:100,remaining:1,sourceUnitId}]),
  ];
  state.allies.targetAt=state.enemy.startedAt;
  for(const unit of state.allies.units){unit.targetAt=state.enemy.startedAt;unit.travel=.5;unit.timer=0;}
  state.seed=rollSeed;
  advanceGame(state,.25);
  assert.equal(state.enemy,null,'the DoT should kill the target');
  assert.equal(state.kills,1);
  return killer;
}

test('Ravenous Horde rolls 30% for only the minion credited with a direct attack or spell kill',()=>{
  for(const [skillId,actionMode,rollSeed] of [['summon','melee',1],['summon-skeletons-mages','spell',4]]){
    const state=armedMinions(skillId);
    const [killer,...others]=state.allies.units;
    assert.equal(killer.attackMode,actionMode);
    if(actionMode==='spell')assert.ok(killer.actionRules.some(action=>action.trigger==='actor-ai'&&action.actionMode==='spell'));
    killWithMinionHit(state,rollSeed);
    assert.equal(killer.onslaughtUntil,state.elapsed+4,skillId);
    assert.ok(others.every(unit=>unit.onslaughtUntil===0),skillId);
    assert.equal(state.onslaughtUntil,0,'minion Onslaught must not activate player Onslaught');
    assert.equal(getStats(state).onslaughtActive,false);
  }
});

test('失败掷骰不赋予猛攻，成功触发会刷新已有的 4 秒计时',()=>{
  const failed=armedMinions();
  const failedKiller=killWithMinionHit(failed,2);
  assert.equal(failedKiller.onslaughtUntil,0);
  assert.ok(failed.allies.units.every(unit=>unit.onslaughtUntil===0));

  const refreshed=armedMinions();
  const [killer]=refreshed.allies.units;
  killer.onslaughtUntil=refreshed.elapsed+1;
  const previous=killer.onslaughtUntil;
  killWithMinionHit(refreshed,1);
  assert.ok(killer.onslaughtUntil>previous);
  assert.equal(killer.onslaughtUntil,refreshed.elapsed+4);
});

test('召唤物 DoT 击杀保留来源单位，玩家或混合来源 DoT 不会触发召唤物猛攻',()=>{
  const minionDot=armedMinions();
  const killer=minionDot.allies.units[0];
  killWithDot(minionDot,killer.id,1);
  assert.equal(killer.onslaughtUntil,minionDot.elapsed+4);
  assert.ok(minionDot.allies.units.slice(1).every(unit=>unit.onslaughtUntil===0));

  const playerDot=armedMinions();
  const playerDotUnits=playerDot.allies.units;
  killWithDot(playerDot,undefined,1,true);
  assert.ok(playerDotUnits.every(unit=>unit.onslaughtUntil===0));

  const mixedDot=armedMinions();
  const mixedUnits=mixedDot.allies.units;
  killWithDot(mixedDot,mixedUnits[0].id,1,true);
  assert.ok(mixedUnits.every(unit=>unit.onslaughtUntil===0));
});

test('召唤物猛攻按加成总和同时提高攻击、施法和移动速度，并在 4 秒到期',()=>{
  for(const [skillId,actionMode] of [['summon','melee'],['summon-skeletons-mages','spell']]){
    const state=armedMinions(skillId);
    const unit=state.allies.units[0],stats=getStats(state);
    unit.onslaughtUntil=state.elapsed+4;
    unit.targetAt=state.enemy.startedAt;state.allies.targetAt=state.enemy.startedAt;
    unit.interval=10;unit.travel=0;unit.timer=0;
    tickAllies(state,stats,()=>{});
    const caster=actionMode==='spell';
    near(unit.timer,.25*(1+(caster?stats.minionCastSpeed||0:stats.minionAttackSpeed||0)+.2)*(1+(unit.sourceAttackSpeed||0)));

    unit.timer=0;unit.travel=.5;
    tickAllies(state,stats,()=>{});
    near(unit.travel,.125);
    if(actionMode==='spell')assert.equal(unit.attackMode,'spell');

    const until=unit.onslaughtUntil;
    unit.timer=0;unit.travel=0;state.elapsed=until;
    tickAllies(state,stats,()=>{});
    near(unit.timer,.25*(1+(caster?stats.minionCastSpeed||0:stats.minionAttackSpeed||0))*(1+(unit.sourceAttackSpeed||0)));
  }
});

test('猛攻剩余时间通过存档校验、存读取回，并显示在召唤物面板',()=>{
  const state=armedMinions();
  const [unit]=state.allies.units;
  unit.onslaughtUntil=state.elapsed+4;
  const loaded=reload(state);
  assert.equal(loaded.allies.units[0].onslaughtUntil,unit.onslaughtUntil);
  assert.match(allyText(loaded,getStats(loaded)),/猛攻剩余 4 秒/);

  const invalid=JSON.parse(serializeGame(state));
  invalid.allies.units[0].onslaughtUntil=invalid.elapsed+4.01;
  assert.throws(()=>deserializeGame(serializeGame(invalid)),/随从/);
});

test('侍从小队的攻击者也只给自身刷新猛攻，攻击与施法时钟各加 20%',()=>{
  const front={id:1,travel:0,onslaughtUntil:4},caster={id:2,travel:0,onslaughtUntil:4};
  const state={elapsed:0,allies:{mode:'pack',units:[front,caster]}};
  const stats={minionAttackSpeed:.1,minionCastSpeed:.05,minionMovementSpeed:.3};
  near(allyClock(state,stats,front).speed,1.3);
  near(allyClock(state,stats,caster).speed,1.25);
  near(allyClock(state,stats,front).movementSpeed,1.5);
  state.elapsed=4;
  near(allyClock(state,stats,front).speed,1.1);
  near(allyClock(state,stats,front).movementSpeed,1.3);
});
