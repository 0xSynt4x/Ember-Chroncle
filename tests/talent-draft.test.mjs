import test from 'node:test';
import assert from 'node:assert/strict';
import {rankedTalentSearch,shortestTalentRoute,treeConnected,CLASS_START_NODES} from '../src/core/talent-tree.mjs';
import {createGame,perform,getStats,serializeGame,deserializeGame} from '../src/core/engine.mjs';
import {talentStatChanges} from '../src/ui/talent-view.mjs';

test('cost-ranked search accounts for a tentative branch and preserves every match',()=>{
  const s=createGame('witch',44),frontier=[...s.allocated,...shortestTalentRoute(s.allocated,s.classId,'witch-0-10')];
  const matches=rankedTalentSearch('机制核心',frontier);
  assert.equal(matches.length,43); // 3.19 主树基石数assert.equal(matches[0].cost,0);
  for(const [i,n] of matches.entries()){
    assert.equal(n.cost,shortestTalentRoute(frontier,s.classId,n.id).length);
    if(i)assert.ok(n.cost>=matches[i-1].cost);
  }
  assert.ok(rankedTalentSearch('小天赋',frontier).length>30);
});

test('multi-branch trial changes match a single atomic commit and survive save/load for every class',()=>{
  for(const cls of Object.keys(CLASS_START_NODES)){
    const s=createGame(cls,44);s.level=60;
    const before=structuredClone(s),ids=[];
    for(let i=0;i<3;i++){
      const frontier=[...s.allocated,...ids];
      const target=rankedTalentSearch('大天赋',frontier).find(n=>n.branch===cls&&n.cost>0);
      const route=shortestTalentRoute(frontier,cls,target.id);
      assert.equal(route.length,target.cost);
      assert.equal(route.at(-1),target.id);
      ids.push(...route);
    }
    const changes=talentStatChanges(s,ids);assert.deepEqual(s,before);
    assert.ok(changes.length>0,cls);
    const payload={nodeIds:ids,nodeId:ids.at(-1)};
    const poor=createGame(cls,44),original=structuredClone(poor);
    assert.equal(perform(poor,'allocate-path',payload).ok,false);assert.deepEqual(poor,original);
    assert.ok(perform(s,'allocate-path',payload).ok);assert.ok(treeConnected(s.allocated,cls));
    const actual=getStats(s);for(const row of changes)assert.equal(row.after,actual[row.key]);
    assert.deepEqual(deserializeGame(serializeGame(s)).allocated,s.allocated);
  }
});
