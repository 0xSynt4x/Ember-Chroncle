import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,perform,getStats,serializeGame,deserializeGame,passivePoints} from '../src/core/engine.mjs';
import {masteryClusters,masteryUnlocked,masteryEffect} from '../src/core/mastery.mjs';
import {rankedTalentSearch} from '../src/core/talent-tree.mjs';

function withNotable(){
  const s=createGame('witch',21);
  s.level=60;s.currency.regret=5;
  for(let i=0;i<40;i++){
    const target=rankedTalentSearch('大天赋',s.allocated).find(n=>n.cost>0&&!n.isJewelSocket);
    if(!target)break;
    assert.ok(perform(s,'allocate-path',{nodeId:target.id}).ok);
    const cluster=masteryClusters().find(c=>masteryUnlocked(s,c.group)
      &&c.mastery.effects.some(e=>e.stats)&&!s.masteries?.[c.group]);
    if(cluster)return {s,cluster,nodeId:target.id};
  }
  throw Error('no mastery cluster reached');
}
test('专精每簇一选，花 1 点，更换耗后悔石',()=>{
  const {s,cluster}=withNotable();
  const effect=cluster.mastery.effects.find(e=>e.stats);
  const points=passivePoints(s);
  assert.ok(perform(s,'mastery',{group:cluster.group,effect:effect.effect}).ok);
  assert.equal(passivePoints(s),points-1,'分配专精花 1 点');
  assert.equal(masteryEffect(s,cluster.group).effect,effect.effect);
  assert.doesNotThrow(()=>deserializeGame(serializeGame(s)));
  const other=cluster.mastery.effects.find(e=>e.stats&&e.effect!==effect.effect);
  if(other){
    assert.ok(perform(s,'mastery',{group:cluster.group,effect:other.effect}).ok);
    assert.equal(s.currency.regret,4,'更换耗 1 后悔石');
    assert.equal(passivePoints(s),points-1);
  }
});
test('未点大天赋不能选专精，未实装效果不可选，伪造存档拒绝',()=>{
  const s=createGame('witch',6);
  s.level=60;
  const cluster=masteryClusters()[0];
  const effect=cluster.mastery.effects.find(e=>e.stats);
  assert.equal(perform(s,'mastery',{group:cluster.group,effect:effect.effect}).ok,false);
  assert.throws(()=>deserializeGame(serializeGame({...s,masteries:{[cluster.group]:effect.effect}})),/专精/);
  const {s:s2,cluster:c2}=withNotable();
  const unsettled=c2.mastery.effects.find(e=>e.unimplemented);
  if(unsettled)assert.equal(perform(s2,'mastery',{group:c2.group,effect:unsettled.effect}).ok,false);
});
test('返还簇内大天赋后专精移除并返还点数',()=>{
  const {s,cluster,nodeId}=withNotable();
  const effect=cluster.mastery.effects.find(e=>e.stats);
  assert.ok(perform(s,'mastery',{group:cluster.group,effect:effect.effect}).ok);
  s.currency.regret=99; // 3.19 路径更长，全退费用超过初始 5 颗
  assert.ok(perform(s,'refund').ok);
  assert.deepEqual(s.masteries,{});
  assert.doesNotThrow(()=>deserializeGame(serializeGame(s)));
});
