import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,createGame,getStats,perform,survivalReport,serializeGame,deserializeGame} from '../src/core/engine.mjs';
import {createCharges} from '../src/combat/charges.mjs';
import {loseResources,paymentPool,paySkillCost} from '../src/combat/survival.mjs';
import {TREE_NODES} from '../src/core/talent-tree.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';

const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,`${actual} != ${expected}`);
const reload=state=>deserializeGame(serializeGame(state));

function activeMember(state){
  const active=equippedGemGroups(state).flatMap(group=>group.active).find(member=>member.instance);
  assert.ok(active,'an active gem instance is required');
  return active;
}

function actionTimer(state,value){
  gemRuntimeFor(state,activeMember(state).instance.id).actionTimer=value;
}

function witch(...nodeIds){
  const state=createGame('witch',913);
  state.level=100;
  for(const nodeId of nodeIds){
    if(state.allocated.includes(nodeId))continue;
    const result=perform(state,'allocate-path',{nodeId});
    assert.ok(result.ok,`${nodeId}: ${result.message}`);
  }
  return state;
}

function readyWitch(state){
  state.autoFlask=false;
  const stats=getStats(state);
  state.playerHp=stats.maxHp;
  state.mana=stats.manaCap;
  state.barrier=stats.barrierMax;
  state.running=true;
  advanceGame(state,.25);
  assert.ok(state.enemy);
  Object.assign(state.enemy,{hp:1e8,maxHp:1e8,damage:0,interval:10});
  state.enemyTimer=0;
  actionTimer(state,getStats(state).interval);
  return state;
}

function engineHit(state,damage,seed=10003){
  state.seed=seed;
  actionTimer(state,0);
  state.enemy.damage=damage;
  state.enemyTimer=state.enemy.interval;
  advanceGame(state,.25);
  return state.lastWound;
}

test('PoB Eldritch Battery keeps its own node ID, imported name, and Chinese rule text',()=>{
  const battery=TREE_NODES.find(node=>node.id==='pob-56075');
  assert.ok(battery);
  assert.equal(battery.pobId,56075);
  assert.equal(battery.pobName,'Eldritch Battery');
  assert.equal(battery.kind,'keystone');
  assert.equal(battery.adapted,undefined);
  assert.deepEqual(battery.passiveEffects,['eldritchBattery']);
  assert.equal(battery.stats.energyShieldRechargePct,undefined);
  assert.equal(battery.stats.masteryEnergyShieldRechargePct,undefined);
  assert.equal(battery.unsupported,undefined);
  assert.match(battery.description,/技能费用先消耗能量护盾/);
  assert.doesNotMatch(battery.description,/仅供路径连接/);

  const core=TREE_NODES.find(node=>node.id==='core-witch');
  assert.equal(core.effect,'glacialCage');
  assert.equal(core.kind,'notable');
  assert.ok(!core.passiveEffects?.includes('eldritchBattery'));
  assert.notEqual(core.pobId,56075);
});

test('allocating and refunding pob-56075 toggles EB and survives save round-trip',()=>{
  const state=witch('pob-56075'),stats=getStats(state);
  assert.equal(stats.eldritchBattery,1);
  assert.equal(stats.borrowLight,undefined);
  assert.equal(getStats(reload(state)).eldritchBattery,1);

  const beforeRefund=stats.maxHp/(1-stats.reduction);
  near(survivalReport(state,stats).limits.physical,beforeRefund);
  state.currency.regret=1;
  const refund=perform(state,'refund-node',{nodeId:'pob-56075'});
  assert.ok(refund.ok,refund.message);
  assert.equal(getStats(reload(state)).eldritchBattery,undefined);
});

test('the Glacial Cage witch core keeps its own shield and normal recharge delay',()=>{
  const state=witch('core-witch'),stats=getStats(state);
  assert.equal(stats.glacialCage,1);
  assert.equal(stats.borrowLight,undefined);
  assert.equal(stats.eldritchBattery,undefined);
  assert.equal(stats.chargeDelay,2/Math.max(.01,1+(stats.fasterESRecharge||0)));
  const rechargeFraction=stats.void?.35:.2;
  const normalRate=stats.barrierMax*rechargeFraction*(1+stats.energyShieldRechargePct)*stats.esRecoveryMod*
    (stats.wickedWard?.6:1);
  near(stats.chargeRate,normalRate);
  near(survivalReport(state,stats).limits.physical,(stats.maxHp+stats.barrierMax)/(1-stats.reduction));

  state.playerHp=stats.maxHp;
  state.barrier=stats.barrierMax;
  loseResources(state,stats,100);
  assert.equal(state.playerHp,stats.maxHp-100+Math.min(stats.barrierMax,100));
  assert.equal(state.barrier,Math.max(0,stats.barrierMax-100));
});

