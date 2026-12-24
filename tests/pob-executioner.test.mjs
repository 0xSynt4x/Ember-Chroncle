import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,createGame,deserializeGame,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {TREE_NODES,shortestTalentRoute} from '../src/core/talent-tree.mjs';
import {POB_NODES} from '../src/data/pob-tree-data.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';

const executioner=TREE_NODES.find(node=>node.pobId===10016);
const passive=POB_NODES.find(node=>node.pobId===10016);

function actionTimer(state,value){
  const active=equippedGemGroups(state).flatMap(group=>group.active).find(member=>member.instance);
  assert.ok(active,'an active gem instance is required');
  gemRuntimeFor(state,active.instance.id).actionTimer=value;
}

function build(classId,skillId) {
  const state=createGame(classId,10016);
  state.level=100;
  equipGemAttributes(state);
  const route=shortestTalentRoute(state.allocated,state.classId,executioner.id);
  assert.ok(route.length,'Executioner is reachable from this class');
  for(const nodeId of route) {
    if(state.allocated.includes(nodeId))continue;
    const result=perform(state,'allocate-path',{nodeId});
    assert.ok(result.ok,`${nodeId}: ${result.message}`);
  }
  const selected=perform(state,'skill',{skillId});
  assert.ok(selected.ok,`${skillId}: ${selected.message}`);
  state.autoFlask=false;
  state.playerHp=getStats(state).maxHp;
  state.mana=getStats(state).manaCap;
  state.running=true;
  advanceGame(state,.25);
  assert.ok(state.enemy,'an encounter is available for enemy-life conditions');
  state.enemy.maxHp=1_000_000;
  state.enemy.hp=state.enemy.maxHp*.500001;
  state.enemy.damage=0;
  state.enemy.interval=10;
  state.enemyTimer=0;
  actionTimer(state,0);
  return state;
}

function enemyLife(state,fraction) {
  state.enemy.hp=state.enemy.maxHp*fraction;
}

function strike(classId,skillId,fraction) {
  const state=build(classId,skillId);
  enemyLife(state,fraction);
  state.seed=4142;
  actionTimer(state,getStats(state).interval);
  advanceGame(state,.25);
  assert.ok(state.lastHit?.amount>0,`${skillId} lands a hit`);
  return state;
}

test('PoB 10016 maps its hit-only low-life line and keeps its recent kill modifier',()=>{
  assert.deepEqual(passive.stats,{});
  assert.deepEqual(passive.conditions,[
    {combat:'enemyLowLife',stats:{damageWithHitsPct:.6}},
    {recent:'kill',stats:{areaOfEffectPct:.15}},
  ]);
  assert.equal(passive.unsupported,undefined);
  assert.equal(executioner.conditions[0].combat,'enemyLowLife');
  assert.deepEqual(executioner.conditions[0].stats,{damageWithHitsPct:.6});
});

test('enemy low life includes exactly 50 percent and refreshes attack and spell stats on either side',()=>{
  for(const [classId,skillId] of [['duelist','cleave'],['duelist','fireball']]) {
    const state=build(classId,skillId);
    const check=()=>getStats(state);
    enemyLife(state,.500001);
    const above=check();
    assert.equal(above.damageWithHitsPct,0,skillId);
    assert.equal(above.passiveCombatChecks.find(entry=>entry.condition==='enemyLowLife')?.active,false);

    enemyLife(state,.5);
    const at=check();
    assert.equal(at.damageWithHitsPct,.6,skillId);
    assert.equal(at.globalIncrease,above.globalIncrease+.6,skillId);
    assert.ok(at.typedDamage>above.typedDamage,skillId);
    assert.ok(at.dps>above.dps,skillId);
    assert.deepEqual(at.ailmentRates,above.ailmentRates,skillId);
    assert.equal(at.nativeDotRate,above.nativeDotRate,skillId);
    assert.equal(at.passiveCombatChecks.find(entry=>entry.condition==='enemyLowLife')?.active,true);

    enemyLife(state,.499999);
    assert.equal(check().damageWithHitsPct,.6,skillId);
    enemyLife(state,.500001);
    assert.equal(check().damageWithHitsPct,0,skillId);
  }
});

test('actual attack and spell hits gain damage while native DoT stays unchanged',()=>{
  for(const [classId,skillId,kind] of [
    ['ranger','poison','caustic'],
    ['ranger','soul-drain','decay'],
  ]) {
    const normal=strike(classId,skillId,.8);
    const low=strike(classId,skillId,.4);
    assert.ok(low.lastHit.raw>normal.lastHit.raw,`${skillId} direct hit increases`);
    assert.ok(low.lastHit.amount>normal.lastHit.amount,`${skillId} dealt hit damage increases`);
    const normalDot=normal.enemy.ailments.find(ailment=>ailment.kind===kind);
    const lowDot=low.enemy.ailments.find(ailment=>ailment.kind===kind);
    assert.ok(normalDot&&lowDot,`${skillId} applies its native DoT`);
    assert.equal(lowDot.rate,normalDot.rate,`${skillId} native DoT rate is unchanged`);
    assert.deepEqual(getStats(low).ailmentRates,getStats(normal).ailmentRates,`${skillId} ailment rates are unchanged`);
  }
});

test('Executioner condition and hit stats survive saving and reading',()=>{
  const state=build('ranger','soul-drain');
  enemyLife(state,.5);
  const before=getStats(state);
  const restored=deserializeGame(serializeGame(state));
  const after=getStats(restored);
  assert.ok(restored.allocated.includes(executioner.id));
  assert.equal(restored.enemy.hp/restored.enemy.maxHp,.5);
  assert.equal(after.damageWithHitsPct,.6);
  assert.equal(after.dps,before.dps);
  assert.equal(after.nativeDotRate,before.nativeDotRate);
  enemyLife(restored,.500001);
  assert.equal(getStats(restored).damageWithHitsPct,0);
});
