import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,advanceGame,getStats,serializeGame,deserializeGame} from '../src/core/engine.mjs';
import {MONSTER_MOD_319_SOURCE} from '../src/data/monster-mods-319.mjs';
import {monsterModEffects,monsterModifierDetails,applyMonsterRarity,rollMonsterRarity} from '../src/combat/monster-mods.mjs';
import {enemyHitTypedParts,enemyDefense} from '../src/combat/defense.mjs';
import {monsterLeechOnHit,tickMonsterModifierState,monsterIsLeeching,noteMonsterHit,monsterEnduranceCharges} from '../src/combat/monster-mod-mechanics.mjs';
import {drainHit} from '../src/combat/survival.mjs';
import {applyPlayerWither,applyMinionWither} from '../src/skills/marks.mjs';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);

test('3.19 game export identifies the exact core variants and exposes incomplete mechanics',()=>{
  assert.equal(MONSTER_MOD_319_SOURCE.commit,'8023a1d696dbddc836c05ac3fcedd072da1767d2');
  const details=monsterModifierDetails({rarity:'magic',monsterMods:['deadeye','flameweaver','empowered-elements']});
  assert.equal(details[0].source.modId,'MonsterArchnemesisDeadeyeMagic');
  assert.ok(details[0].lines.some(line=>line.text==='伤害提高 30%'&&line.status==='active'));
  assert.ok(details[1].lines.some(line=>line.text.includes('火焰曝露')&&line.status==='unimplemented'));
  assert.ok(details[2].lines.some(line=>line.text.includes('每 4 秒')&&line.status==='active'));
  assert.ok(details[2].lines.some(line=>line.text.includes('分裂')&&line.status==='unimplemented'));
});

test('deadeye damage differs by rarity; cached effects invalidate when mods or rarity change',()=>{
  const e={rarity:'rare',monsterMods:['deadeye']};
  const rare=monsterModEffects(e);
  near(rare.damagePct,.2);near(rare.accuracyPct,1);
  assert.strictEqual(monsterModEffects(e),rare);
  e.rarity='magic';near(monsterModEffects(e).damagePct,.3);
  e.monsterMods.push('steel-infused');
  near(monsterModEffects(e).physicalDamagePct,.4);
  const stats={maxHp:100,damage:100,interval:1,accuracy:100};
  applyMonsterRarity(stats,{rarity:'magic',mods:['deadeye']});
  near(stats.damage,100*1.04*1.3);
});

test('core modifiers respect 3.19 minimum levels and magic exclusion tags',()=>{
  const rolled=rollMonsterRarity(()=>.01,{level:1});
  assert.equal(rolled.rarity,'rare');
  for(const id of rolled.mods)assert.ok(['steel-infused','flameweaver','frostweaver','stormweaver','gargantuan'].includes(id),id);
  let seed=3;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  for(let index=0;index<500;index++){
    const encounter=rollMonsterRarity(random,{level:100});
    if(encounter.rarity==='magic')assert.ok(!encounter.mods.includes('empowered-elements'));
  }
});

test('physical and elemental increased damage share a pool and retain conversion ancestry',()=>{
  const s={elapsed:0,enemy:{level:1,rarity:'rare',monsterMods:['steel-infused','flameweaver','gargantuan']}};
  const parts=enemyHitTypedParts(s,{},120); // generic +20% already applied at spawn
  near(parts.physical,120); // 100*.75*(1+.2+.4)
  near(parts.fire,157.5); // 100*(.25+.5)*(1+.2+.4+.5)
  s.enemy.monsterMods=['chaosweaver','flameweaver'];
  const chaos=enemyHitTypedParts(s,{},100);
  near(chaos.chaos,25+.15*(100+112.5));
});

test('vampiric leech creates capped timed recovery, persists at full life, and buffs damage only while active',()=>{
  const e={hp:500,maxHp:1000,level:1,monsterMods:['vampiric']};
  const s={elapsed:0,enemy:e};
  near(enemyHitTypedParts(s,{},100).physical,100);
  monsterLeechOnHit(e,100,0);near(e.hp,500);
  assert.equal(monsterIsLeeching(e,0),true);
  near(enemyHitTypedParts(s,{},100).physical,125);
  tickMonsterModifierState(e,1,1);near(e.hp,560);
  e.hp=1000;tickMonsterModifierState(e,2,1);
  assert.equal(monsterIsLeeching(e,2),true);
  e.hp=500;tickMonsterModifierState(e,3,1);near(e.hp,560);
  for(let i=0;i<5;i++)monsterLeechOnHit(e,100,3);
  tickMonsterModifierState(e,4,1);near(e.hp,760); // 20% life/sec cap
  tickMonsterModifierState(e,9,5);assert.equal(monsterIsLeeching(e,9),false);
  s.elapsed=9;near(enemyHitTypedParts(s,{},100).physical,100);
});

