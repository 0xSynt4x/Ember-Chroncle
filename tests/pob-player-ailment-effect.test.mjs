import test from 'node:test';
import assert from 'node:assert/strict';
import {TREE_NODES} from '../src/core/data.mjs';
import {advanceGame,deserializeGame,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {inflictPlayerAilment,inflictPlayerBleeding,newPlayerAilments,playerAilmentEffect} from '../src/combat/player-ailments.mjs';
import {mapModValue} from '../src/game/map-risk.mjs';
import {generateMap} from '../src/core/systems.mjs';
import {createTestGame} from './helpers.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';

const ailmentPassives = [651,9149,3398,11820];
const reload = state => deserializeGame(serializeGame(state));

function mapReady(seed,layout) {
  const state = createTestGame('templar',seed);
  state.level = 100;
  for (const pobId of ailmentPassives) {
    const node = TREE_NODES.find(candidate => candidate.pobId === pobId);
    const result = perform(state,'allocate-path',{nodeId:node.id});
    assert.ok(result.ok,result.message);
  }
  state.zoneId = state.highestZone = 11;
  state.bosses[state.bosses.length-1] = 1;
  const map = generateMap(state,6,'magic',layout);
  map.mods = [{id:'empowered',value:mapModValue({id:'empowered'},6,0)}];
  state.maps.push(map);
  assert.ok(perform(state,'map-start',{id:map.id}).ok);
  advanceGame(state,.25);
  state.enemy.interval = 10;
  state.enemy.damage = 0;
  state.enemy.hp = state.enemy.maxHp = 1e9;
  const active=equippedGemGroups(state).flatMap(group=>group.active).find(member=>member.instance);
  assert.ok(active,'expected an equipped active gem instance');
  gemRuntimeFor(state,active.instance.id).actionTimer=0;
  state.enemyTimer=0;
  return state;
}

function applyAilment(state) {
  inflictPlayerAilment(state,{...getStats(state),enemyAilmentChance:1,
    elementalAilmentAvoidance:0,freezeAvoidance:1,chillAvoidance:0,shockAvoidance:0},100,false,()=>0);
}

test('自身异常效果使用独立加减属性、PoB 整数百分比与效果上限',()=>{
  assert.equal(playerAilmentEffect({},'chill'),.2);
  assert.equal(playerAilmentEffect({},'shock'),.2);
  assert.equal(playerAilmentEffect({chillEffectTakenPct:-.11},'chill'),.17);
  assert.equal(playerAilmentEffect({shockEffectTakenPct:-.3},'shock'),.14);
  assert.equal(playerAilmentEffect({chillEffectTakenPct:-1},'chill'),0);
  assert.equal(playerAilmentEffect({shockEffectTakenPct:-2},'shock'),0);
  assert.equal(playerAilmentEffect({chillEffectTakenPct:10},'chill'),.3);
  assert.equal(playerAilmentEffect({shockEffectTakenPct:10},'shock'),.5);
  assert.equal(playerAilmentEffect({chillEffectPct:4,shockEffectPct:4},'chill'),.2);
  assert.equal(playerAilmentEffect({chillEffectPct:4,shockEffectPct:4},'shock'),.2);
  for (const value of [NaN,Infinity,-Infinity,'-0.2']) {
    assert.throws(()=>playerAilmentEffect({chillEffectTakenPct:value},'chill'),/效果修正无效/);
    assert.throws(()=>playerAilmentEffect({shockEffectTakenPct:value},'shock'),/效果修正无效/);
  }
  assert.throws(()=>playerAilmentEffect({},'freeze'),/效果类型无效/);
});

test('受膏之躯四个 PoB 主树节点接入自身冰缓与感电效果减免',()=>{
  const state = mapReady(2871,1);
  const stats = getStats(state);
  assert.ok(Math.abs(stats.chillEffectTakenPct+.5)<1e-12);
  assert.ok(Math.abs(stats.shockEffectTakenPct+.5)<1e-12);
  assert.equal(playerAilmentEffect(stats,'chill'),.1);
  assert.equal(playerAilmentEffect(stats,'shock'),.1);
  applyAilment(state);
  assert.equal(state.playerAilments.freeze,0);
  assert.ok(state.playerAilments.chill>0);
  advanceGame(state,.25);
  const active=equippedGemGroups(state).flatMap(group=>group.active).find(member=>member.instance);
  assert.ok(active);
  assert.ok(Math.abs(gemRuntimeFor(state,active.instance.id).actionTimer-.225)<1e-12);
});

test('自身感电效果减免在正常挂机受击入口降低实际承受伤害',()=>{
  const shocked = mapReady(2872,2);
  applyAilment(shocked);
  assert.ok(shocked.playerAilments.shock>0);
  shocked.enemy.interval = .25;
  shocked.enemy.damage = 20;
  const clean = structuredClone(shocked);
  clean.playerAilments = newPlayerAilments();
  let hit = false;
  for (let tick=0;tick<4&&!hit;tick++) {
    advanceGame(shocked,.25);
    advanceGame(clean,.25);
    if (shocked.recent.hitTaken !== shocked.elapsed || shocked.lastWound.mitigated<=0) continue;
    assert.equal(shocked.lastWound.raw,clean.lastWound.raw);
    assert.ok(Math.abs(shocked.lastWound.mitigated/clean.lastWound.mitigated-1.1)<1e-12);
    hit = true;
  }
  assert.ok(hit,'应在感电持续期间通过实际挂机敌人受击入口');
});

test('冰缓状态保存读取后，在线小步与离线批量推进得到一致战斗状态',()=>{
  const state = mapReady(2873,1);
  applyAilment(state);
  const online = reload(state);
  const offline = reload(state);
  assert.deepEqual(online.playerAilments,state.playerAilments);
  assert.equal(playerAilmentEffect(getStats(online),'chill'),.1);
  for (let tick=0;tick<20;tick++) advanceGame(online,.25);
  advanceGame(offline,5);
  for (const key of ['playerAilments','enemy','gemRuntime','enemyTimer','seed','playerHp','mana','actionCount']) {
    assert.deepEqual(offline[key],online[key],key);
  }
  assert.deepEqual(offline.playerAilments,newPlayerAilments());
  assert.deepEqual(reload(offline).playerAilments,newPlayerAilments());
});

test('异常效果接入保留存档的来源、范围与字段校验',()=>{
  const state = mapReady(2874,2);
  applyAilment(state);
  assert.ok(reload(state).playerAilments.shock>0);
  for (const invalid of [
    {...state.playerAilments,shock:-1},
    {...state.playerAilments,shock:Infinity},
    {...state.playerAilments,chillEffect:.31},
    {...state.playerAilments,shockEffect:.1},
    {...state.playerAilments,rate:1},
  ]) {
    const corrupted = structuredClone(state);
    corrupted.playerAilments = invalid;
    assert.throws(()=>reload(corrupted),/角色(点燃|异常状态|冰缓效果)/);
  }
});

test('PoB poison avoidance stays independent from elemental ailments and is saved',()=>{
  const state = mapReady(2875,1);
  const passive = TREE_NODES.find(node => node.pobId === 62490);
  const allocated = perform(state,'allocate-path',{nodeId:passive.id});
  assert.ok(allocated.ok,allocated.message);
  assert.ok(getStats(state).poisonAvoidance>=.2);
  assert.equal(getStats(reload(state)).poisonAvoidance,getStats(state).poisonAvoidance);

  const noPoisonAilment = {
    enemyAilmentChance:1,elementalAilmentAvoidance:0,poisonAvoidance:1,
    igniteAvoidance:0,freezeAvoidance:0,chillAvoidance:0,shockAvoidance:0,
  };
  inflictPlayerAilment(state,noPoisonAilment,100,false,()=>0);
  assert.equal(state.playerAilments.chill,2);

  const bleedState = mapReady(2876,0);
  const bleedPassive = TREE_NODES.find(node => node.pobId === 57044);
  const bleedAllocated = perform(bleedState,'allocate-path',{nodeId:bleedPassive.id});
  assert.ok(bleedAllocated.ok,bleedAllocated.message);
  const bleedAvoidance = getStats(bleedState).bleedAvoidance;
  assert.ok(bleedAvoidance>=.2);
  const rolls = [0,.1];
  inflictPlayerBleeding(bleedState,{bleedOnAttackHitChance:1,bleedAvoidance},100,()=>rolls.shift());
  assert.deepEqual(bleedState.playerAilments.bleeds,[]);
});
