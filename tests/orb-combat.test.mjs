import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,claimOffline,createGame,deserializeGame,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {chargeSnapshot,fillCharges,frenzyDamageMultiplier,grantSkillCharge} from '../src/combat/charges.mjs';
import {exportBuild, importBuild} from '../src/core/builds.mjs';
import {renderCharacterSheet} from '../src/ui/character-attributes-view.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';

// Original charge rules: 10 second duration, gaining a charge refreshes
// the whole type, kills never clear charges, there is no clear/retain
// strategy and no orb card, and full stacks are never auto-consumed.
// Frenzy is 4% more damage (and +4% attack/cast speed) per charge,
// power is 40% increased crit chance per charge, endurance is +4%
// elemental resistance and +4% additional physical reduction per charge.
function encounter(){
  const s=createGame('witch',732);
  s.level=100;
  // Random-charge-on-kill notable: a real source that enables charges
  // (all three colours) by itself, with no strategy choice.
  assert.ok(perform(s,'allocate-path',{nodeId:'pob-47471'}).ok);
  assert.equal(s.charges.enabled,true);
  assert.equal(s.charges.sources.randomChargeOnKillChance,.12);
  assert.equal('strategy' in s.charges,false);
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
  return s.lastWound;
}

test('reject modified orb caps, duration, impossible coverage and invalid timers',()=>{
  const s=encounter();fillCharges(s.charges);stacks(s,3,3,3);
  for(const change of [c=>c.cap=4,c=>c.duration=8,c=>c.stats.bossCoveredTicks=99,c=>c.stacks.power=[.1],c=>c.enabled=false,
    c=>c.sources.frenzy=true,c=>c.cap.frenzy++,c=>c.duration.power+=.25,c=>c.sources.randomChargeOnKillChance=.13]){
    const copy=structuredClone(s);change(copy.charges);
    assert.throws(()=>deserializeGame(serializeGame(copy)),/三色球/);
  }
});

test('a new character without orb sources stays inactive; active timers and statistics round-trip',()=>{
  const fresh=createGame('witch',732);
  assert.equal(fresh.charges.enabled,false);
  const restored=deserializeGame(serializeGame(fresh));
  restored.running=true;advanceGame(restored,10);
  assert.ok(restored.actionCount>0);
  assert.equal(restored.charges.enabled,false);
  assert.equal(restored.charges.stats.generated,0);
  const s=encounter();strike(s,true);strike(s);
  assert.deepEqual(s.charges.duration,{frenzy:10,power:10,endurance:10});
  assert.deepEqual(deserializeGame(serializeGame(s)).charges,s.charges);
});

test('there is no orb strategy action; removing the source removes stacks, rejected choices preserve them',()=>{
  const s=encounter();fillCharges(s.charges);stacks(s,3,3,3);
  for(const id of ['retain','clear','invalid']){
    assert.equal(perform(s,'orb',{id}).ok,false,id);
    stacks(s,3,3,3);
  }
  assert.equal(s.charges.stats.consumed,0);
  s.currency.regret=3;
  assert.ok(perform(s,'refund-node',{nodeId:'pob-47471'}).ok);
  // The two small random-charge nodes remain: chance drops, stacks stay.
  assert.equal(s.charges.sources.randomChargeOnKillChance,.04);
  stacks(s,3,3,3);
  for(const nodeId of ['pob-31137','pob-35737'])
    assert.ok(perform(s,'refund-node',{nodeId}).ok);
  stacks(s,0,0,0);
  assert.equal(s.charges.enabled,false);
});

test('a kill grants nothing by itself here and never clears existing charges',()=>{
  const s=encounter();
  for(const type of ['frenzy','power','endurance'])grantSkillCharge(s.charges,type);
  stacks(s,1,1,1);
  Object.assign(s.enemy,{hp:1,maxHp:1});
  s.seed=10000;s.mana=getStats(s).manaCap;
  const active=equippedGemGroups(s).flatMap(group=>group.active)[0];
  gemRuntimeFor(s,active.instance.id).actionTimer=getStats(s).interval;
  advanceGame(s,.25);
  assert.equal(s.kills,1);assert.equal(s.charges.stats.kills,1);
  assert.equal(s.charges.stats.generated,3);
  // The old clear-on-kill boundary is gone: only the tick elapsed.
  assert.deepEqual(s.charges.stacks,{frenzy:[9.75],power:[9.75],endurance:[9.75]});
  holdPlayerAction(s);advanceGame(s,.25);
  assert.ok(s.enemy);
  assert.deepEqual(s.charges.stacks,{frenzy:[9.5],power:[9.5],endurance:[9.5]});
});

