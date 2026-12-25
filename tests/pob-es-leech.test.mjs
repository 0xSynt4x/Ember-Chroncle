import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {
  advanceGame, claimOffline, createGame, deserializeGame, generateItem,
  getStats, perform, serializeGame,
} from '../src/core/engine.mjs';
import {applyBase,ITEM_BASES} from '../src/items/item-bases.mjs';
import {POB_NODES} from '../src/data/pob-tree-data.mjs';
import {passiveCombatCondition} from '../src/data/pob-passive-effects.mjs';
import {drainHit,tickRecovery} from '../src/combat/survival.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {grantMechanicTalent} from './mechanic-sources.mjs';

const reload=s=>deserializeGame(serializeGame(s));
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,`${actual} != ${expected}`);

function act(s,type,payload){
  const result=perform(s,type,payload);
  assert.ok(result.ok,`${type} ${result.message}`);
  return result;
}

function equip(s,english){
  const base=ITEM_BASES.find(item=>item.english===english);
  assert.ok(base,english);
  const item=generateItem(s,100,'normal',base.slot,base.weaponType);
  applyBase(item,base);
  s.inventory.push(item);
  act(s,'equip',{id:item.id});
  return item;
}

function build(classId='witch',...targets){
  const s=createGame(classId,615);
  s.level=100;
  s.currency.regret=20;
  equipGemAttributes(s);
  equip(s,'Simple Robe');
  for(const id of targets)act(s,'allocate-path',{nodeId:`pob-${id}`});
  const fireball=createGemInstance(s,'fireball',{level:20});
  const fireballSocket=act(s,'gem-socket',{slot:'weapon',index:0,id:fireball.id});
  assert.ok(fireballSocket.ok,fireballSocket.message);
  s.running=true;
  advanceGame(s,.25);
  Object.assign(s.enemy,{hp:1e6,maxHp:1e6,interval:10,damage:0});
  s.barrier=0;
  s.lastDamageAt=s.elapsed;
  s.enemyTimer=0;
  return s;
}

function hit(s){
  s.seed=10000;
  for(const active of equippedGemGroups(s).flatMap(group=>group.active)){
    gemRuntimeFor(s,active.instance.id).actionTimer=getStats(s).interval;
  }
  advanceGame(s,.25);
  assert.equal(s.lastHit.at,s.elapsed);
  return s.lastHit.amount;
}

test('ES leech constants and distinct rate/cap modifiers follow local PoB sources',(t)=>{
  if(!existsSync(new URL('../PathOfBuilding-dev/src/Modules/Data.lua',import.meta.url))){ t.skip('local PoB source snapshot not present'); return; }
  const source=name=>readFileSync(new URL(`../PathOfBuilding-dev/src/${name}`,import.meta.url),'utf8');
  assert.ok(source('Modules/Data.lua').includes('LeechRateBase = 0.02'));
  assert.ok(source('Modules/CalcSetup.lua').includes('modDB:NewMod("MaxEnergyShieldLeechRate", "BASE", 10, "Base")'));
  assert.ok(source('Data/Misc.lua').includes('["maximum_energy_shield_leech_amount_per_leech_%_max_energy_shield"] = 10'));
  const offence=source('Modules/CalcOffence.lua');
  assert.ok(offence.includes('local duration = amount / total / data.misc.LeechRateBase'));
  assert.ok(offence.includes('output.EnergyShieldLeechInstanceRate = output.EnergyShield * data.misc.LeechRateBase * calcLib.mod(skillModList, skillCfg, "EnergyShieldLeechRate")'));
  assert.ok(offence.includes('m_min(output.EnergyShieldLeechRate, output.MaxEnergyShieldLeechRate) * output.EnergyShieldRecoveryRateMod'));
  for(const id of [51219,13232,9567,25789,54452,43328,59699,15852]){
    const node=POB_NODES.find(entry=>entry.pobId===id);
    assert.equal(node.unsupported,undefined,`${id} ${node.unsupported}`);
  }
});

