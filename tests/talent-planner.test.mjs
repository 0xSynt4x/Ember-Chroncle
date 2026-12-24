import test from 'node:test';
import assert from 'node:assert/strict';
import {TREE_NODES,TREE_GROUPS,TREE_BOUNDS,CLASS_START_NODES,shortestTalentRoute,talentRefundImpact,searchTalentNodes,talentNodeRadius,treeConnected} from '../src/core/talent-tree.mjs';
import {createGame,perform,passivePoints,getStats,serializeGame,deserializeGame,canRefundNode} from '../src/core/engine.mjs';
import {talentStatChanges} from '../src/ui/talent-view.mjs';

const byId=new Map(TREE_NODES.map(n=>[n.id,n]));
test('PoB 3.29 groups keep source ids, symmetric links, distinct tiers and non-overlapping frames',()=>{
  assert.equal(TREE_NODES.length,2006);assert.equal(byId.size,2006);assert.equal(TREE_GROUPS.length,609);
  assert.equal(new Set(TREE_NODES.map(n=>n.pobId)).size,2006);
  assert.equal(TREE_NODES.reduce((sum,n)=>sum+n.connections.length,0),2335*2);
  for(const n of TREE_NODES){
    assert.ok(n.x>=TREE_BOUNDS.minX&&n.x<=TREE_BOUNDS.maxX);assert.ok(n.y>=TREE_BOUNDS.minY&&n.y<=TREE_BOUNDS.maxY);
    assert.ok(n.icon&&n.name&&n.description);assert.doesNotMatch(n.name,/ · [力韧悟] \d|内环|二环|三环|外环 \d/);
    for(const id of n.connections)assert.ok(byId.get(id).connections.includes(n.id));
  }
  for(let i=0;i<TREE_NODES.length;i++)for(let j=i+1;j<TREE_NODES.length;j++){
    const a=TREE_NODES[i],b=TREE_NODES[j];assert.ok(Math.hypot(a.x-b.x,a.y-b.y)>=talentNodeRadius(a)+talentNodeRadius(b)+6.8,`${a.id} / ${b.id}`);
  }
  for(const cls of Object.keys(CLASS_START_NODES)){
    const start=byId.get(CLASS_START_NODES[cls]);
    assert.equal(start.connections.length,cls==='scion'?6:2,cls);
    const stats=start.connections.map(id=>JSON.stringify(byId.get(id).stats));
    assert.equal(new Set(stats).size,start.connections.length,cls);
    assert.ok(byId.get(`${cls}-1-5`).isJewelSocket,cls);
  }
  const roads=TREE_NODES.filter(n=>n.kind==='travel');
  assert.equal(roads.length,202);
  const larger=new Set([43608,27592,63439,25531,44924,19884]);
  for(const n of roads)assert.deepEqual(n.stats,{[n.pobName.toLowerCase()]:larger.has(n.pobId)?15:10},n.id);
});
test('one click allocates a complete cheapest route atomically for every class and preserves save validity',()=>{
  for(const cls of Object.keys(CLASS_START_NODES)){
    const s=createGame(cls,42);s.level=60;
    const route=shortestTalentRoute(s.allocated,cls,`${cls}-0-10`),before=structuredClone(s),stats=getStats(s);
    assert.ok(route.length>1);assert.deepEqual(s,before);
    assert.ok(perform(s,'allocate-path',{nodeId:route.at(-1)}).ok);
    assert.deepEqual(s.allocated,[...before.allocated,...route]);assert.equal(passivePoints(s),59-route.length);
    assert.ok(treeConnected(s.allocated,cls));assert.deepEqual(deserializeGame(serializeGame(s)).allocated,s.allocated);
    assert.ok(Object.values(getStats(s)).filter(v=>typeof v==='number').every(Number.isFinite));assert.ok(stats.maxHp>0);
  }
});
test('invalid, duplicated, disconnected and over-budget route commits never partially spend',()=>{
  const s=createGame('warrior',42);s.level=8;
  const [first,second]=shortestTalentRoute(s.allocated,s.classId,'pob-15868');
  assert.ok(shortestTalentRoute(s.allocated,s.classId,'warrior-0-10').length>passivePoints(s));
  for(const p of [{nodeId:'unknown'},{nodeId:'warrior-0-10'},{nodeId:second,nodeIds:[second]},{nodeId:first,nodeIds:[first,first]},{nodeId:second,nodeIds:[first,'unknown',second]},{nodeId:second,nodeIds:[]}]){
    const before=structuredClone(s);assert.equal(perform(s,'allocate-path',p).ok,false);assert.deepEqual(s,before);
  }
  s.level=1;const before=structuredClone(s);assert.equal(perform(s,'allocate-path',{nodeId:first}).ok,false);assert.deepEqual(s,before);
});
test('explicit traced paths are validated and can deliberately differ from shortest routes',()=>{
  const s=createGame('warrior',42);s.level=100;
  const route=['pob-50904','pob-6981','pob-22627','pob-15868'];
  assert.ok(shortestTalentRoute(s.allocated,s.classId,route.at(-1)).length<route.length);
  assert.ok(perform(s,'allocate-path',{nodeId:route.at(-1),nodeIds:route}).ok);assert.deepEqual(s.allocated,['start-warrior',...route]);
  const invalid=['pob-50264','pob-9511'];const before=structuredClone(s);assert.equal(perform(s,'allocate-path',{nodeId:invalid.at(-1),nodeIds:invalid}).ok,false);assert.deepEqual(s,before);
});
test('refund preview marks exact downstream dependencies and keeps paid-refund rules unchanged',()=>{
  const s=createGame('witch',42);s.level=30;s.currency.regret=1;
  const end='pob-27929',route=shortestTalentRoute(s.allocated,s.classId,end);
  assert.equal(route.length,5);
  assert.ok(perform(s,'allocate-path',{nodeId:end}).ok);
  const before=structuredClone(s),impact=talentRefundImpact(s.allocated,s.classId,route[1]);
  assert.deepEqual(impact,route.slice(1));assert.deepEqual(s,before);
  assert.equal(canRefundNode(s,route[1]),false);assert.equal(perform(s,'refund-node',{nodeId:route[1]}).ok,false);assert.deepEqual(s,before);
  assert.deepEqual(talentRefundImpact(s.allocated,s.classId,end),[end]);assert.deepEqual(talentRefundImpact(s.allocated,s.classId,'start-witch'),[]);
  assert.ok(perform(s,'refund-node',{nodeId:end}).ok);assert.equal(s.currency.regret,0);assert.ok(treeConnected(s.allocated,s.classId));
});
test('stat preview uses the actual complete-route combat engine and does not mutate live state',()=>{
  const s=createGame('shadow',42);s.level=50;const ids=shortestTalentRoute(s.allocated,s.classId,'shadow-0-10'),before=structuredClone(s);
  const changes=talentStatChanges(s,ids),copy=structuredClone(s);assert.deepEqual(s,before);assert.ok(perform(copy,'allocate-path',{nodeId:ids.at(-1),nodeIds:ids}).ok);
  const actual=getStats(copy);for(const c of changes)assert.equal(c.after,actual[c.key]);assert.ok(changes.length>0);
  const removed=talentStatChanges(copy,ids,true),base=getStats(s);for(const c of removed)assert.equal(c.after,base[c.key]);
});
test('search matches all words, descriptions, node types and quoted phrases without changing allocations',()=>{
  const matches=searchTalentNodes('最大生命 大天赋');assert.ok(matches.length);assert.ok(matches.every(n=>n.kind==='notable'&&n.description.includes('最大生命')));
  assert.equal(searchTalentNodes('"完美苦痛"')[0].id,'shadow-0-10');assert.equal(searchTalentNodes('机制核心').length,49);assert.equal(searchTalentNodes('   ').length,0);assert.equal(searchTalentNodes('不存在的天赋').length,0);
  assert.equal(searchTalentNodes('大天赋').length,453);
  assert.deepEqual(searchTalentNodes('#10835 "Dreamer"').map(n=>n.id),['pob-10835']);
});
