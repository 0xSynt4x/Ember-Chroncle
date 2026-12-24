import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,perform,passivePoints,serializeGame,deserializeGame,getStats,advanceGame,claimOffline} from '../src/core/engine.mjs';
import {clusterRows} from '../src/core/clusters.mjs';
const fresh=()=>Object.assign(createGame('witch',931),{level:90,gold:3000});
const act=(s,size,op,index)=>perform(s,'cluster',{size,op,index});
function reject(s,...args){const snap=structuredClone(s);assert.equal(act(s,...args).ok,false);assert.deepEqual(s,snap);}
function fill(s){for(let d=0;d<3;d++){
  assert.ok(act(s,d,'roll').ok);
  for(let i=0;i<5-d;i++)assert.ok(act(s,d,'toggle',i).ok);
}}
const reload=s=>deserializeGame(serializeGame(s));
test('three layers share 12 points, preserve the tree and dismantle only leaf-first',()=>{
  const s=fresh(),stats=getStats(s),start=structuredClone(s.allocated);reject(s,1,'roll');fill(s);
  assert.equal(s.gold,0);assert.equal(passivePoints(s),77);assert.deepEqual(s.allocated,start);assert.notDeepEqual(getStats(s),stats);
  assert.deepEqual(clusterRows(reload(s)),clusterRows(s));reject(s,3,'roll');reject(s,0,'remove');reject(s,0,'toggle',4);
  for(let d=2;d>=0;d--){
    reject(s,d,'toggle',0);reject(s,d,'roll');
    for(let i=4-d;i>=0;i--)assert.ok(act(s,d,'toggle',i).ok);
    assert.ok(act(s,d,'remove').ok);
  }
  assert.equal(passivePoints(s),89);assert.deepEqual(getStats(s),stats);reject(s,0,'roll');
});
test('overspend, skipped parents and forged save data cannot bypass the budget',()=>{
  const s=fresh();s.level=2;assert.ok(act(s,0,'roll').ok);reject(s,0,'toggle',2);
  assert.ok(act(s,0,'toggle',0).ok);reject(s,0,'toggle',1);assert.equal(passivePoints(s),0);
  const attempt=perform(s,'allocate-path',{nodeId:'pob-57226'});
  assert.equal(attempt.ok,false);
  assert.match(attempt.message,/当前只有0点/);
  for(const clusters of [[{seed:1,active:[0,1]}],[{seed:-1,active:[]}],[{seed:2,active:[2]}],[{seed:1,active:[0,0]}],[...s.clusters,{seed:9,active:[]}],null]){
    assert.throws(()=>reload({...s,clusters}));
  }
});
test('seeded nested clusters reproduce after reload and an hour offline',()=>{
  const s=fresh(),copy=reload(s);fill(s);fill(copy);assert.deepEqual(s.clusters,copy.clusters);
  s.running=true;const a=reload(s),b=reload(s);advanceGame(a,3600);claimOffline(b,3600);assert.ok(a.kills>0);
  for(const k of ['seed','kills','equipment','inventory','gold','playerHp','clusters'])assert.deepEqual(a[k],b[k],k);
});
