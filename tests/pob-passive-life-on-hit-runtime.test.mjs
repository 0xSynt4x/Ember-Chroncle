import test from 'node:test';
import assert from 'node:assert/strict';
import {CLASS_START_NODES,TREE_NODES} from '../src/core/data.mjs';
import {createGame,getStats,advanceGame,perform,serializeGame,deserializeGame} from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {exportBuild,importBuild} from '../src/core/builds.mjs';
import {random} from '../src/core/systems.mjs';
import {POB_NODES} from '../src/data/pob-tree-data.mjs';

const passiveId = 'pob-63453';

function pathToPassive(classId) {
  const nodes = new Map(TREE_NODES.map(node => [node.id,node]));
  const start = CLASS_START_NODES[classId];
  const previous = new Map([[start,null]]);
  const queue = [start];
  for (let index = 0; index < queue.length && !previous.has(passiveId); index++) {
    for (const next of nodes.get(queue[index]).connections) {
      if (previous.has(next)) continue;
      previous.set(next,queue[index]);
      queue.push(next);
    }
  }
  assert.ok(previous.has(passiveId), `${classId} cannot reach ${passiveId}`);
  const path = [];
  for (let nodeId = passiveId; nodeId !== start; nodeId = previous.get(nodeId)) path.push(nodeId);
  return [start,...path.reverse()];
}

function combatState(skillId='viper',seed=1,withPassive=true) {
  const state = createGame('shadow',1);
  state.level = 100;
  state.skillId = skillId;
  state.allocated = pathToPassive('shadow');
  if (!withPassive) state.allocated.pop();
  state.zoneId = 11;
  state.highestZone = 11;
  state.running = true;
  state.autoFlask = false;
  state.enemy = {
    name:'测试目标',hp:1e9,maxHp:1e9,damage:0,interval:50,actions:0,startedAt:0,ailments:[],
    chill:0,chillTime:0,shock:0,shockTime:0,stun:0,
  };
  if (skillId !== 'viper') {
    const main = equippedGemGroups(state).flatMap(group => group.active).find(member => member.instance);
    assert.ok(main,'an equipped active gem is required');
    const removed = perform(state,'gem-unsocket',{slot:main.equipmentSlot,index:main.socketIndex});
    assert.ok(removed.ok,removed.message);
    const instance = createGemInstance(state,skillId,{level:1});
    const placed = perform(state,'gem-socket',{slot:main.equipmentSlot,index:main.socketIndex,id:instance.id});
    assert.ok(placed.ok,placed.message);
  }
  const stats = getStats(state);
  state.playerHp = stats.maxHp - 1000;
  state.mana = stats.manaCap;
  // Automatic casts are driven by the gem instance timer, not attackTimer.
  const main = equippedGemGroups(state).flatMap(group => group.active).find(member => member.instance);
  assert.ok(main,'an equipped active gem is required');
  gemRuntimeFor(state,main.instance.id).actionTimer = stats.interval;
  state.enemyTimer = 0;
  state.seed = seed;
  return state;
}

function firstRolls(seed,count=4) {
  const state = {seed};
  return Array.from({length:count},() => random(state));
}

test('PoB #63453 maps to a tagged chance and amount that survive saves and builds',()=>{
  const node = POB_NODES.find(candidate => candidate.pobId === 63453);
  assert.ok(node);
  assert.equal(node.unsupported,undefined);
  assert.match(node.description,/15%.*200/);
  assert.deepEqual(node.conditions,[{tags:['攻击'],stats:{lifeOnHitChance:.15,lifeOnHitAmount:200}}]);

  const live = combatState();
  const expected = {lifeOnHit:10,lifeOnHitChance:.15,lifeOnHitAmount:200};
  assert.deepEqual(Object.fromEntries(Object.keys(expected).map(key => [key,getStats(live)[key]])),expected);
  live.running = false;
  live.enemy = null;
  live.attackTimer = 0;
  live.enemyTimer = 0;

  const saved = deserializeGame(serializeGame(live));
  const built = importBuild(exportBuild(live));
  for (const restored of [saved,built]) {
    assert.deepEqual(restored.allocated,live.allocated);
    for (const [key,value] of Object.entries(expected)) assert.equal(getStats(restored)[key],value,key);
  }
});

test('PoB #63453 heals only on successful attack hits and honors its 15% roll',()=>{
  const miss = combatState('viper',14848);
  const missWithoutPassive = combatState('viper',14848,false);
  const missStats = getStats(miss);
  assert.ok(firstRolls(14848)[0] >= missStats.hitChance);
  const missHp = miss.playerHp;
  advanceGame(miss,.25);
  advanceGame(missWithoutPassive,.25);
  assert.equal(miss.enemy.hp,1e9);
  assert.equal(miss.playerHp-missHp,missWithoutPassive.playerHp-missHp);

  const noProc = combatState('viper',8);
  const noProcWithoutPassive = combatState('viper',8,false);
  assert.ok(firstRolls(8)[0] < getStats(noProc).hitChance);
  assert.ok(firstRolls(8)[1] >= getStats(noProc).critChance);
  assert.ok(firstRolls(8)[3] >= .15);
  advanceGame(noProc,.25);
  advanceGame(noProcWithoutPassive,.25);
  assert.ok(noProc.enemy.hp < 1e9);
  assert.equal(noProc.playerHp,noProcWithoutPassive.playerHp);

  const proc = combatState('viper',16);
  const procWithoutPassive = combatState('viper',16,false);
  assert.ok(firstRolls(16)[0] < getStats(proc).hitChance);
  assert.ok(firstRolls(16)[1] >= getStats(proc).critChance);
  assert.ok(firstRolls(16)[3] < .15);
  advanceGame(proc,.25);
  advanceGame(procWithoutPassive,.25);
  assert.equal(proc.playerHp-procWithoutPassive.playerHp,200);

  const spell = combatState('fireball',8);
  const spellWithoutPassive = combatState('fireball',8,false);
  assert.equal(getStats(spell).lifeOnHitChance,0);
  assert.equal(getStats(spell).lifeOnHitAmount,0);
  advanceGame(spell,.25);
  advanceGame(spellWithoutPassive,.25);
  assert.equal(spell.playerHp,spellWithoutPassive.playerHp);
});
