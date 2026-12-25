import test from 'node:test';
import assert from 'node:assert/strict';
import {TREE_NODES,shortestTalentRoute,treeConnected} from '../src/core/talent-tree.mjs';
import {createGame,getStats,perform,serializeGame,deserializeGame} from '../src/core/engine.mjs';
import {talentStatChanges} from '../src/ui/talent-view.mjs';

// The seven outer nodes are the original PoB keystones at those positions
// (Glacial Cage is a notable in PoB, not a keystone).
const OUTER={
  warrior:['imbalancedGuard','失衡卫士','keystone'],
  ranger:['acrobatics','移形换影','keystone'],
  witch:['glacialCage','冰川牢笼','notable'],
  duelist:['versatileCombatant','全能斗士','keystone'],
  templar:['bitterFrost','刺骨严霜','keystone'],
  shadow:['ghostReaver','灵能护体','keystone'],
  scion:['solipsism','唯我论','keystone'],
};

test('七个外围节点是原版 PoB 基石（冰川牢笼为大点）并双向连接',()=>{
  const sources=new Set();
  for(const [branch,[effect,name,kind]] of Object.entries(OUTER)){
    const core=TREE_NODES.find(n=>n.id===`core-${branch}`);
    assert.equal(core.kind,kind);
    assert.equal(core.effect,effect);
    assert.equal(core.name,name);
    assert.equal(core.adapted,undefined);
    assert.ok(Number.isInteger(core.pobId));
    sources.add(core.pobId);
    assert.equal(core.connections.length,1);
    const feed=TREE_NODES.find(n=>n.id===core.connections[0]);
    assert.ok(feed.connections.includes(core.id));
  }
  assert.equal(sources.size,7);
  assert.equal(TREE_NODES.filter(n=>n.adapted).length,0);
});

for(const [branch,[effect,name]] of Object.entries(OUTER))test(`${name}：实际分配、预览、读档与单点撤回一致`,()=>{
  const s=createGame(branch,77);s.level=80;s.currency.regret=1;
  const nodeId=`core-${branch}`,leaf=TREE_NODES.find(n=>n.id===nodeId);
  const route=shortestTalentRoute(s.allocated,branch,nodeId),anchor=route.at(-2);
  assert.deepEqual(leaf.connections,[anchor]);assert.equal(leaf.effect,effect);
  assert.equal(route.at(-1),nodeId);
  assert.ok(perform(s,'allocate-path',{nodeId:anchor}).ok);assert.ok(treeConnected(s.allocated,branch));
  const prior=structuredClone(s),before=getStats(s),preview=talentStatChanges(s,[nodeId]);
  assert.deepEqual(s,prior);assert.equal(before[effect],undefined);
  assert.ok(perform(s,'allocate',{nodeId}).ok);
  const after=getStats(s);assert.equal(after[effect],1);
  for(const row of preview)assert.equal(row.after,after[row.key]);
  assert.deepEqual(getStats(deserializeGame(serializeGame(s))),after);
  assert.ok(perform(s,'refund-node',{nodeId}).ok);assert.deepEqual(getStats(s),before);
});
