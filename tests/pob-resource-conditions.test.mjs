import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,claimOffline,createGame,deserializeGame,generateItem,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {applyBase,ITEM_BASES} from '../src/items/item-bases.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {socketLayoutWithMainLink} from './socket-fixtures.mjs';
import {applyPobUnique,POB_UNIQUES} from '../src/items/pob-uniques.mjs';

const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-9,`${actual} != ${expected}`);
const reload=state=>deserializeGame(serializeGame(state));

function action(state,type,payload){
  const result=perform(state,type,payload);
  assert.ok(result.ok,`${type}: ${result.message}`);
}

function build(classId,pobId){
  const state=createGame(classId,8181);
  state.level=100;
  equipGemAttributes(state);
  if(pobId)action(state,'allocate-path',{nodeId:`pob-${pobId}`});
  const stats=getStats(state);
  state.playerHp=stats.maxHp;
  state.mana=stats.manaCap;
  state.barrier=stats.barrierMax;
  state.autoFlask=false;
  return state;
}

function withoutNode(state,pobId){
  const control=structuredClone(state);
  control.currency.regret=1;
  action(control,'refund-node',{nodeId:`pob-${pobId}`});
  return control;
}

function equipShield(state){
  const item=generateItem(state,100,'normal','body');
  applyBase(item,ITEM_BASES.find(base=>base.english==='Simple Robe'),()=>0);
  state.inventory.push(item);
  action(state,'equip',{id:item.id});
  state.barrier=getStats(state).barrierMax;
  assert.ok(state.barrier>0);
}

function onlineOffline(state,seconds){
  const snapshot=serializeGame(state);
  const online=deserializeGame(snapshot),offline=deserializeGame(snapshot);
  for(let frame=0;frame<seconds*4;frame++)advanceGame(online,.25);
  claimOffline(offline,seconds);
  assert.deepEqual(offline,online);
  return online;
}

test('满血攻击速度在最终生命结算后生效，失血和生命保留时退出',()=>{
  const state=build('ranger',63727);
  const full=getStats(state);
  const control=getStats(withoutNode(state,63727));
  near(full.attackSpeed-control.attackSpeed,.1);
  assert.ok(full.interval<control.interval);
  assert.ok(full.passiveCombatChecks.some(check=>check.condition==='playerFullLife'&&check.active));
  state.playerHp=full.fullLife-1;
  near(getStats(state).attackSpeed,control.attackSpeed);
  near(getStats(reload(state)).attackSpeed,control.attackSpeed);
  // Reserve Life with a real persistent gem (the old spring aura mechanic
  // gem no longer exists): full Life must stop counting as full.
  const body=state.equipment.body??=generateItem(state,1,'normal','body');
  if(!body.sockets)body.sockets=socketLayoutWithMainLink(Array(6).fill('白'));
  const socketIndex=body.sockets.gemIds.indexOf(null);
  assert.ok(socketIndex>=0,'an empty body socket is required for the reservation gem');
  const haste=createGemInstance(state,'pob-haste',{level:20});
  action(state,'gem-socket',{slot:'body',index:socketIndex,id:haste.id});
  action(state,'gem-reservation',{instanceId:haste.id,pool:'life'});
  const reserved=getStats(state);
  state.playerHp=reserved.maxHp;
  assert.ok(reserved.maxHp<reserved.fullLife);
  assert.equal(getStats(state).passiveCombatChecks.find(check=>check.condition==='playerFullLife').active,false);
});

test('满血法术压制在受伤后退出并在恢复后重新生效',()=>{
  const state=build('ranger',53114);
  const full=getStats(state);
  const baseline=getStats(withoutNode(state,53114)).suppression;
  near(full.suppression-baseline,.1);
  state.playerHp=full.fullLife-.5;
  near(getStats(state).suppression,baseline);
  state.playerHp=full.fullLife;
  near(getStats(reload(state)).suppression,baseline+.1);
});

test('满能盾压制要求非零护盾，护盾耗损和恢复时切换',()=>{
  const state=build('shadow',48698);
  assert.equal(getStats(state).barrierMax,0);
  assert.equal(getStats(state).passiveCombatChecks.find(check=>check.condition==='playerFullEnergyShield').active,false);
  equipShield(state);
  const full=getStats(state);
  near(full.suppression-getStats(withoutNode(state,48698)).suppression,.1);
  state.barrier=full.barrierMax-1;
  near(getStats(state).suppression,full.suppression-.1);
  state.barrier=full.barrierMax;
  near(getStats(reload(state)).suppression,full.suppression);
});

test('满能盾伤害影响正常直击面板并跟随自动护盾回复刷新',()=>{
  const state=build('witch',9567);
  equipShield(state);
  const full=getStats(state);
  const baseline=getStats(withoutNode(state,9567));
  near(full.damagePct-baseline.damagePct,.24);
  assert.ok(full.dps>baseline.dps);
  state.barrier=0;
  near(getStats(state).damagePct,baseline.damagePct);
  state.running=true;
  advanceGame(state,.25);
  Object.assign(state.enemy,{hp:1e9,maxHp:1e9,interval:10,damage:0});
  const resumed=onlineOffline(state,8);
  assert.equal(resumed.barrier,getStats(resumed).barrierMax);
  assert.ok(getStats(resumed).passiveCombatChecks.some(check=>check.condition==='playerFullEnergyShield'&&check.active));
  assert.ok(resumed.actionCount>1);
});

test('低血再生按最终最大生命的50%边界判断，在线离线一致',()=>{
  // 3.19 tree has no Brink of Death (62802 is post-3.19); The Oak shield
  // carries the same low-life regeneration line at 3% in 3.19.
  const state=build('duelist',null);
  const unique=POB_UNIQUES.find(item=>item.english==='The Oak');
  const shield=generateItem(state,100,'unique',unique.slot,undefined,unique.id);
  state.inventory.push(applyPobUnique(shield,unique.id,()=>0));
  action(state,'equip',{id:shield.id,slot:unique.slot});
  const normal=getStats(state);
  state.playerHp=normal.fullLife;
  near(getStats(state).regen,normal.regen);
  state.playerHp=normal.fullLife*.5;
  const low=getStats(state);
  near(low.regen-normal.regen,normal.fullLife*.03*normal.lifeRecoveryMod*(1+(normal.lifeRegenRatePct||0)));
  state.playerHp=normal.fullLife*.5+.001;
  near(getStats(state).regen,normal.regen);
  state.playerHp=normal.fullLife*.49;
  state.running=true;
  advanceGame(state,.25);
  Object.assign(state.enemy,{hp:1e9,maxHp:1e9,interval:10,damage:0});
  const resumed=onlineOffline(state,4);
  assert.ok(resumed.playerHp>normal.fullLife*.5);
  near(getStats(resumed).regen,normal.regen);
});