test('EB pays energy shield first and spends only the unreserved Mana remainder',()=>{
  const state=createGame('witch',914);
  const stats={eldritchBattery:1,manaCost:10,manaCostRefundChance:1,manaCap:4,maxMana:10};
  state.barrier=7;
  state.mana=4;
  state.charges=createCharges({enabled:true,sources:{powerChargeOnManaSpent:true}});
  state.charges.manaSpent=198;

  assert.equal(paymentPool(state,stats,false),'eldritchBattery');
  assert.equal(paySkillCost(state,stats,'eldritchBattery'),true);
  assert.equal(state.barrier,0);
  assert.equal(state.mana,4);
  assert.equal(state.charges.manaSpent,1);
  assert.equal(state.charges.stacks.power.length,1);
  assert.ok(state.mana<=stats.manaCap);
});

test('reserved Mana cannot fund an EB cost or be crossed by mana-refund helpers',()=>{
  const state=createGame('witch',915);
  const stats={eldritchBattery:1,manaCost:5,manaCostRefundChance:0,manaCap:4,maxMana:10};
  state.barrier=0;
  state.mana=10;

  assert.equal(paymentPool(state,stats,false),null);
  assert.equal(paySkillCost(state,stats,'eldritchBattery'),false);
  assert.equal(state.mana,10);

  state.barrier=7;
  stats.manaCost=10;
  assert.equal(paymentPool(state,stats,false),'eldritchBattery');
  assert.equal(paySkillCost(state,stats,'eldritchBattery'),true);
  assert.equal(state.mana,1);
  assert.ok(state.mana<=stats.manaCap);
});

test('a fully shield-funded EB skill does not advance Mana-spent progress or refund RNG',()=>{
  const state=createGame('witch',916);
  const stats={eldritchBattery:1,manaCost:10,manaCostRefundChance:1,manaCap:100};
  state.barrier=20;
  state.mana=6;
  state.charges=createCharges({enabled:true,sources:{powerChargeOnManaSpent:true}});
  state.charges.manaSpent=198;
  const seed=state.seed;

  assert.equal(paymentPool(state,stats,false),'eldritchBattery');
  assert.equal(paySkillCost(state,stats,'eldritchBattery'),true);
  assert.equal(state.barrier,10);
  assert.equal(state.mana,6);
  assert.equal(state.charges.manaSpent,198);
  assert.equal(state.seed,seed);
});

test('an actual engine cast splits its cost across shield and unreserved Mana',()=>{
  const state=witch('pob-56075','pob-57226');
  const choose=perform(state,'skill',{skillId:'fireball'});
  assert.ok(choose.ok,choose.message);
  const active=activeMember(state);
  active.instance.level=10;
  const trained=perform(state,'gem-socket',{
    slot:active.equipmentSlot,index:active.socketIndex,id:active.instance.id,
  });
  assert.ok(trained.ok,trained.message);
  const stats=getStats(state);
  assert.ok(stats.barrierMax>0);
  assert.ok(stats.manaCost>1);
  readyWitch(state);
  state.barrier=Math.min(stats.barrierMax,stats.manaCost-1);
  state.mana=stats.manaCap;
  actionTimer(state,stats.interval);
  const barrierPaid=state.barrier;
  const manaPaid=stats.manaCost-barrierPaid;
  const actions=state.actionCount;

  advanceGame(state,.25);
  assert.equal(state.actionCount,actions+1);
  assert.equal(state.barrier,0);
  assert.ok(state.mana>=stats.manaCap-manaPaid);
  assert.ok(state.mana<=stats.manaCap);
  assert.ok(state.mana<stats.manaCap);
});

test('full engine hits keep ES off life under EB and use it for the MoM share',()=>{
  const plain=readyWitch(witch('pob-56075','pob-57226')),plainStats=getStats(plain);
  plain.barrier=plainStats.barrierMax;
  plain.mana=plainStats.manaCap;
  const ordinaryHit=engineHit(plain,1000);
  assert.ok(ordinaryHit);
  assert.equal(ordinaryHit.absorbed,0);
  assert.equal(ordinaryHit.diverted,0);
  assert.equal(plain.barrier,plainStats.barrierMax);

  const shared=readyWitch(witch('pob-56075','pob-34098','pob-57226')),sharedStats=getStats(shared);
  shared.barrier=sharedStats.barrierMax;
  shared.mana=sharedStats.manaCap;
  const hit=engineHit(shared,sharedStats.manaCap*1.5+sharedStats.barrierMax+200);
  assert.ok(hit);
  const manaDamage=hit.mitigated*sharedStats.manaBeforeLife;
  const expectedAbsorbed=Math.min(sharedStats.barrierMax,manaDamage);
  const expectedDiverted=Math.min(sharedStats.manaCap,Math.max(0,manaDamage-expectedAbsorbed));
  near(hit.absorbed,expectedAbsorbed);
  near(hit.diverted,expectedDiverted);
  near(shared.mana,sharedStats.manaCap-expectedDiverted);
  near(shared.playerHp,sharedStats.maxHp-hit.mitigated+hit.absorbed+hit.diverted);
});
