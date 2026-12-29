import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,claimOffline,createGame,getStats,perform} from '../src/core/engine.mjs';
import {TREE_NODES,shortestTalentRoute} from '../src/core/talent-tree.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {linkSupports,prepareSupportSockets,setGemInstanceProgress} from './support-fixtures.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';

function activeMember(game) {
  const active=equippedGemGroups(game).flatMap(group=>group.active).find(member=>member.instance);
  assert.ok(active,'an active gem instance is required');
  return active;
}

function activeInstance(game) {
  return activeMember(game).instance;
}

function installSkill(game,skillId,supports) {
  prepareSupportSockets(game,0);
  const current=activeMember(game);
  if(current.instance.definitionId!==skillId) {
    const instance=createGemInstance(game,skillId,{level:20});
    const result=perform(game,'gem-socket',{slot:current.equipmentSlot,index:current.socketIndex,id:instance.id});
    assert.ok(result.ok,result.message);
  }
  linkSupports(game,supports);
  setGemInstanceProgress(game,skillId,{level:20,xp:0});
}

function build(classId,passiveIds,skillId='fireball',supports=[]) {
  const game=createGame(classId,9137);
  game.level=100;
  equipGemAttributes(game);
  const allocated=new Set(game.allocated);
  for(const pobId of passiveIds) {
    const node=TREE_NODES.find(candidate=>candidate.pobId===pobId);
    assert.ok(node,`missing passive ${pobId}`);
    const route=shortestTalentRoute([...allocated],game.classId,node.id);
    assert.ok(route.length,`no legal route to passive ${pobId}`);
    for(const nodeId of route) {
      if(allocated.has(nodeId))continue;
      const result=perform(game,'allocate-path',{nodeId});
      assert.ok(result.ok,`${nodeId}: ${result.message}`);
      allocated.add(nodeId);
    }
  }
  installSkill(game,skillId,supports);
  game.autoFlask=false;
  game.playerHp=getStats(game).maxHp;
  game.mana=getStats(game).manaCap;
  game.running=true;
  return game;
}

function startEnemy(game,hp=1e9) {
  advanceGame(game,.25);
  Object.assign(game.enemy,{hp,maxHp:hp,interval:100,damage:0});
  gemRuntimeFor(game,activeInstance(game).id).actionTimer=getStats(game).interval;
}

function attack(game,dt=.25) {
  gemRuntimeFor(game,activeInstance(game).id).actionTimer=getStats(game).interval;
  advanceGame(game,dt);
  return game.lastHit;
}

function expectOnlineOfflineSame(state,seconds) {
  const online=structuredClone(state),offline=structuredClone(state);
  for(let frame=0;frame<seconds*4;frame++)advanceGame(online,.25);
  claimOffline(offline,seconds);
  assert.deepEqual(offline,online);
  return online;
}

test('enemy full-life critical chance expires before a repeated attack hits again',()=>{
  const game=build('shadow',[8920],'double');
  startEnemy(game);
  const boostedCritChance=getStats(game).critChance;
  game.seed=2;
  const first=attack(game);
  assert.ok(first, 'first strike lands');
  const control=build('shadow',[],'double');
  startEnemy(control);
  control.seed=2;
  attack(control);
  const second=game.lastHit;
  assert.ok(second.at===game.elapsed);
  assert.equal(second.crit,false,'the second strike rolls without the first-hit full-life bonus');
  const stats=getStats(game);
  assert.equal(stats.passiveCombatChecks.find(check=>check.condition==='enemyFullLife')?.active,false);
  assert.ok(stats.critChance<boostedCritChance,'full-life crit bonus is gone after the first hit');
});

test('shocked-enemy critical chance follows shocks gained during a batched online and offline tick',()=>{
  const game=build('shadow',[58168],'lightning');
  startEnemy(game);
  game.seed=19;
  const live=expectOnlineOfflineSame(game,8);
  assert.ok(live.enemy.shockTime>0,'lightning attacks shock the target');
  assert.ok(getStats(live).passiveCombatChecks.some(check=>check.condition==='enemyShocked'&&check.active));
  assert.ok(live.actionCount>4);
});

test('leeching attack damage starts and ends on the same online and offline combat clock',()=>{
  const game=build('ranger',[63727],'split');
  startEnemy(game);
  game.seed=41;
  const live=expectOnlineOfflineSame(game,8);
  assert.ok(live.actionCount>3);
  assert.ok(live.leech.life.length===0&&live.leech.mana.length===0,'old leech instances expire');
  assert.equal(getStats(live).passiveCombatChecks.find(check=>check.condition==='leeching')?.active,false);
});

test('fortify damage defences expire after their timer during batched online and offline ticks',()=>{
  const game=build('duelist',[50515],'cleave',['fortify']);
  startEnemy(game,1e12);
  game.enemy.damage=1;
  game.enemy.interval=.25;
  game.seed=73;
  const unfortifiedAttackPct=getStats(game).attackPct;
  const first=attack(game);
  assert.ok(first);
  assert.ok(game.fortifyTimer>0);
  assert.ok(getStats(game).attackPct>unfortifiedAttackPct,'fortified attack damage applies');
  assert.ok(perform(game,'support',{id:'fortify'}).ok,'disable the support that granted fortify');
  const live=expectOnlineOfflineSame(game,7);
  assert.equal(live.fortifyTimer,0);
  assert.ok(getStats(live).attackPct<unfortifiedAttackPct+.14,'fortified bonus expired');
  assert.equal(getStats(live).passiveCombatChecks.find(check=>check.condition==='fortified')?.active,false);
});