test('full charges fold the original per-charge effects and are never auto-consumed',()=>{
  const s=encounter();
  const base=getStats(s);
  fillCharges(s.charges);stacks(s,3,3,3);
  const full=getStats(s);
  const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} vs ${b}`);
  near(full.attackSpeed-base.attackSpeed,.12);
  near(full.castSpeed-base.castSpeed,.12);
  near(full.critChancePct-base.critChancePct,1.2);
  near(full.critChance,base.critChance*2.2);
  near(full.resistance-base.resistance,.12);
  near(full.reduction-base.reduction,.12);
  assert.deepEqual(full.chargeCounts,{frenzy:3,power:3,endurance:3});
  assert.equal(frenzyDamageMultiplier(s.charges),1+.04*3);
  // Damage carries the frenzy more multiplier against a chargeless clone.
  const control=structuredClone(s);
  control.charges.stacks={frenzy:[],power:[],endurance:[]};
  assert.ok(Math.abs(strike(s)-strike(control)*(1+.04*3))<=1);
  stacks(s,3,3,3);
  assert.equal(s.charges.stats.consumed,0);
  // A crit at full power (and full frenzy) spends nothing either.
  strike(s,true);
  stacks(s,3,3,3);
  assert.equal(s.charges.stats.consumed,0);
});

test('zero damage spends nothing; full endurance mitigates by resistance/reduction; death clears',()=>{
  const s=encounter();
  incoming(s,0);stacks(s,0,0,0);
  const plain=incoming(structuredClone(s),10);
  for(let i=0;i<3;i++)grantSkillCharge(s.charges,'endurance');
  stacks(s,0,0,3);
  const guarded=incoming(s,10);
  // +12% additional physical reduction on the same raw hit.
  assert.ok(Math.abs(guarded.mitigated-(plain.mitigated-plain.raw*.12))<1e-9,
    `${guarded.mitigated} vs ${plain.mitigated-plain.raw*.12}`);
  stacks(s,0,0,3);
  assert.equal(s.charges.stats.consumed,0);
  incoming(s,0);stacks(s,0,0,3);
  incoming(s,1e6);assert.ok(s.recovery>0);stacks(s,0,0,0);
});

test('pause freezes timers; boss coverage counts only active boss ticks until expiry at ten seconds',()=>{
  const s=encounter();grantSkillCharge(s.charges,'frenzy');
  assert.equal(s.charges.stats.bossTicks,0);
  s.enemy.isBoss=true;s.enemy.damage=0;s.stunTimer=20;s.running=false;
  const before=structuredClone(s.charges);
  advanceGame(s,5);claimOffline(s,10);assert.deepEqual(s.charges,before);
  s.running=true;advanceGame(s,9.75);stacks(s,1,0,0);
  advanceGame(s,.25);stacks(s,0,0,0);
  const snapshot=chargeSnapshot(s.charges);
  assert.equal(snapshot.stats.bossTicks,40);assert.equal(snapshot.bossCoverage,39/40);
});

test('offline and quarter-second combat agree on boss charges, uptime and damage',()=>{
  const live=encounter();live.enemy.isBoss=true;live.enemy.damage=0;
  fillCharges(live.charges);
  const offline=structuredClone(live);
  claimOffline(offline,30);
  for(let i=0;i<120;i++)advanceGame(live,.25);
  assert.equal(live.charges.stats.generated,9);
  assert.equal(live.charges.stats.consumed,0);
  assert.equal(live.charges.stats.bossTicks,120);
  assert.equal(live.charges.stats.bossCoveredTicks,39);
  stacks(live,0,0,0);
  assert.deepEqual(offline.charges,live.charges);
  assert.equal(offline.enemy.hp,live.enemy.hp);assert.equal(offline.seed,live.seed);
});

test('charge counts live on the character sheet; there is no orb card or strategy text',()=>{
  const s=encounter();
  for(const type of ['frenzy','power','endurance'])grantSkillCharge(s.charges,type);
  const sheet=renderCharacterSheet(getStats(s),{charges:s.charges});
  assert.match(sheet,/狂怒球 1 \/ 上限 3/);
  assert.match(sheet,/暴击球 1 \/ 上限 3/);
  assert.match(sheet,/耐力球 1 \/ 上限 3/);
  assert.doesNotMatch(sheet,/orb-panel|三色球策略|击杀后清空|跨遭遇保留/);
  assert.equal(getStats(s).mechanicAccess.orb,true);
  assert.equal(getStats(s).mechanicAccess.orbs.randomChargeOnKillChance,.12);
});

test('real power charge passives increase duration and cap in saves and shared builds',()=>{
  const s=createGame('witch',732);
  s.level=70;
  assert.ok(perform(s,'allocate-path',{nodeId:'pob-9261'}).ok);
  assert.ok(perform(s,'allocate-path',{nodeId:'pob-20528'}).ok);
  assert.ok(s.allocated.includes('pob-8302'));
  assert.deepEqual(s.charges.cap,{frenzy:3,power:4,endurance:3});
  assert.equal(s.charges.duration.power,12);
  assert.equal(s.charges.duration.frenzy,10);
  assert.deepEqual(s.charges.stacks.power,[0]);
  s.running=true;advanceGame(s,.25);
  Object.assign(s.enemy,{hp:1e7,maxHp:1e7,interval:10,isBoss:true});
  for(let i=0;i<4;i++)strike(s);
  assert.deepEqual(s.charges.stacks.power,[0]);
  assert.equal(s.charges.sources.minPowerCharges,1);
  assert.deepEqual(deserializeGame(serializeGame(s)).charges,s.charges);
  const text=exportBuild(s);
  assert.equal(text.includes('orbStrategy'),false);
  const box=importBuild(text);
  assert.deepEqual(box.charges.sources,s.charges.sources);
  assert.deepEqual(box.charges.cap,s.charges.cap);
  assert.deepEqual(box.charges.duration,s.charges.duration);
  stacks(box,0,1,0);
  // A legacy build carrying orbStrategy still imports, field ignored.
  const legacy=JSON.parse(text);legacy.build.orbStrategy='retain';
  assert.deepEqual(importBuild(JSON.stringify(legacy)).charges.cap,s.charges.cap);
  s.currency.regret=2;
  for(const nodeId of ['pob-20528','pob-8302'])assert.ok(perform(s,'refund-node',{nodeId}).ok);
  assert.equal(s.charges.cap.power,3);
  assert.equal(s.charges.duration.power,10);
  assert.deepEqual(s.charges.stacks.power,[0]);
  assert.deepEqual(deserializeGame(serializeGame(s)).charges,s.charges);
});
