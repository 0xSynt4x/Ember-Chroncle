import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceLeech,createLeechState,leechOnHit,validateLeechState} from '../src/combat/leech.mjs';

test('leech derives each resource from actual hit damage and clamps total rate independently',()=>{
  let result=leechOnHit(createLeechState(),{damage:80,lifeRate:.25,manaRate:.5,lifeCap:4,manaCap:10,duration:5,hp:10,maxHp:100,mana:0,maxMana:100});
  assert.deepEqual(result.state.life,[{remaining:20,rate:4,time:5}]);
  assert.deepEqual(result.state.mana,[{remaining:40,rate:8,time:5}]);
  result=leechOnHit(result.state,{damage:80,lifeRate:.25,manaRate:.5,lifeCap:4,manaCap:10,duration:5,hp:10,maxHp:100,mana:0,maxMana:100});
  assert.equal(result.state.life.reduce((n,x)=>n+x.rate,0),4);
  assert.equal(result.state.mana.reduce((n,x)=>n+x.rate,0),10);
});

test('instances recover in quarter-second steps and expire independently',()=>{
  let s=leechOnHit(createLeechState(),{damage:100,lifeRate:.5,lifeCap:20,duration:2}).state;
  s=leechOnHit(s,{damage:100,lifeRate:.5,lifeCap:40,duration:1}).state;
  let step=advanceLeech(s,{dt:.25,hp:0,maxHp:100});
  assert.equal(step.hp,10);
  assert.equal(step.state.life.length,2);
  step=advanceLeech(step.state,{dt:.75,hp:step.hp,maxHp:100});
  assert.equal(step.state.life.length,1,'shorter instance expires after one second');
  assert.equal(step.state.life[0].time,1);
  step=advanceLeech(step.state,{dt:.75,hp:step.hp,maxHp:100});
  assert.equal(step.state.life.length,1);
  assert.equal(step.state.life[0].time,.25);
  step=advanceLeech(step.state,{dt:.25,hp:step.hp,maxHp:100});
  assert.deepEqual(step.state.life,[]);
});

test('instant leech is immediate and both recovery channels prevent overflow',()=>{
  const result=leechOnHit(createLeechState(),{damage:100,lifeInstant:.5,manaInstant:.5,hp:95,maxHp:100,mana:98,maxMana:100});
  assert.equal(result.hp,100);assert.equal(result.mana,100);
  const tick=advanceLeech({version:1,life:[{remaining:20,rate:20,time:1}],mana:[{remaining:20,rate:20,time:1}],energyShield:[]},{dt:.25,hp:99,maxHp:100,mana:99,maxMana:100});
  assert.equal(tick.hp,100);assert.equal(tick.mana,100);
  assert.equal(tick.hpRecovered,1);assert.equal(tick.manaRecovered,1);
});

test('full resources clear active instances to avoid accumulation',()=>{
  const {state}=leechOnHit(createLeechState(),{damage:50,lifeRate:.2,duration:2,hp:100,maxHp:100});
  const tick=advanceLeech(state,{dt:.25,hp:100,maxHp:100});
  assert.equal(tick.hp,100);assert.deepEqual(tick.state.life,[]);
});

test('state round-trips through JSON and rejects malformed persisted values',()=>{
  const created=leechOnHit(createLeechState(),{damage:40,lifeRate:.2,manaRate:.5,duration:3}).state;
  const restored=validateLeechState(JSON.parse(JSON.stringify(created)));
  assert.deepEqual(restored,created);
  assert.throws(()=>validateLeechState({...created,version:2}),/Invalid leech state/);
  assert.throws(()=>validateLeechState({...created,life:[{remaining:-1,rate:1,time:2}]}),/non-negative/);
  assert.throws(()=>validateLeechState({...created,mana:[{remaining:1,rate:1,time:Infinity}]}),/finite/);
});

test('zero damage, rates, duration, or cap create no instances',()=>{
  const result=leechOnHit(createLeechState(),{damage:100,lifeRate:.2,manaRate:.2,lifeCap:0,manaCap:5,duration:0});
  assert.deepEqual(result.state,createLeechState());
  const noHit=leechOnHit(result.state,{damage:0,lifeRate:1,manaRate:1,duration:5});
  assert.deepEqual(noHit.state,createLeechState());
});

test('persisted instances reject forged duration, totals, and remaining mismatch',()=>{
  const base=createLeechState();
  assert.throws(()=>validateLeechState({...base,life:[{remaining:11,rate:1,time:11}]}),/duration/);
  assert.throws(()=>validateLeechState({...base,life:Array.from({length:257},()=>({remaining:1,rate:1,time:1}))}),/limit/);
  assert.throws(()=>validateLeechState({...base,life:[{remaining:3,rate:1,time:2}]}),/match/);
  assert.throws(()=>validateLeechState({...base,life:[{remaining:1e13,rate:1e13,time:1}]}),/large/);
});

test('advance caps actual recovery and clears full-resource instances',()=>{
  const state=leechOnHit(createLeechState(),{damage:100,lifeRate:1,duration:3}).state;
  const capped=advanceLeech(state,{dt:1,hp:0,maxHp:100,lifeCap:5});
  assert.equal(capped.hpRecovered,5);
  assert.equal(capped.hp,5);
  const full=advanceLeech(capped.state,{dt:.25,hp:100,maxHp:100});
  assert.deepEqual(full.state.life,[]);
});