test('normal allocated spell hit creates an ES instance, survives saving and recovers actual ES',()=>{
  const s=build('witch',9567),stats=getStats(s);
  near(stats.spellEnergyShieldLeech,.011);
  near(stats.energyShieldLeechSpeedPct,.3);
  near(stats.energyShieldLeechCapPct,.3);
  const damage=hit(s);
  const baseRate=stats.energyShield*.02;
  const duration=Math.min(damage*stats.spellEnergyShieldLeech,stats.energyShield*.1)/baseRate;
  const rate=baseRate*1.3;
  assert.equal(s.leech.energyShield.length,1);
  near(s.leech.energyShield[0].time,duration);
  near(s.leech.energyShield[0].rate,rate);
  near(s.leech.energyShield[0].remaining,rate*duration);
  assert.equal(s.barrier,0);
  assert.equal(passiveCombatCondition('leeching',s),true);
  const resumed=reload(s);
  assert.deepEqual(resumed.leech,s.leech);
  for(const active of equippedGemGroups(resumed).flatMap(group=>group.active)){
    gemRuntimeFor(resumed,active.instance.id).actionTimer=0;
  }
  advanceGame(resumed,.25);
  near(resumed.barrier,Math.min(rate*.25,rate*duration)*stats.esRecoveryMod);
  assert.deepEqual(resumed.leech.life,[]);
  assert.deepEqual(resumed.leech.mana,[]);
});

test('ES total cap and each independent hit use the allocated shadow passives',()=>{
  const s=build('shadow',15852,59699,43328),stats=getStats(s);
  near(stats.spellEnergyShieldLeech,.013);
  near(stats.energyShieldLeechSpeedPct,.8);
  near(stats.energyShieldLeechCapPct,.7);
  near(stats.energyShieldLeechCap,stats.energyShield*.17);
  for(let i=0;i<8;i++)drainHit(s,stats,1e7);
  assert.equal(s.leech.energyShield.length,8);
  for(const instance of s.leech.energyShield){
    near(instance.time,5);
    near(instance.rate,stats.energyShield*.036);
    near(instance.remaining,stats.energyShield*.18);
  }
  tickRecovery(s,{...stats,regen:0,chargeRate:0},.25);
  near(s.barrier,stats.energyShieldLeechCap*.25*stats.esRecoveryMod);
  assert.equal(s.leech.energyShield.length,8);
});

test('spell repeats create separate ES hits and overkill only leeches actual target life',()=>{
  const s=build('witch',9567);
  act(s,'support',{id:'echo'});
  const stats=getStats(s);
  hit(s);
  assert.equal(s.leech.energyShield.length,2);
  for(const instance of s.leech.energyShield)near(instance.rate,stats.energyShield*.026);
  const killing=build('witch',51219),killStats=getStats(killing);
  killing.enemy.hp=1;
  hit(killing);
  assert.equal(killing.lastHit.amount,1);
  assert.equal(killing.leech.energyShield.length,1);
  near(killing.leech.energyShield[0].remaining,killStats.spellEnergyShieldLeech*(1+killStats.energyShieldLeechSpeedPct));
});

test('changing leech speed snapshots new hits while existing ES instances remain valid',()=>{
  const s=build('witch',13232),stats=getStats(s);
  drainHit(s,stats,1e7);
  const original=structuredClone(s.leech.energyShield[0]);
  act(s,'refund-node',{nodeId:'pob-13232'});
  const current=getStats(s);
  near(current.energyShieldLeechSpeedPct,0);
  assert.deepEqual(s.leech.energyShield[0],original);
  drainHit(s,current,1e7);
  assert.equal(s.leech.energyShield.length,2);
  near(s.leech.energyShield[1].rate,current.energyShield*.02);
  assert.deepEqual(reload(s).leech,s.leech);
});

