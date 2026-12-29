import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,deserializeGame,serializeGame,perform,getStats} from '../src/core/engine.mjs';
import {inflictPlayerAilment,newPlayerAilments} from '../src/combat/player-ailments.mjs';
import {mapModValue} from '../src/game/map-risk.mjs';
import {generateMap} from '../src/core/systems.mjs';
import {createTestGame} from './helpers.mjs';

const empowered={enemyAilmentChance:1,elementalAilmentAvoidance:0,
  igniteAvoidance:0,freezeAvoidance:0,chillAvoidance:0,shockAvoidance:0,
  fireResistance:0,lessDamageTaken:0};
const always=()=>0;
const reload=state=>deserializeGame(serializeGame(state));

function mapReady(seed,layout) {
  const state=createTestGame('ranger',seed);
  state.level=100;state.zoneId=state.highestZone=state.bosses.length-1;state.bosses.fill(1);
  const map=generateMap(state,6,'magic',layout);
  map.mods=[{id:'empowered',value:mapModValue({id:'empowered'},6,0)}];
  state.maps.push(map);
  assert.ok(perform(state,'map-start',{id:map.id}).ok);
  // 夹具隔离：异常计时不依赖承伤，敌人伤害清零避免低血夹具被地图怪打死。
  state.playerHp=getStats(state).maxHp;
  state.running=true;advanceGame(state,.01);
  if(state.enemy){state.enemy.damage=0;state.enemy.interval=1e6;state.enemy.hp=state.enemy.maxHp=1e9;}
  return state;
}

test('承受异常持续时间减免按施加时快照，较弱点燃不刷新且存档保留计时',()=>{
  const state=mapReady(1801,0);
  const stats={...empowered,ailmentDurationTakenPct:-.1,
    elementalAilmentDurationTakenPct:-.15,igniteDurationTakenPct:-.25};
  inflictPlayerAilment(state,stats,100,false,always);
  assert.equal(state.playerAilments.ignite,2);
  assert.equal(state.playerAilments.rate,22.5);

  inflictPlayerAilment(state,stats,80,false,always);
  assert.equal(state.playerAilments.ignite,2);
  assert.equal(state.playerAilments.rate,22.5);

  inflictPlayerAilment(state,stats,120,false,always);
  assert.equal(state.playerAilments.ignite,2);
  assert.equal(state.playerAilments.rate,27);
  const saved=reload(state);
  assert.equal(saved.playerAilments.ignite,2);
  assert.equal(saved.playerAilments.rate,27);
  saved.running=true;
  advanceGame(saved,.25);
  assert.equal(saved.playerAilments.ignite,1.75);
});

test('元素异常和专属减免相加，完全缩短时不留下异常状态或点燃速率',()=>{
  const cold=mapReady(1802,1);
  inflictPlayerAilment(cold,{...empowered,ailmentDurationTakenPct:-.1,
    elementalAilmentDurationTakenPct:-.4,freezeDurationTakenPct:-.2},100,false,always);
  assert.ok(Math.abs(cold.playerAilments.freeze-.3)<1e-12);
  assert.ok(Math.abs(cold.playerAilments.chill-1)<1e-12);

  const fire=mapReady(1803,0);
  inflictPlayerAilment(fire,{...empowered,ailmentDurationTakenPct:-.4,
    elementalAilmentDurationTakenPct:-.6},100,false,always);
  assert.deepEqual(fire.playerAilments,newPlayerAilments());
});

test('承受异常持续时间增加可超过基础时长并通过存档校验',()=>{
  const state=mapReady(1804,0);
  inflictPlayerAilment(state,{...empowered,ailmentDurationTakenPct:.25,
    elementalAilmentDurationTakenPct:.25,igniteDurationTakenPct:.25},100,false,always);
  assert.equal(state.playerAilments.ignite,7);
  const saved=reload(state);
  assert.equal(saved.playerAilments.ignite,7);
  saved.running=true;
  advanceGame(saved,.25);
  assert.equal(saved.playerAilments.ignite,6.75);
});