test('energy shield snapshots PoB base duration and effective speed independently',()=>{
  const result=leechOnHit(createLeechState(),{damage:1e6,energyShieldRate:.01,maxEnergyShield:1000,energyShieldSpeedMod:1.3});
  assert.deepEqual(result.state.energyShield,[{remaining:130,rate:26,time:5}]);
  assert.deepEqual(result.state.life,[]);
  assert.deepEqual(result.state.mana,[]);
  const next=leechOnHit(result.state,{damage:2500,energyShieldRate:.01,maxEnergyShield:1000,energyShieldSpeedMod:2});
  assert.deepEqual(next.state.energyShield,[{remaining:130,rate:26,time:5},{remaining:50,rate:40,time:1.25}]);
  assert.deepEqual(result.state.energyShield,[{remaining:130,rate:26,time:5}]);
  assert.deepEqual(validateLeechState(JSON.parse(JSON.stringify(next.state))),next.state);
});

test('energy shield keeps independent hits above the shared cap and applies recovery after the cap',()=>{
  let state=createLeechState();
  for(let i=0;i<10;i++)state=leechOnHit(state,{damage:1e6,energyShieldRate:.01,maxEnergyShield:1000,energyShieldSpeedMod:1.3}).state;
  assert.equal(state.energyShield.length,10);
  const step=advanceLeech(state,{dt:.25,energyShield:0,maxEnergyShield:1000,energyShieldCap:100,energyShieldRecoveryMod:1.5});
  assert.equal(step.energyShield,37.5);
  assert.equal(step.energyShieldRecovered,37.5);
  assert.equal(step.state.energyShield.length,10);
  assert.deepEqual(step.state.energyShield[0],{remaining:123.5,rate:26,time:4.75});
  assert.deepEqual(state.energyShield[0],{remaining:130,rate:26,time:5});
});

test('energy shield integrates the shared cap across partial-step expirations',()=>{
  const state=createLeechState();
  state.energyShield=Array.from({length:6},()=>({remaining:2.5,rate:20,time:.125}));
  state.energyShield.push({remaining:20,rate:20,time:1});
  const whole=advanceLeech(state,{dt:.25,energyShield:0,maxEnergyShield:1000,energyShieldCap:100});
  assert.equal(whole.energyShield,15);
  assert.deepEqual(whole.state.energyShield,[{remaining:15,rate:20,time:.75}]);
  const half=advanceLeech(state,{dt:.125,energyShield:0,maxEnergyShield:1000,energyShieldCap:100});
  const rest=advanceLeech(half.state,{dt:.125,energyShield:half.energyShield,maxEnergyShield:1000,energyShieldCap:100});
  assert.equal(rest.energyShield,whole.energyShield);
  assert.deepEqual(rest.state,whole.state);
});

test('energy shield fills and clears independently of life and mana',()=>{
  const state=leechOnHit(createLeechState(),{damage:100,lifeRate:.2,manaRate:.2,energyShieldRate:1,maxEnergyShield:1000}).state;
  const step=advanceLeech(state,{dt:.25,hp:0,maxHp:100,mana:0,maxMana:100,energyShield:999,maxEnergyShield:1000});
  assert.equal(step.energyShield,1000);
  assert.equal(step.energyShieldRecovered,1);
  assert.deepEqual(step.state.energyShield,[]);
  assert.equal(step.state.life.length,1);
  assert.equal(step.state.mana.length,1);
  const full=advanceLeech(state,{dt:0,hp:0,maxHp:100,mana:0,maxMana:100,energyShield:1000,maxEnergyShield:1000});
  assert.deepEqual(full.state.energyShield,[]);
});

test('current leech state requires energy shield and validates its duration and totals',()=>{
  assert.deepEqual(createLeechState(),{version:1,life:[],mana:[],energyShield:[]});
  assert.throws(()=>validateLeechState({version:1,life:[],mana:[]}),/Invalid leech state/);
  assert.throws(()=>validateLeechState({...createLeechState(),energyShield:[{remaining:101,rate:20,time:5.05}]}),/duration/);
  assert.throws(()=>validateLeechState({...createLeechState(),energyShield:[{remaining:130,rate:20,time:5}]}),/match/);
  assert.throws(()=>leechOnHit(createLeechState(),{damage:100,energyShieldRate:-.01,maxEnergyShield:1000}),/non-negative/);
  assert.throws(()=>advanceLeech(createLeechState(),{maxEnergyShield:1000,energyShieldCap:-1}),/non-negative/);
});

test('zero ES damage, source, shield or speed creates no active instance',()=>{
  for(const patch of [{damage:0},{energyShieldRate:0},{maxEnergyShield:0},{energyShieldSpeedMod:0}]){
    const result=leechOnHit(createLeechState(),{damage:100,energyShieldRate:.01,maxEnergyShield:1000,...patch});
    assert.deepEqual(result.state.energyShield,[]);
  }
  const state=leechOnHit(createLeechState(),{damage:1e6,energyShieldRate:.01,maxEnergyShield:1000}).state;
  const blocked=advanceLeech(state,{dt:.25,energyShield:0,maxEnergyShield:1000,energyShieldCap:0});
  assert.equal(blocked.energyShield,0);
  assert.deepEqual(blocked.state.energyShield,[{remaining:95,rate:20,time:4.75}]);
});