test('ES spell leech excludes attack and summon damage, and refunds clear inactive sources',()=>{
  const s=build('witch',51219);
  hit(s);
  assert.equal(s.leech.energyShield.length,1);
  const active=structuredClone(s.leech);
  act(s,'refund-node',{nodeId:'pob-51219'});
  assert.deepEqual(s.leech.energyShield,[]);
  assert.throws(()=>reload({...s,leech:active}),/偷取/);
  act(s,'allocate-path',{nodeId:'pob-51219'});
  equip(s,'Glass Shank').sockets=createSocketLayout(['白'],[[0]]);
  const viper=createGemInstance(s,'viper',{level:20});
  act(s,'gem-socket',{slot:'weapon',index:0,id:viper.id});
  assert.equal(getStats(s).spellEnergyShieldLeech,0);
  hit(s);
  assert.deepEqual(s.leech.energyShield,[]);
  const summon=createGemInstance(s,'summon',{level:20});
  act(s,'gem-socket',{slot:'weapon',index:0,id:summon.id});
  const summonStats=getStats(s);
  assert.equal(summonStats.spellEnergyShieldLeech,0);
  assert.equal(summonStats.energyShieldLeech,0);
  drainHit(s,summonStats,1e7);
  assert.deepEqual(s.leech.energyShield,[]);
});

test('full ES clears its instances when leech or another recovery channel fills the resource',()=>{
  const s=build('witch',51219),stats=getStats(s);
  drainHit(s,stats,1e7);
  s.barrier=stats.barrierMax-.01;
  tickRecovery(s,{...stats,regen:0,chargeRate:0},.25);
  near(s.barrier,stats.barrierMax);
  assert.deepEqual(s.leech.energyShield,[]);
  s.barrier=0;
  drainHit(s,stats,1e7);
  s.lastDamageAt=-10;
  tickRecovery(s,{...stats,chargeRate:stats.barrierMax*4},.25);
  near(s.barrier,stats.barrierMax);
  assert.deepEqual(s.leech.energyShield,[]);
  drainHit(s,stats,1e7);
  assert.deepEqual(s.leech.energyShield,[]);
});

test('adapted Zealot Oath shield shares the recovery destination without inflating PoB native ES leech',()=>{
  const s=build('witch',9567);
  grantMechanicTalent(s,'zealotsOath');
  const stats=getStats(s);
  assert.ok(stats.zealotsOath);
  assert.ok(stats.barrierMax>stats.energyShield);
  near(stats.barrierMax,Math.floor(stats.energyShield)+Math.floor(stats.maxHp*.25));
  near(stats.energyShieldLeechCap,stats.energyShield*.13);
  for(let i=0;i<8;i++)drainHit(s,stats,1e7);
  for(const instance of s.leech.energyShield){
    near(instance.time,5);
    near(instance.rate,stats.energyShield*.026);
    near(instance.remaining,stats.energyShield*.13);
  }
  assert.deepEqual(reload(s).leech,s.leech);
  tickRecovery(s,{...stats,regen:0,chargeRate:0},.25);
  near(s.barrier,stats.energyShieldLeechCap*.25*stats.esRecoveryMod);
  s.barrier=stats.barrierMax-.01;
  tickRecovery(s,{...stats,regen:0,chargeRate:0},.25);
  near(s.barrier,stats.barrierMax);
  assert.deepEqual(s.leech.energyShield,[]);
});

test('ES leech has identical real spell hits, recovery and instance expiry online and offline after saving',()=>{
  const start=build('witch',9567);
  hit(start);
  const save=serializeGame(start),live=deserializeGame(save),offline=deserializeGame(save);
  for(let i=0;i<120;i++)advanceGame(live,.25);
  claimOffline(offline,30);
  assert.ok(live.actionCount>start.actionCount);
  assert.ok(live.barrier>0);
  assert.deepEqual(offline,live);
});

test('ES saved instances reject missing current state, excessive durations and inconsistent totals',()=>{
  const s=build('witch',51219);
  hit(s);
  const missing=structuredClone(s);
  delete missing.leech.energyShield;
  assert.throws(()=>reload(missing),/偷取状态/);
  const tooLong=structuredClone(s);
  tooLong.leech.energyShield[0]={remaining:110,rate:20,time:5.5};
  assert.throws(()=>reload(tooLong),/偷取状态/);
  const forged=structuredClone(s);
  forged.leech.energyShield[0].remaining+=1;
  assert.throws(()=>reload(forged),/偷取状态/);
});
