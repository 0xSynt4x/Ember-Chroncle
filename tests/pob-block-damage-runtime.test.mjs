import test from 'node:test';
import assert from 'node:assert/strict';
import {TREE_NODES} from '../src/core/data.mjs';
import {createGame,getStats,perform} from '../src/core/engine.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';

const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-9,`${actual} ≠ ${expected}`);
// 3.19 tree has no statless small nodes; inject into any plain small
// node instead (its own stats are replaced, then restored).
const fixtureNode=TREE_NODES.find(node=>node.kind==='small'&&
  !node.conditions?.length&&!node.effect);
assert.ok(fixtureNode,'a plain passive node is needed for the runtime stat fixture');

function character(classId,skillId,seed){
  const state=createGame(classId,seed);
  state.level=100;
  equipGemAttributes(state);
  const active=equippedGemGroups(state).flatMap(group=>group.active).find(member=>member.instance);
  if(skillId&&active?.definition.id!==skillId){
    const removed=perform(state,'gem-unsocket',{slot:'weapon',index:0});
    assert.ok(removed.ok,removed.message);
    const instance=createGemInstance(state,skillId);
    const socketed=perform(state,'gem-socket',{slot:'weapon',index:0,id:instance.id});
    assert.ok(socketed.ok,socketed.message);
  }
  assert.equal(state.allocated.includes(fixtureNode.id),false);
  return state;
}

function getStatsWithInjectedNodeStats(state,stats){
  const originalStats=fixtureNode.stats;
  fixtureNode.stats=stats;
  state.allocated.push(fixtureNode.id);
  try{
    return getStats(state);
  }finally{
    state.allocated.pop();
    fixtureNode.stats=originalStats;
  }
}

test('block damage scaling uses capped attack block and ignores spell block',()=>{
  const state=character('witch','fireball',61651);
  const before=getStats(state);
  const after=getStatsWithInjectedNodeStats(state,{
    block:2, maxBlock:.2, spellBlock:2, damagePctPerBlockChance:.01,
  });

  assert.equal(after.block,.9);
  assert.equal(after.spellBlock,.75);
  near(after.globalIncrease-before.globalIncrease,.9);
  assert.ok(after.damage>before.damage,'generic increased Damage should also affect spell damage');
});

test('disabled endurance charges add no block-based damage, and spell block alone adds none',()=>{
  const state=character('witch','fireball',61652);
  const before=getStats(state);
  const after=getStatsWithInjectedNodeStats(state,{
    spellBlock:2, blockPerEnduranceCharge:.2, damagePctPerBlockChance:.01,
  });

  assert.equal(state.charges.enabled,false);
  assert.equal(after.block,before.block);
  assert.equal(after.spellBlock,.75);
  near(after.globalIncrease-before.globalIncrease,after.block);
});

test('player block-based increased Damage does not scale summoned minion damage',()=>{
  const state=character('witch','summon-zombie',61653);
  const before=getStats(state);
  const after=getStatsWithInjectedNodeStats(state,{
    block:2, damagePctPerBlockChance:.01,
  });

  assert.equal(after.block,.75);
  near(after.globalIncrease,before.globalIncrease);
  near(after.damage,before.damage);
});
