import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MONSTER_DYNAMIC_319_SOURCE,monsterBerserkerEffects,monsterCullingImmune,
  monsterElementalAffinity,monsterAffinityEffects,monsterDynamicDamageTakenPct,
} from '../src/combat/monster-dynamic-319.mjs';
import {outgoing,enemyHitTypedParts} from '../src/combat/defense.mjs';

const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-10,`${actual} != ${expected}`);

test('3.19 Berserker scales all exported modifiers linearly with life lost and cannot be culled',()=>{
  assert.equal(MONSTER_DYNAMIC_319_SOURCE.revision,1243812);
  const enemy={monsterMods:['berserker'],hp:100,maxHp:100};
  assert.equal(monsterCullingImmune(enemy),true);
  assert.deepEqual(monsterBerserkerEffects(enemy),{
    damagePct:0,attackSpeedPct:0,castSpeedPct:0,movementSpeedPct:0,damageTakenPct:-0,sizePct:0,
  });
  enemy.hp=50;
  const half=monsterBerserkerEffects(enemy);
  near(half.damagePct,.2);near(half.attackSpeedPct,.375);near(half.castSpeedPct,.375);
  near(half.movementSpeedPct,.2);near(half.damageTakenPct,-.15);near(half.sizePct,.25);
  assert.strictEqual(monsterBerserkerEffects(enemy),half);
  enemy.hp=1;
  near(monsterBerserkerEffects(enemy).damagePct,.396);
  enemy.hp=-10;
  const maximum=monsterBerserkerEffects(enemy);
  near(maximum.damagePct,.4);near(maximum.attackSpeedPct,.75);near(maximum.castSpeedPct,.75);
  near(maximum.movementSpeedPct,.4);near(maximum.damageTakenPct,-.3);near(maximum.sizePct,.5);
  enemy.monsterMods=[];
  assert.equal(monsterCullingImmune(enemy),false);
  near(monsterBerserkerEffects(enemy).damagePct,0);
});

test('Empowered Elements cycles fire/cold/lightning/physical/chaos every four seconds from encounter start',()=>{
  const enemy={monsterMods:['empowered-elements'],startedAt:10};
  const phases=[[10,'fire'],[13.999,'fire'],[14,'cold'],[18,'lightning'],[22,'physical'],[26,'chaos'],[30,'fire']];
  for(const [now,expected] of phases)assert.equal(monsterElementalAffinity(enemy,now),expected);
  assert.equal(monsterElementalAffinity({...enemy,monsterMods:[]},14),null);
  const restored=JSON.parse(JSON.stringify(enemy));
  assert.deepEqual(monsterAffinityEffects(restored,27),monsterAffinityEffects(enemy,27));
  assert.deepEqual(monsterAffinityEffects(enemy,10),{type:'fire',physicalDamagePct:0,extraAs:{fire:1}});
  assert.deepEqual(monsterAffinityEffects(enemy,14),{type:'cold',physicalDamagePct:0,extraAs:{cold:1}});
  assert.deepEqual(monsterAffinityEffects(enemy,18),{type:'lightning',physicalDamagePct:0,extraAs:{lightning:1}});
  assert.deepEqual(monsterAffinityEffects(enemy,22),{type:'physical',physicalDamagePct:.6,extraAs:{}});
  assert.deepEqual(monsterAffinityEffects(enemy,26),{type:'chaos',physicalDamagePct:0,extraAs:{chaos:.3}});
});

test('affinity and Berserker damage-taken modifiers share the additive pool for hits and damage over time',()=>{
  const enemy={monsterMods:['berserker','empowered-elements'],hp:50,maxHp:100,startedAt:0};
  near(monsterDynamicDamageTakenPct(enemy,0,'fire'),.35);
  near(monsterDynamicDamageTakenPct(enemy,0,'physical'),-1.05);
  near(monsterDynamicDamageTakenPct(enemy,12,'physical'),.35);
  near(monsterDynamicDamageTakenPct(enemy,16,'chaos'),.35);
  // 30% Shock counteracts the reduced-taken pool; do not multiply
  // separate 0.1, 0.85, and 1.3 factors or allow a negative final hit.
  near(Math.max(0,1+.3+monsterDynamicDamageTakenPct(enemy,0,'physical')),.25);
  near(Math.max(0,1+monsterDynamicDamageTakenPct(enemy,0,'physical')),0);
});

test('dynamic affinities reach real outgoing hit/DoT and enemy typed-hit channels',()=>{
  const enemy={monsterMods:['berserker','empowered-elements'],level:1,hp:50,maxHp:100,startedAt:0,ailments:[]};
  const state={elapsed:0,enemy};
  near(outgoing(state,enemy,100,{fire:1},undefined,{}),135);
  near(outgoing(state,enemy,100,{physical:1},undefined,{}),0);
  near(outgoing(state,enemy,100,null,'bleed',{}),0);
  enemy.shock=.3;enemy.shockTime=2;
  near(outgoing(state,enemy,100,{physical:1},undefined,{}),25);
  near(outgoing(state,enemy,100,null,'bleed',{}),25);
  const fire=enemyHitTypedParts(state,{},100);
  near(fire.physical,120);near(fire.fire,120);
  state.elapsed=12;
  const physical=enemyHitTypedParts(state,{},100);
  near(physical.physical,180);near(physical.fire||0,0);
  state.elapsed=16;
  const chaos=enemyHitTypedParts(state,{},100);
  near(chaos.physical,120);near(chaos.chaos,36);
});
