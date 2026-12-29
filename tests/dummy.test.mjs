import test from 'node:test';
import assert from 'node:assert/strict';
import {CLASSES} from '../src/core/data.mjs';
import {advanceGame,createGame,generateItem,getStats,runDummy,perform,serializeGame,deserializeGame,claimOffline} from '../src/core/engine.mjs';
import {makePobMod} from '../src/items/pob-mods.mjs';
import {prepareSupportSockets,setGemInstanceProgress} from './support-fixtures.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const channels=['physical','fire','cold','lightning','chaos'];
test('冰霜五辅助真实断档、满层起手和同档一小时对照',()=>{
  const s=createGame('witch',931);s.level=38;
  equipGemAttributes(s,4);
  prepareSupportSockets(s,5);
  assert.ok(perform(s,'skill',{skillId:'frost'}).ok);
  setGemInstanceProgress(s,'frost',{level:10,xp:0});
  // mechanic-orb-* 已删：五辅助改用原版辅助，无充能球来源时 orb 策略不可选，
  // full 起手只剩怒气/专注，对断档法术总伤可与普通相同，只校验报告合法。
  for(const id of ['echo','faster-casting','added-cold','crit-damage','elemental-focus'])assert.ok(perform(s,'support',{id}).ok);
  assert.equal(getStats(s).gemLayout.mainActive,true);
  assert.equal(getStats(s).gemLayout.active.length,5);
  const options={seconds:60,boss:true,full:false},r=runDummy(s,options);
  assert.ok(r.starved>0&&r.crit>0);assert.deepEqual(runDummy(deserializeGame(serializeGame(s)),options),r);
  assert.equal(perform(s,'orb',{id:'retain'}).ok,false);
  checkReport(runDummy(s,{...options,full:true}),{...options,full:true});
  s.running=true;const copy=structuredClone(s);runDummy(s,options);advanceGame(s,3600);claimOffline(copy,3600);assert.deepEqual(s,copy);
});
function close(actual,expected){
  assert.ok(Math.abs(actual-expected)<=1e-8*Math.max(1,expected),`${actual} ≠ ${expected}`);
}
function checkReport(r,{seconds,boss,full}){
  assert.equal(r.seconds,seconds);
  assert.equal(r.boss,boss);
  assert.equal(r.full,full);
  for(const key of ['total','dps','direct','dot','crit','starved']){
    assert.ok(Number.isFinite(r[key])&&r[key]>=0,key);
  }
  for(const key of channels)assert.ok(Number.isFinite(r.parts[key])&&r.parts[key]>=0,key);
  assert.ok(r.direct>0);
  assert.ok(r.crit<=r.direct);
  assert.ok(r.starved<=seconds);
  close(r.dps,r.total/seconds);
  close(r.direct+r.dot,r.total);
  close(channels.reduce((sum,key)=>sum+r.parts[key],0),r.total);
}

for(const [classId,skillId,modId,bonus] of [
  ['duelist','heavy','LocalCriticalStrikeChance6',.38],
  ['witch','frost','SpellCriticalStrikeChance5',.89],
]){
  test(`${skillId} dummy critical damage uses the matching PoB weapon suffix`,()=>{
    const s=createGame(classId,931);
    s.level=75;
    equipGemAttributes(s);
    if(classId==='witch'){const helmet=generateItem(s,75,'rare','helmet');helmet.suffixes=[makePobMod(helmet,'Intelligence8',()=>.99999)];s.equipment.helmet=helmet;} // lvl75 wand int req; duelist keeps attribute gear or heavy falls back to normal attack
    assert.ok(perform(s,'skill',{skillId}).ok);
    const weapon=generateItem(s,75,'normal','weapon',s.equipment.weapon.weaponType);
    s.equipment.weapon=weapon;
    s.seed=1;
    prepareSupportSockets(s,1,'weapon');
    const options={seconds:60,boss:true,full:false};
    const chance=getStats(s).critChance;
    const normal=runDummy(s,options);
    assert.ok(normal.crit>0);
    weapon.rarity='magic';
    if(skillId==='frost'){
      weapon.suffixes=[makePobMod(weapon,'LocalCriticalStrikeChance6',()=>.99999)];
      assert.equal(getStats(s).critChance,chance);
      assert.deepEqual(runDummy(s,options),normal);
    }
    weapon.suffixes=[makePobMod(weapon,modId,()=>.99999)];
    const restored=deserializeGame(serializeGame(s));
    close(getStats(restored).critChance,chance*(1+bonus));
    const boosted=runDummy(restored,options);
    checkReport(boosted,options);
    assert.ok(boosted.crit>normal.crit);
    assert.ok(boosted.dps>normal.dps);
  });
}

test('every paused starter can test a dummy without spending live resources or advancing time',()=>{
  const options={seconds:10,boss:false,full:false};
  for(const {id} of CLASSES){
    const s=createGame(id,42),before=structuredClone(s);
    const report=runDummy(s,options);
    checkReport(report,options);
    assert.equal(report.starved,0,id);
    assert.deepEqual(s,before,id);
  }
});

test('dummy runs are repeatable across modes and leave an ongoing encounter and RNG untouched',()=>{
  const s=createGame('ranger',412);
  s.running=true;
  advanceGame(s,.375);
  assert.ok(s.enemy);
  const before=structuredClone(s),options={seconds:30,boss:true,full:false};
  const first=runDummy(s,options),snapshot=structuredClone(first);
  checkReport(first,options);
  assert.equal(first.dot,0);
  assert.deepEqual(s,before);
  const alternate={seconds:10,boss:false,full:true};
  checkReport(runDummy(s,alternate),alternate);
  assert.deepEqual(first,snapshot);
  const repeat=runDummy(s,options);
  assert.deepEqual(repeat,snapshot);
  assert.notEqual(repeat.parts,first.parts);
  assert.deepEqual(s,before);
});

test('converted hits and caustic ground count once in both damage breakdowns',()=>{
  const s=createGame('ranger',17);
  s.level=10;assert.ok(perform(s,'skill',{skillId:'poison'}).ok);
  const options={seconds:60,boss:true,full:true};
  const r=runDummy(s,options);
  checkReport(r,options);
  assert.ok(r.dot>0);
  assert.ok(r.parts.physical>0);
  assert.ok(r.parts.chaos>r.dot);
});

test('dummy rejects unsupported times and non-boolean switches without changing the character',()=>{
  const s=createGame('witch',31),before=structuredClone(s);
  const options={seconds:30,boss:false,full:true};
  for(const seconds of [-10,0,9,10.5,20,61,NaN,Infinity,'30',null,true]){
    assert.throws(()=>runDummy(s,{...options,seconds}),`seconds=${seconds}`);
  }
  for(const key of ['boss','full'])for(const value of [0,1,'false','true',null,{},[]]){
    assert.throws(()=>runDummy(s,{...options,[key]:value}),`${key}=${value}`);
  }
  assert.deepEqual(s,before);
});
