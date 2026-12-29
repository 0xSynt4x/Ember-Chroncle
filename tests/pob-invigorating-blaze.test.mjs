import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceGame,createGame,getStats,perform} from '../src/core/engine.mjs';
import {POB_NODES} from '../src/data/pob-tree-data.mjs';
import {masteryClusters} from '../src/core/mastery.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {linkSupports,setGemInstanceProgress} from './support-fixtures.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';

// Invigorating Blaze (22133) is post-3.19; in 3.19 the same line is the
// Fire Mastery effect 65020, unlocked by a fire notable (Holy Fire 29049,
// mastery group 85).
const masteryGroup=85;
const masteryEffectId=65020;
const sourceLine='Recover 2% of Life when you Ignite a non-Ignited Enemy';
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-7,actual+' != '+expected);
const ignited=state=>state.enemy?.ailments?.some(ailment=>
  ailment.kind==='ignite'&&ailment.rate>0&&ailment.remaining>0);
function character(withPassive){
  const state=createGame('witch',81221);
  state.level=100;
  equipGemAttributes(state);
  linkSupports(state,[]);
  setGemInstanceProgress(state,'fireball',{level:20,xp:0});
  const allocated=perform(state,'allocate-path',{nodeId:'pob-29049'});
  assert.ok(allocated.ok,allocated.message);
  if(withPassive){
    const result=perform(state,'mastery',{group:masteryGroup,effect:masteryEffectId});
    assert.ok(result.ok,result.message);
  }
  state.autoFlask=false;
  return state;
}

function actionTimer(state,value){
  const active=equippedGemGroups(state).flatMap(group=>group.active).find(member=>member.instance);
  assert.ok(active,'an active gem instance is required');
  gemRuntimeFor(state,active.instance.id).actionTimer=value;
}

function arena(withPassive){
  const state=character(withPassive);
  state.running=true;
  actionTimer(state,0);
  state.mana=getStats(state).manaCap;
  advanceGame(state,.25);
  assert.ok(state.enemy);
  Object.assign(state.enemy,{hp:1e9,maxHp:1e9,damage:0,interval:10});
  state.enemy.ailments=[];
  state.playerHp=getStats(state).maxHp*.2;
  actionTimer(state,getStats(state).interval);
  return state;
}

function seedThatIgnites(state){
  for(let seed=1;seed<2000;seed++){
    const trial=structuredClone(state);
    trial.seed=seed;
    for(let tick=0;tick<100;tick++){
      advanceGame(trial,.25);
      if(ignited(trial))return seed;
    }
  }
  assert.fail('No deterministic seed ignited the test enemy');
}

function seedThatCritsAgain(state){
  const elapsed=state.elapsed;
  for(let seed=1;seed<2000;seed++){
    const trial=structuredClone(state);
    trial.seed=seed;
    for(let tick=0;tick<24;tick++){
      advanceGame(trial,.25);
      if(trial.lastHit?.at>elapsed&&trial.lastHit.crit&&ignited(trial))return seed;
    }
  }
  assert.fail('No deterministic seed produced a repeat critical ignite');
}

test('3.19 Fire Mastery 65020 maps its exact first-ignite recovery line',()=>{
  assert.equal(POB_NODES.find(candidate=>candidate.pobId===22133),undefined,
    'Invigorating Blaze must not exist in the 3.19 tree');
  const cluster=masteryClusters().find(candidate=>candidate.group===masteryGroup);
  const effect=cluster.mastery.effects.find(candidate=>candidate.effect===masteryEffectId);
  assert.ok(effect);
  assert.deepEqual(effect.lines,[sourceLine]);
  assert.deepEqual(effect.stats,{lifeOnIgnitePct:.02});
  assert.match(effect.text,/点燃未点燃的敌人时回复最大生命 \+2%/);
  assert.equal(getStats(character(true)).lifeOnIgnitePct,.02);
  assert.equal(getStats(character(false)).lifeOnIgnitePct,0);
});

test('first ignite restores 2% of maximum Life and another ignite on the burning target restores nothing',()=>{
  const baseline=arena(false);
  const build=arena(true);
  const seed=seedThatIgnites(build);
  baseline.seed=seed;
  build.seed=seed;
  const initialBaselineRecovery=baseline.lifeLog.igniteRecovery;
  const initialBuildRecovery=build.lifeLog.igniteRecovery;
  for(let tick=0;tick<100&&!ignited(build);tick++){
    advanceGame(baseline,.25);
    advanceGame(build,.25);
  }
  assert.ok(ignited(baseline));
  assert.ok(ignited(build));
  const expected=getStats(build).fullLife*.02;
  near((build.lifeLog.igniteRecovery-initialBuildRecovery)-
    (baseline.lifeLog.igniteRecovery-initialBaselineRecovery),expected);

  const beforeRepeatedIgnite=build.lifeLog.igniteRecovery;
  const repeatedSeed=seedThatCritsAgain(build);
  build.seed=repeatedSeed;
  const elapsed=build.elapsed;
  for(let tick=0;tick<24&&!(build.lastHit?.at>elapsed&&build.lastHit.crit);tick++)advanceGame(build,.25);
  assert.ok(build.lastHit?.at>elapsed&&build.lastHit.crit);
  assert.ok(ignited(build));
  near(build.lifeLog.igniteRecovery,beforeRepeatedIgnite);
});

test('igniting a new enemy at full Life does not credit recovery',()=>{
  const build=arena(true);
  build.playerHp=getStats(build).maxHp;
  build.seed=seedThatIgnites(build);
  for(let tick=0;tick<100&&!ignited(build);tick++)advanceGame(build,.25);
  assert.ok(ignited(build));
  assert.equal(build.lifeLog.igniteRecovery,0);
});
