import test from 'node:test';
import assert from 'node:assert/strict';
import {TREE_NODES} from '../src/core/data.mjs';
import {advanceGame,deserializeGame,generateItem,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {applyBase,basesFor} from '../src/items/item-bases.mjs';
import {createTestGame} from './helpers.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';

function allocate(state,pobId){
  const passive = TREE_NODES.find(node => node.pobId === pobId);
  const result = perform(state,'allocate-path',{nodeId:passive.id});
  assert.ok(result.ok,result.message);
}

function encounter(classId,pobIds){
  const state = createTestGame(classId,9127);
  state.level = 100;
  for(const pobId of pobIds)allocate(state,pobId);
  state.running = true;
  state.playerHp = getStats(state).maxHp;
  state.mana = getStats(state).manaCap;
  advanceGame(state,.25);
  Object.assign(state.enemy,{hp:1e9,maxHp:1e9,damage:0,interval:10,stun:0});
  const active=equippedGemGroups(state).flatMap(group=>group.active).find(member=>member.instance);
  assert.ok(active,'expected an equipped active gem instance');
  gemRuntimeFor(state,active.instance.id).actionTimer=0;
  return state;
}

function blockTick(state,seed){
  state.seed = seed;
  state.enemyTimer = state.enemy.interval-.25;
  advanceGame(state,.25);
}

test('格挡球天赋通过实际挂机格挡入口生成球，存档保留几率来源与当前球',()=>{
  const state = encounter('templar',[33725,15437,42917,59151,65273,6967]);
  assert.equal(state.charges.enabled,true);
  assert.equal(perform(state,'orb',{id:'retain'}).ok,false);
  assert.equal(getStats(state).frenzyChargeOnBlock,.25);
  assert.equal(getStats(state).enduranceChargeOnBlock,.25);
  assert.equal(getStats(state).powerChargeOnBlock,.2);
  assert.equal(getStats(state).frenzyChargeOnBlockAttack,.2);
  assert.equal(getStats(state).powerChargeOnBlockSpell,0); // 3.19 树无此来源
  let generated = null;
  for(let seed=10000;seed<=10400&&!generated;seed++){
    const attempt = structuredClone(state);
    blockTick(attempt,seed);
    if(attempt.charges.stacks.frenzy.length)generated = attempt;
  }
  assert.ok(generated,'应通过实际格挡事件生成狂怒球');
  assert.equal(generated.recent.block,generated.elapsed);
  assert.equal(generated.charges.stacks.frenzy.length,1);
  const restored = deserializeGame(serializeGame(generated));
  assert.deepEqual(restored.charges,generated.charges);
});

test('格挡法术回复能盾只在法术格挡时触发，回复受能盾上限限制',()=>{
  const state = encounter('templar',[6967]);
  const body = generateItem(state,1,'normal','body');
  const energyBody = basesFor('body').find(base => base.properties.energy_shield);
  assert.ok(energyBody);
  applyBase(body,energyBody,()=>.5);
  state.equipment.body = body;
  const stats = getStats(state);
  assert.equal(stats.esOnSpellBlock,50);
  assert.ok(stats.barrierMax>0);
  state.barrier = Math.max(0,stats.barrierMax-20);
  state.lastDamageAt = state.elapsed;
  let blockedSpell = null, blockedAttack = null;
  for(let seed=10000;seed<=10500&&(!blockedSpell||!blockedAttack);seed++){
    const attempt = structuredClone(state);
    blockTick(attempt,seed);
    if(attempt.recent.blockSpell===attempt.elapsed)blockedSpell = attempt;
    if(attempt.recent.blockAttack===attempt.elapsed&&attempt.recent.blockSpell!==attempt.elapsed)blockedAttack = attempt;
  }
  assert.ok(blockedSpell,'应通过实际法术格挡事件回复能盾');
  assert.ok(blockedAttack,'应覆盖只格挡攻击的独立事件');
  assert.equal(blockedSpell.barrier,stats.barrierMax);
  assert.equal(blockedAttack.barrier,state.barrier);
});
