import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,claimOffline,createGame,deserializeGame,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {chargeSnapshot} from '../src/combat/charges.mjs';
import {exportBuild, importBuild} from '../src/core/builds.mjs';
import {orbText, orbView} from '../src/ui/orb-view.mjs';
import {grantMechanicGem} from './mechanic-sources.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';

function choose(s,id){
  if(id==='off'){
    for(const orb of ['frenzy','power','endurance']){
      const support='mechanic-orb-'+orb;
      const linked=equippedGemGroups(s).some(group=>group.supports.some(member=>member.definition?.id===support));
      if(linked)assert.ok(perform(s,'support',{id:support}).ok,support);
    }
    return;
  }
  for(const orb of ['frenzy','power','endurance'])grantMechanicGem(s,'orb',orb);
  assert.ok(perform(s,'orb',{id}).ok,id);
}
test('reject modified orb caps, duration, impossible coverage and invalid timers',()=>{
  const s=encounter();strike(s);
  for(const change of [c=>c.cap=4,c=>c.duration=8,c=>c.stats.bossCoveredTicks=99,c=>c.stacks.power=[.1],c=>c.enabled=false,
    c=>c.sources.warcry=true,c=>c.cap.frenzy++,c=>c.duration.power+=.25,c=>c.sources.endurance=false]){
    const copy=structuredClone(s);change(copy.charges);
    assert.throws(()=>deserializeGame(serializeGame(copy)),/三色球/);
  }
});
function encounter(id='retain'){
  const s=createGame('witch',732);
  choose(s,id);
  s.running=true;
  advanceGame(s,.25);
  Object.assign(s.enemy,{hp:1e6,maxHp:1e6,interval:10});
  s.autoFlask=false;
  return s;
}
function stacks(s,green,blue,red){
  assert.deepEqual(chargeSnapshot(s.charges).stacks,{frenzy:green,power:blue,endurance:red});
}
function strike(s,crit=false){
  // The starter spell has no accuracy roll, so its first draw decides the crit.
  s.seed=crit?1:10000;
  s.mana=getStats(s).manaCap;
  const active=equippedGemGroups(s).flatMap(group=>group.active)[0];
  gemRuntimeFor(s,active.instance.id).actionTimer=getStats(s).interval;
  advanceGame(s,.25);
  assert.equal(s.lastHit.at,s.elapsed);
  assert.equal(s.lastHit.crit,crit);
  return s.lastHit.raw;
}
function holdPlayerAction(s){
  const active=equippedGemGroups(s).flatMap(group=>group.active).find(member=>member.instance);
  assert.ok(active,'expected an equipped active gem instance');
  gemRuntimeFor(s,active.instance.id).actionTimer=0;
}
function incoming(s,damage){
  s.mana=0;holdPlayerAction(s);s.enemyTimer=s.enemy.interval;s.enemy.damage=damage;s.seed=10000;
  advanceGame(s,.25);
  assert.equal(s.lastWound.at,s.elapsed);
  return s.lastWound.mitigated;
}

test('a new character without orb sources stays inactive; active timers and statistics round-trip',()=>{
  const fresh=createGame('witch',732);
  assert.equal(fresh.charges.enabled,false);
  const restored=deserializeGame(serializeGame(fresh));
  restored.running=true;advanceGame(restored,10);
  assert.ok(restored.actionCount>0);
  assert.equal(restored.charges.enabled,false);
  assert.equal(restored.charges.stats.generated,0);
  const s=encounter();strike(s,true);strike(s);
  assert.deepEqual(deserializeGame(serializeGame(s)).charges,s.charges);
});

test('switching strategy or removing all orb sources removes unavailable stacks; rejected choices preserve them',()=>{
  const s=encounter();strike(s,true);incoming(s,10);s.running=false;
  stacks(s,1,1,1);
  assert.equal(perform(s,'orb',{id:'invalid'}).ok,false);
  stacks(s,1,1,1);
  choose(s,'clear');stacks(s,0,0,0);
  s.running=true;strike(s);stacks(s,1,0,0);
  s.running=false;choose(s,'off');stacks(s,0,0,0);
  assert.equal(s.charges.enabled,false);
});

test('a killing hit grants green then kill grants blue and red only retained across encounters in retain mode',()=>{
  for(const id of ['retain','clear']){
    const s=encounter(id);s.enemy.hp=1;
    strike(s);
    assert.equal(s.kills,1);assert.equal(s.charges.stats.kills,1);
    assert.equal(s.charges.stats.generated,3);
    holdPlayerAction(s);advanceGame(s,.25);
    assert.ok(s.enemy);
    const n=id==='retain'?1:0;stacks(s,n,n,n);
  }
});

test('full green spends on the next hit; full blue waits for a crit and multiplies green',()=>{
  const s=encounter();s.enemy.isBoss=true;
  strike(s,true);stacks(s,1,1,0);
  strike(s);strike(s);stacks(s,3,3,0);
  const ordinary=structuredClone(s),control=structuredClone(s);
  control.running=false;choose(control,'off');control.running=true;
  // Compare unmitigated rolls with the same seed, allowing independent rounding.
  const plain=structuredClone(control);
  assert.ok(Math.abs(strike(ordinary)-strike(plain)*1.25)<=1);
  assert.equal(ordinary.charges.stats.consumed,3);stacks(ordinary,1,3,0);
  assert.ok(Math.abs(strike(s,true)-strike(control,true)*1.25**2)<=1.3);
  assert.equal(s.charges.stats.consumed,6);stacks(s,1,1,0);
});

