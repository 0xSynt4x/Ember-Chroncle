import test from 'node:test';
import assert from 'node:assert/strict';
import {JEWELS,SOCKETS,socketUnlocked,jewelUnlocked,jewelEffect,jewelStats} from '../src/game/jewels.mjs';
import {createGame,perform,getStats,passivePoints,serializeGame,deserializeGame,advanceGame,claimOffline} from '../src/core/engine.mjs';
import {TREE_NODES,ZONES} from '../src/core/data.mjs';
import {CLASS_START_NODES} from '../src/core/talent-tree.mjs';

const equip=(s,branch,id)=>perform(s,'jewel',{branch,id});
const visit=(s,branch)=>{
  const {nodeId}=SOCKETS.find(slot=>slot.branch===branch);
  if(!s.allocated.includes(nodeId))assert.ok(perform(s,'allocate-path',{nodeId}).ok);
};
const reload=s=>deserializeGame(serializeGame(s));
function game(){
  const s=createGame('witch',789);
  s.level=100;s.highestZone=11;s.currency.regret=99;
  return s;
}

test('主树 21 个珠宝孔逐一解锁，七个职业孔使用职业键，其他孔使用节点键',()=>{
  const nodes=TREE_NODES.filter(n=>n.isJewelSocket);
  assert.equal(SOCKETS.length,21);
  assert.equal(new Set(SOCKETS.map(slot=>slot.branch)).size,21);
  assert.deepEqual(new Set(SOCKETS.map(slot=>slot.nodeId)),new Set(nodes.map(n=>n.id)));
  for(const branch of Object.keys(CLASS_START_NODES)){
    assert.equal(SOCKETS.find(slot=>slot.branch===branch).nodeId,`${branch}-1-5`);
  }
  for(const {branch,nodeId,x,y,label} of SOCKETS){
    const fresh=game(),node=nodes.find(n=>n.id===nodeId);
    if(!Object.hasOwn(CLASS_START_NODES,branch))assert.equal(branch,nodeId);
    assert.deepEqual([x,y],[node.x,node.y]);
    assert.ok(label.includes(`#${node.pobId}`));
    assert.equal(socketUnlocked(fresh,branch),false);
    fresh.bosses[0]=1;fresh.highestZone=1;
    assert.equal(equip(fresh,branch,'tide').ok,false);
    visit(fresh,branch);
    assert.equal(socketUnlocked(fresh,branch),true);
    assert.ok(equip(fresh,branch,'tide').ok);
    const copy=reload(fresh);
    assert.deepEqual(copy.jewels,{[branch]:'tide'});
    assert.deepEqual(getStats(copy),getStats(fresh));
    const preview=getStats({...copy,allocated:copy.allocated.filter(id=>id!==nodeId)});
    assert.ok(perform(copy,'refund-node',{nodeId}).ok);
    assert.deepEqual(getStats(copy),preview);
    assert.deepEqual(reload(copy).jewels,{});
    assert.ok(jewelUnlocked(copy,'tide'));
  }
});

test('十二颗珠宝分别由对应首通解锁',()=>{
  const s=game();
  assert.equal(new Set(JEWELS.map(j=>j.id)).size,12);
  assert.deepEqual(JEWELS.map(j=>j.zoneId),ZONES.map(z=>z.id));
  visit(s,'witch');
  for(const {id,zoneId} of JEWELS){
    assert.equal(jewelUnlocked(s,id),false);s.bosses[zoneId]++;
    assert.equal(jewelUnlocked(s,id),true);
    assert.ok(equip(s,'witch',id).ok);assert.deepEqual(reload(s).jewels,s.jewels);
  }
});

