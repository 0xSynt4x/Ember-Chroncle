// 面板口径第7批：侧栏 DPS 过敌人减伤、陷阱/地雷/图腾数量因子与
// 冷却速率、通用 more/狂怒进异常、生存推演真实击中量、离线模型
// 减伤、weaponMultiplier 与 power 比值去重、图腾/Blastchain 面板
// 期望、狂怒 more per-charge 线性。
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, generateItem, getStats, panelBossMitigationRatio,
  perform, survivalReport} from '../src/core/engine.mjs';
import {frenzyDamageMultiplier} from '../src/combat/charges.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const near=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<=eps,`${a} vs ${b}`);

function character(definitionId, supports=[], seed=911){
  const state=createGame('witch',seed);
  state.level=100;
  equipGemAttributes(state);
  perform(state,'gem-unsocket',{slot:'weapon',index:0});
  const item=generateItem(state,60,'normal','body');
  state.inventory.push(item);
  perform(state,'equip',{id:item.id,slot:'body'});
  const count=Math.max(2,supports.length+1);
  state.equipment.body.sockets=createSocketLayout(
    Array(count).fill('白'),
    [Array.from({length:count},(_,index)=>index)]);
  const instance=createGemInstance(state,definitionId,{level:20});
  assert.ok(perform(state,'gem-socket',{slot:'body',index:0,id:instance.id}).ok);
  supports.forEach((supportId,index)=>{
    const support=createGemInstance(state,supportId,{level:20});
    const result=perform(state,'gem-socket',
      {slot:'body',index:index+1,id:support.id});
    assert.ok(result.ok,supportId+': '+result.message);
  });
  return state;
}

test('狂怒 more per-charge 线性且进异常面板与原生持续',()=>{
  assert.equal(frenzyDamageMultiplier(
    {enabled:true,stacks:{frenzy:[10,10,10]}}),1+.04*3);
  const plain=getStats(createGame('shadow',42));
  const chargedState=createGame('shadow',42);
  chargedState.charges.enabled=true;
  chargedState.charges.stacks.frenzy=[10,10,10];
  const charged=getStats(chargedState);
  near(charged.frenzyMoreFactor,1.12);
  near(charged.ailmentRates.poison/plain.ailmentRates.poison,1.12,1e-4);
  assert.ok(charged.dps>plain.dps,'面板直击含狂怒 more 与速度');
  assert.ok(charged.dotDps>plain.dotDps,'面板持续含狂怒 more');
  const soulPlain=getStats(character('soul-drain'));
  const soulState=character('soul-drain');
  soulState.charges.enabled=true;
  soulState.charges.stacks.frenzy=[10,10,10];
  near(getStats(soulState).nativeDotRate/soulPlain.nativeDotRate,1.12,1e-4);
});

test('weaponMultiplier 只乘一次，power 比值不重复，面板过护甲',()=>{
  const stats=getStats(createGame('duelist',42));
  near(stats.weaponMultiplier,1.25);
  near(stats.skillMultiplier,1.25);
  assert.ok(stats.enemyMitigationFactor<1,'物理面板过怪物护甲');
  assert.ok(stats.averageHit>0);
  // 20 级横扫：skillMultiplier 跟有效等级 baseMultiplier 2.37，
  // 不是 2.37 再乘 power 比值。
  const level20=getStats(character('cleave'));
  near(level20.weaponMultiplier,2.37,1e-9);
  near(level20.skillMultiplier,2.37,1e-9);
  // 法术对普通怪无抗性：减伤因子为 1。
  near(getStats(createGame('witch',42)).enemyMitigationFactor,1,1e-9);
});

test('陷阱数量因子与冷却储存速率进面板',()=>{
  const multi=getStats(character('pob-fire-trap',
    ['pob-support-multiple-traps','pob-support-cluster-traps']));
  assert.ok(multi.deploymentCount>1,
    `多重/集束陷阱数量因子 ${multi.deploymentCount}`);
  const bear=getStats(character('pob-bear-trap'));
  assert.ok(bear.cooldown>0,'捕兽陷阱有冷却');
  near(bear.panelInterval,Math.max(bear.interval,bear.cooldown),1e-9);
  assert.ok(bear.panelInterval>bear.interval,'冷却封顶持续投掷速率');
});

test('地雷数量与 Blastchain 序列平均倍率进面板',()=>{
  const minefield=getStats(character('fireball',
    ['mechanic-rune-mine','pob-support-minefield']));
  assert.equal(minefield.minePerThrow,5);
  assert.ok(minefield.deploymentCount>=5,
    `雷区每投数量 ${minefield.deploymentCount}`);
  const blastState=character('fireball',['mechanic-rune-mine'],913);
  blastState.mineDetonateThreshold=5;
  const blast=getStats(blastState);
  // 序列 5 雷平均先行 2 雷：1+5%*2=1.1。
  near(blast.deploymentDamageFactor,1.1,1e-9);
});

test('图腾 less 与上限数量进面板',()=>{
  const single=getStats(character('fireball',['pob-support-spell-totem']));
  assert.equal(single.deploymentCount,1);
  assert.ok(single.deploymentDamageFactor<1,
    `法术图腾 less ${single.deploymentDamageFactor}`);
  assert.ok(single.panelInterval>single.interval,'图腾施法速度 less');
  assert.ok(single.dps>0);
  const multi=getStats(character('fireball',
    ['pob-support-spell-totem','pob-support-multiple-totems']));
  assert.equal(multi.deploymentCount,3,'多重图腾上限 +2');
  // Less sources multiply: spell totem 0.60 x multiple 0.79 = 0.474.
  near(multi.deploymentDamageFactor,.474,1e-9);
  assert.ok(multi.dps>single.dps,'图腾数量进面板 DPS');
});

test('生存推演护甲按真实击中量，不用 1 点',()=>{
  const state=createGame('duelist',42);
  state.level=100;
  equipGemAttributes(state);
  state.zoneId=state.highestZone=100;
  const body=generateItem(state,70,'rare','body');
  state.inventory.push(body);
  assert.ok(perform(state,'equip',{id:body.id,slot:'body'}).ok);
  const stats=getStats(state);
  assert.ok(stats.armor>0,'有护甲');
  const report=survivalReport(state,stats);
  assert.ok(report.typicalHit>1,'真实击中量');
  const pool=stats.maxHp+stats.barrierMax;
  const physicalFraction=pool/report.limits.physical;
  assert.ok(physicalFraction>0.1,
    `护甲减伤不再近 100%（承伤比例 ${physicalFraction}）`);
});

test('离线/首领减伤比：首领抗性折面板 DPS',()=>{
  const state=createGame('witch',42);
  const stats=getStats(state);
  const ratio=panelBossMitigationRatio(state,stats,
    {level:70,act:10},false);
  assert.ok(ratio<1&&ratio>0.5,`火球对首领减伤比 ${ratio}`);
  near(ratio,0.7,0.05);
});