test('zero damage grants and spends nothing; full red reduces one hit by 30%; death clears retain',()=>{
  const s=encounter();incoming(s,0);stacks(s,0,0,0);
  const first=incoming(s,10);assert.ok(first>0);
  incoming(s,10);incoming(s,10);stacks(s,0,0,3);
  incoming(s,0);stacks(s,0,0,3);
  assert.ok(Math.abs(incoming(s,10)-first*.7)<1e-8);
  assert.equal(s.charges.stats.consumed,3);stacks(s,0,0,1);
  strike(s,true);stacks(s,1,1,1);
  incoming(s,1e6);assert.ok(s.recovery>0);stacks(s,0,0,0);
});

test('pause freezes timers; boss coverage counts only active boss ticks until expiry at four seconds',()=>{
  const s=encounter();strike(s);
  assert.equal(s.charges.stats.bossTicks,0);
  s.enemy.isBoss=true;s.stunTimer=10;s.running=false;
  const before=structuredClone(s.charges);
  advanceGame(s,5);claimOffline(s,10);assert.deepEqual(s.charges,before);
  s.running=true;advanceGame(s,3.75);stacks(s,1,0,0);
  advanceGame(s,.25);stacks(s,0,0,0);
  const snapshot=chargeSnapshot(s.charges);
  assert.equal(snapshot.stats.bossTicks,16);assert.equal(snapshot.bossCoverage,15/16);
});

test('offline and quarter-second combat agree on boss generation, spending, uptime and damage',()=>{
  const live=encounter();live.enemy.isBoss=true;
  const offline=structuredClone(live);
  claimOffline(offline,30);
  for(let i=0;i<120;i++)advanceGame(live,.25);
  assert.ok(live.charges.stats.consumed>0);
  assert.equal(live.charges.stats.bossTicks,120);
  assert.deepEqual(offline.charges,live.charges);
  assert.equal(offline.enemy.hp,live.enemy.hp);assert.equal(offline.seed,live.seed);
});

test('each source unlocks its own colour and unlinking one keeps the other timers intact',()=>{
  const s=createGame('witch',732);
  const blue=grantMechanicGem(s,'orb','power');
  assert.ok(perform(s,'orb',{id:'retain'}).ok);
  s.running=true;advanceGame(s,.25);
  Object.assign(s.enemy,{hp:1e6,maxHp:1e6,interval:10});
  strike(s,true);incoming(s,10);stacks(s,0,1,0);
  const green=grantMechanicGem(s,'orb','frenzy');
  strike(s,true);stacks(s,1,2,0);
  const timer=s.charges.stacks.frenzy[0];
  assert.ok(perform(s,'support',{id:blue}).ok);
  stacks(s,1,0,0);
  assert.equal(s.charges.stacks.frenzy[0],timer);
  assert.match(orbText(s),/绿球 1\/3 .*狂怒球辅助/);
  assert.match(orbText(s),/蓝球 · 暂无来源/);
  assert.doesNotMatch(orbView(s,getStats(s).mechanicAccess),/星轨|\[object Object\]|三色同时开启/);
  assert.ok(perform(s,'support',{id:green}).ok);
  assert.equal(s.charges.enabled,false);
  assert.equal(perform(s,'orb',{id:'retain'}).ok,false);
});

test('real power charge passives increase duration and cap in combat, saves and shared builds',()=>{
  const s=createGame('witch',732);
  s.level=70;
  grantMechanicGem(s,'orb','power');
  assert.ok(perform(s,'orb',{id:'retain'}).ok);
  assert.ok(perform(s,'allocate-path',{nodeId:'pob-20528'}).ok);
  assert.ok(s.allocated.includes('pob-8302'));
  assert.deepEqual(s.charges.cap,{frenzy:3,power:4,endurance:3});
  assert.equal(s.charges.duration.power,5);
  s.running=true;advanceGame(s,.25);
  Object.assign(s.enemy,{hp:1e7,maxHp:1e7,interval:10,isBoss:true});
  for(let i=0;i<4;i++)strike(s);
  stacks(s,0,4,0);
  assert.match(orbText(s),/蓝球 4\/4 · 每层 5 秒 · 4.25 秒后掉层/);
  assert.deepEqual(deserializeGame(serializeGame(s)).charges,s.charges);
  const box=importBuild(exportBuild(s));
  assert.deepEqual(box.charges.sources,s.charges.sources);
  assert.deepEqual(box.charges.cap,s.charges.cap);
  assert.deepEqual(box.charges.duration,s.charges.duration);
  stacks(box,0,0,0);
  const after=structuredClone(s);
  strike(after,true);stacks(after,0,1,0);
  assert.equal(after.charges.stats.consumed,4);
  s.currency.regret=2;
  for(const nodeId of ['pob-20528','pob-8302'])assert.ok(perform(s,'refund-node',{nodeId}).ok);
  assert.equal(s.charges.cap.power,3);
  assert.deepEqual(s.charges.stacks.power,[4,4,4]);
  assert.deepEqual(deserializeGame(serializeGame(s)).charges,s.charges);
});
