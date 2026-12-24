import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,getStats,perform} from '../src/core/engine.mjs';
import {shortestTalentRoute} from '../src/core/talent-tree.mjs';
import {talentStatChanges} from '../src/ui/talent-view.mjs';

test('PoB 防御与回复天赋的单点收益、实际分配和返还预览一致',()=>{
  for(const [pobId,key,ratio] of [
    [8348,'suppression',true], [57746,'chaosResistance',true],
    [3452,'chargeRate',false], [3452,'energyShieldRechargePct',true],
    [62094,'lifeLeechCap',false],
    [65053,'manaLeechCap',false], [41819,'lifeLeechSpeedPct',true],
    [54872,'manaLeechSpeedPct',true],
  ]){
    const state=createGame('witch',22);
    state.level=90;
    const nodeId=`pob-${pobId}`;
    const path=shortestTalentRoute(state.allocated,state.classId,nodeId).slice(0,-1);
    assert.ok(perform(state,'allocate-path',{nodeId:path.at(-1),nodeIds:path}).ok);
    const before=getStats(state)[key];
    const row=talentStatChanges(state,[nodeId]).find(change=>change.key===key);
    assert.ok(row,`${nodeId} ${key}`);
    assert.ok(perform(state,'allocate-path',{nodeId,nodeIds:[nodeId]}).ok);
    const after=getStats(state)[key];
    assert.ok(after>before,key);
    assert.deepEqual([row.before,row.after,row.delta,row.ratio],[before,after,after-before,ratio]);
    const refund=talentStatChanges(state,[nodeId],true).find(change=>change.key===key);
    assert.deepEqual([refund.before,refund.after,refund.delta],[after,before,before-after]);
  }
});

test('Mind Over Matter starts applying as soon as its keystone is allocated',()=>{
  const state=createGame('witch',23);
  state.level=90;
  const nodeId='pob-34098';
  const path=shortestTalentRoute(state.allocated,state.classId,nodeId);
  assert.ok(perform(state,'allocate-path',{nodeId,path,nodeIds:path}).ok);
  assert.equal(getStats(state).manaBeforeLife,.4);
});
