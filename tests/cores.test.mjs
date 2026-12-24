import test from 'node:test';
import assert from 'node:assert/strict';
import {OUTER_CORES,applyCores} from '../src/items/cores.mjs';
import {TREE_NODES,shortestTalentRoute,treeConnected} from '../src/core/talent-tree.mjs';
import {createGame,getStats,perform,serializeGame,deserializeGame} from '../src/core/engine.mjs';
import {talentStatChanges} from '../src/ui/talent-view.mjs';

test('七个外围机制核心各自映射到独立的 PoB 基石并双向连接',()=>{
  assert.equal(Object.keys(OUTER_CORES).length,7);
  const sources=new Set();
  for(const [branch,[effect]] of Object.entries(OUTER_CORES)){
    const core=TREE_NODES.find(n=>n.id===`core-${branch}`);
    assert.equal(core.kind,'keystone');
    assert.equal(core.effect,effect);
    assert.ok(Number.isInteger(core.pobId));
    sources.add(core.pobId);
    assert.equal(core.connections.length,1);
    const feed=TREE_NODES.find(n=>n.id===core.connections[0]);
    assert.ok(feed.connections.includes(core.id));
  }
  assert.equal(sources.size,7);
});

for(const [branch,[effect,name]] of Object.entries(OUTER_CORES))test(`${name}：实际分配、预览、读档与单点撤回一致`,()=>{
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

test('七个核心使用转换前预算，所有收益有上限且支付实际代价',()=>{
  const r={armor:5000,maxHp:1000,evasionRating:1500,attackSpeed:0,accuracy:1000,accuracyPct:.4,energyShield:300,spellDamagePct:0,hpPct:0,block:.25,damagePct:0,regen:40,spellBlock:0,critChance:.1,critMulti:1.5,strength:100,dexterity:105,intelligence:110,allAttributes:1};
  for(const [id] of Object.values(OUTER_CORES))r[id]=1;
  applyCores(r,{}, {tags:['攻击','投射物']});
  const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,`${actual} != ${expected}`);
  assert.equal(r.armor,2500);assert.equal(r.maxHp,1180);
  near(r.attackSpeed,.2);near(r.accuracyPct,-.3);
  near(r.spellDamagePct,.4);near(r.hpPct,-.12);
  assert.equal(r.block,0);near(r.damagePct,.7);
  near(r.spellBlock,.15);assert.equal(r.regen,20);
  near(r.critChance,.08);near(r.critMulti,2);
  assert.deepEqual([r.strength,r.dexterity,r.intelligence],[50,55,60]);
});

test('不匹配的技能不能获取投射物或攻击收益，代价仍生效',()=>{
  const base=getStats(createGame('witch',5)),r={...base,galeStep:1,openGuard:1,evasionRating:500,block:.15};
  applyCores(r,{}, {tags:['法术']});
  assert.equal(r.attackSpeed,base.attackSpeed);assert.equal(r.damagePct,base.damagePct);
  assert.equal(r.block,0);assert.equal(r.accuracyPct,(1+base.accuracyPct)/2-1);
});