test('252 种组合按真实距离和天赋类型计算，属性通路视为小点，插槽本身不计入',()=>{
  const s=game();s.bosses.fill(1);s.allocated=TREE_NODES.map(n=>n.id);
  const kinds={all:['small','travel','notable'],small:['small','travel'],notable:['notable']};
  let noTargets=0;
  for(const {branch,nodeId,x,y} of SOCKETS)for(const j of JEWELS){
    const expected=TREE_NODES.filter(n=>!n.isJewelSocket&&kinds[j.kind].includes(n.kind)&&Math.hypot(n.x-x,n.y-y)<=j.radius);
    const preview=jewelEffect(s,branch,j.id);
    assert.deepEqual(preview.ids,expected.map(n=>n.id));
    assert.equal(preview.count,expected.length);
    s.jewels={[branch]:j.id};assert.deepEqual(jewelStats(s),preview.stats);
    const scale=j.unit?100:1;
    assert.ok(Math.abs(preview.stats[j.stat]-(j.base+j.step*expected.length)/scale)<1e-9);
    if(expected.length){
      const fewer={...s,allocated:s.allocated.filter(id=>id!==expected[0].id)};
      const delta=preview.stats[j.stat]-jewelStats(fewer)[j.stat];
      assert.ok(Math.abs(delta-j.step/scale)<1e-9);
    }else{
      noTargets++;
      assert.equal(j.kind,'notable');
      assert.deepEqual(preview.stats,{[j.stat]:j.base/scale});
    }
    assert.deepEqual(jewelStats({...s,allocated:s.allocated.filter(id=>id!==nodeId)}),{});
  }
  assert.ok(noTargets>0);
});

test('珠宝免费换拆与跨槽复用；未获取、重复或无效操作不改角色',()=>{
  const s=game(),[a,b]=JEWELS;
  function reject(branch,id){const before=structuredClone(s);assert.equal(equip(s,branch,id).ok,false);assert.deepEqual(s,before);}
  reject('witch',a.id);visit(s,'witch');visit(s,'warrior');reject('witch',a.id);
  s.bosses.fill(1);reject('witch',null);reject('constructor',a.id);
  const locked=SOCKETS.find(slot=>!socketUnlocked(s,slot.branch));
  assert.ok(locked);reject(locked.branch,a.id);reject('witch','unknown');
  const currency=structuredClone(s.currency),points=passivePoints(s),before=getStats(s);
  s.playerHp=before.maxHp*.4;
  assert.ok(equip(s,'witch',a.id).ok);assert.ok(getStats(s).maxHp>before.maxHp);
  assert.ok(Math.abs(s.playerHp/getStats(s).maxHp-.4)<1e-9);
  reject('witch',a.id);reject('warrior',a.id);
  assert.ok(equip(s,'witch',b.id).ok);assert.ok(equip(s,'warrior',a.id).ok);
  assert.ok(equip(s,'witch',null).ok);assert.ok(equip(s,'warrior',null).ok);
  assert.deepEqual(getStats(s),before);assert.deepEqual(s.currency,currency);assert.equal(passivePoints(s),points);
});

test('洗树清空所有珠宝且保留首通',()=>{
  const s=game(),[a,b]=JEWELS;s.bosses.fill(1);visit(s,'witch');visit(s,'ranger');
  assert.ok(equip(s,'witch',a.id).ok);assert.ok(equip(s,'ranger',b.id).ok);
  assert.ok(perform(s,'refund').ok);assert.deepEqual(s.jewels,{});assert.ok(jewelUnlocked(s,a.id));
});

test('旧档可读；拒绝伪造、重复和未解锁的珠宝；离线收益与在线一致',()=>{
  const s=game();delete s.jewels;assert.deepEqual(jewelStats(reload(s)),{});
  visit(s,'witch');visit(s,'ranger');s.bosses[0]=1;
  const [a,b]=JEWELS;
  for(const jewels of [null,[],true,'',{'fake':a.id},{witch:b.id},{witch:a.id,ranger:a.id},{warrior:a.id},{witch:'fake'},{witch:null}]){
    assert.throws(()=>reload({...s,jewels}),/珠宝/);
  }
  assert.ok(equip(s,'witch',a.id).ok);s.running=true;
  const offline=reload(s),online=structuredClone(offline);
  advanceGame(online,90);claimOffline(offline,90);
  assert.deepEqual(offline,online);
});