test('vampiric prevents player life/ES leech while allowing mana leech',()=>{
  const s=createGame('shadow',7),r=getStats(s);
  s.enemy={hp:500,maxHp:1000,monsterMods:['vampiric']};
  s.playerHp=r.maxHp/2;s.mana=0;s.barrier=0;
  drainHit(s,{...r,lifeLeech:.1,manaLeech:.1,energyShieldLeech:.1,energyShield:100,barrierMax:100},100,1);
  assert.equal(s.leech.life.length,0);assert.equal(s.leech.energyShield.length,0);
  assert.ok(s.leech.mana.length>0);
});

test('assassin reduces only extra critical damage and doubles the base blind effect',()=>{
  const s=createGame('ranger',3);
  const baseline=getStats(s);
  s.enemy={hp:100,maxHp:100,monsterMods:['assassin'],ailments:[]};
  const assassin=getStats(s);
  near(assassin.critMulti,1+(baseline.critMulti-1)*.5);
  near(monsterModEffects(s.enemy).blindEffectPct,1);
  s.playerBlindUntil=s.elapsed+4;s.playerBlindEffect=.4;
  const blinded=getStats(s);
  near(blinded.accuracy,assassin.accuracy*.6);
  near(blinded.evasionRating,assassin.evasionRating*.6);
});

test('changing only a monster modifier invalidates affected panels without reacting to enemy life',()=>{
  const state=createGame('ranger',3);
  state.enemy={hp:100,maxHp:100,rarity:'rare',monsterMods:[],ailments:[]};
  const plain=getStats(state);
  state.enemy.monsterMods=['assassin'];
  const assassin=getStats(state);
  near(assassin.critMulti,1+(plain.critMulti-1)*.5);
  assert.notStrictEqual(assassin,plain);
  state.enemy.hp=50;
  assert.strictEqual(getStats(state),assassin);
  state.enemy.monsterMods=['hasted'];
  const evasive=getStats(state);
  assert.notStrictEqual(evasive,assassin);
  assert.notEqual(evasive.monsterPanelSignature,plain.monsterPanelSignature);
  near(evasive.critMulti,plain.critMulti);
});

test('juggernaut gains endurance charges only after hits and shares the three-charge cap',()=>{
  const e={hp:100,maxHp:100,monsterMods:['juggernaut'],mapCharges:{endurance:1}};
  tickMonsterModifierState(e,1,1);assert.equal(monsterEnduranceCharges(e,1),1);
  noteMonsterHit(e,1);
  tickMonsterModifierState(e,1.5,.5);assert.equal(monsterEnduranceCharges(e,1.5),2);
  tickMonsterModifierState(e,2,.5);assert.equal(monsterEnduranceCharges(e,2),3);
  tickMonsterModifierState(e,2.5,.5);assert.equal(monsterEnduranceCharges(e,2.5),3);
  near(monsterModEffects(e).damagePct,0);
  const d=enemyDefense({elapsed:2.5},e,{});
  near(d.physicalReduction,.45);near(d.resistance.fire,.45);
  tickMonsterModifierState(e,16,13.5);assert.equal(monsterEnduranceCharges(e,16),1);
});

test('chaosweaver reduced Wither duration joins the source increased-duration pool',()=>{
  const enemy={hp:100,maxHp:100,monsterMods:['chaosweaver']};
  applyPlayerWither(enemy,2,{witherDurationPct:1});
  near(enemy.playerWither.remaining,2.8);
  applyMinionWither(enemy,1,()=>0,2);
  near(enemy.minionWither.remaining,.8);
  const plain={hp:100,maxHp:100,monsterMods:[]};
  applyPlayerWither(plain,2,{witherDurationPct:1});
  near(plain.playerWither.remaining,4);
});

test('monster leech and endurance survive current-format save/load without changing outcomes',()=>{
  const s=createGame('ranger',3);s.running=true;advanceGame(s,.5);s.running=false;
  const e=s.enemy;e.monsterMods=['vampiric','juggernaut'];e.hp=e.maxHp/2;
  monsterLeechOnHit(e,10,s.elapsed-.5);noteMonsterHit(e,s.elapsed-.5);
  tickMonsterModifierState(e,s.elapsed,.5);
  const copy=deserializeGame(serializeGame(s));
  assert.deepEqual(copy.enemy.modLeech,e.modLeech);
  assert.deepEqual(copy.enemy.modEndurance,e.modEndurance);
  tickMonsterModifierState(copy.enemy,s.elapsed+.25,.25);
  tickMonsterModifierState(e,s.elapsed+.25,.25);
  near(copy.enemy.hp,e.hp);
});
