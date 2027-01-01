import test from 'node:test';
import assert from 'node:assert/strict';
import {monsterAilmentMagnitude,monsterAilmentEffectAdjustment,monsterShockMagnitude,
  applyMonsterFreeze,monsterFreezeActionFactor} from '../src/combat/monster-ailments-319.mjs';
import {advanceGame,createGame,generateItem,getStats,perform,serializeGame,deserializeGame} from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {socketLayoutWithMainLink} from './socket-fixtures.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {groundChillMagnitude} from '../src/game/ground-buffs.mjs';
import {uniqueLineStats} from '../src/items/unique-effects.mjs';

const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-9,`${actual} != ${expected}`);

test('weaver reduced ailment effect adds to the inflictor increase before the magnitude cap',()=>{
  for(const [mod,kinds] of [
    ['flameweaver',['scorch']],['frostweaver',['chill','freeze','brittle']],['stormweaver',['shock','sap']],
  ])for(const kind of kinds){
    const enemy={monsterMods:[mod]};
    near(monsterAilmentEffectAdjustment(enemy,kind),-.5);
    near(monsterAilmentMagnitude(enemy,kind,.1,1,.3),.15);
    near(monsterAilmentMagnitude(enemy,kind,.1,4,.3),.3);
    near(monsterAilmentMagnitude(enemy,kind,.1,-1,.3),0);
  }
  near(monsterAilmentMagnitude({monsterMods:['flameweaver']},'shock',.1),.1);
  near(groundChillMagnitude({enemyChilledGround:1,nonDamagingAilmentEffect:1,chillEffectPct:0},
    {monsterMods:['frostweaver']}),.15);
});

test('reduced freeze effect changes action reduction without shortening the freeze or turning it into a stun',()=>{
  const enemy={monsterMods:['frostweaver'],stun:0};
  applyMonsterFreeze(enemy,4);
  near(enemy.frozen,4);near(enemy.freezeActionLess,.5);near(enemy.stun,0);
  near(monsterFreezeActionFactor(enemy),.5);
  applyMonsterFreeze(enemy,4,.5);
  near(enemy.freezeActionLess,1);near(monsterFreezeActionFactor(enemy),0);
  enemy.frozen=0;
  near(monsterFreezeActionFactor(enemy),1);
  assert.deepEqual(uniqueLineStats('Freeze Chilled Enemies as though dealing 100% more Damage'),
    {freezeAsThoughMoreVsChilledPct:1});
});

test('Shock proliferation retains uncapped inflictor data and applies each target reduction once',()=>{
  const first={monsterMods:['stormweaver'],shock:0,shockTime:0};
  first.shock=monsterShockMagnitude(first,.1,1,.5);first.shockTime=4;
  near(first.shock,.15);
  const second={monsterMods:[],shock:0,shockTime:0};
  const origin=first.shockOrigin;
  near(monsterShockMagnitude(second,origin.base,origin.increased,origin.cap,origin.more),.2);
  second.monsterMods=['stormweaver'];
  near(monsterShockMagnitude(second,origin.base,origin.increased,origin.cap,origin.more),.15);
});

function frostHit(mods){
  const state=createGame('witch',871);state.level=100;equipGemAttributes(state);
  const weapon=generateItem(state,1,'normal','weapon','wand');
  weapon.sockets=socketLayoutWithMainLink(['白']);state.inventory.push(weapon);
  assert.ok(perform(state,'equip',{id:weapon.id,slot:'weapon'}).ok);
  const gem=createGemInstance(state,'frost',{level:20});
  assert.ok(perform(state,'gem-socket',{slot:'weapon',index:0,id:gem.id}).ok);
  const stats=getStats(state);state.playerHp=stats.maxHp;state.mana=stats.manaCap;
  state.running=true;state.autoFlask=false;
  state.enemy={name:'冻结目标',hp:1e8,maxHp:1e8,damage:0,interval:10,isBoss:false,actions:0,
    startedAt:state.elapsed,rarity:'rare',monsterMods:mods,ailments:[],chill:0,chillTime:0,shock:0,shockTime:0,stun:0};
  state.deployments.targetAt=state.enemy.startedAt;
  gemRuntimeFor(state,gem.id).actionTimer=stats.interval;state.seed=1;
  advanceGame(state,.25);
  assert.equal(state.lastHit?.at,state.elapsed);
  return state;
}
test('an automatic cold skill applies a partial freeze to Frostweaver and retains it after save/load',()=>{
  const plain=frostHit([]),weaver=frostHit(['frostweaver']);
  assert.ok(plain.enemy.frozen>0);near(weaver.enemy.frozen,plain.enemy.frozen);
  near(plain.enemy.freezeActionLess,1);near(weaver.enemy.freezeActionLess,.5);
  near(weaver.enemy.stun,0);
  const restored=deserializeGame(serializeGame(weaver));
  near(restored.enemy.frozen,weaver.enemy.frozen);near(restored.enemy.freezeActionLess,.5);
});

test('current saves validate partial-freeze and original shock-proliferation parameters',()=>{
  const state=frostHit(['frostweaver']);
  state.enemy.shockOrigin={base:.1,increased:1,cap:.5,more:1};
  state.flaskShockSpread={origin:{...state.enemy.shockOrigin},shockTime:2};
  const restored=deserializeGame(serializeGame(state));
  assert.deepEqual(restored.enemy.shockOrigin,state.enemy.shockOrigin);
  assert.deepEqual(restored.flaskShockSpread,state.flaskShockSpread);
  const invalid=JSON.parse(serializeGame(state));
  invalid.enemy.freezeActionLess=1.1;
  assert.throws(()=>deserializeGame(JSON.stringify(invalid)),/冰冻效果/);
  invalid.enemy.freezeActionLess=.5;
  invalid.flaskShockSpread.origin.more=-1;
  assert.throws(()=>deserializeGame(JSON.stringify(invalid)),/感电扩散/);
});
