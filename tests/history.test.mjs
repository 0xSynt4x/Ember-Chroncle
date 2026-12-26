import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,perform,getStats,passivePoints,serializeGame,deserializeGame,advanceGame,claimOffline} from '../src/core/engine.mjs';
import {historyPreview,historyMap,dormantLife,HISTORY_MODES} from '../src/game/history.mjs';
import {historyView} from '../src/ui/history-view.mjs';
import {TREE_NODES} from '../src/core/talent-tree.mjs';
import {SOCKETS,rollJewel} from '../src/game/jewels.mjs';

const modes=Object.keys(HISTORY_MODES), first=modes[0];
const reload=s=>deserializeGame(serializeGame(s));
const act=(s,op,branch,mode)=>perform(s,'history',{op,branch,mode});
function fresh(){
  const s=createGame('witch',931);
  s.level=100;s.currency.chaos=20;s.currency.regret=99;
  return s;
}
function visit(s,branch='witch'){
  const {nodeId}=SOCKETS.find(slot=>slot.branch===branch);
  if(!s.allocated.includes(nodeId))assert.ok(perform(s,'allocate-path',{nodeId}).ok);
}
function reject(s,...args){
  const before=structuredClone(s);
  assert.equal(act(s,...args).ok,false);
  assert.deepEqual(s,before);
}

test('历史珠宝：生成和重抽各扣 10 混沌石，拒绝时不扣通货也不推进随机序列',()=>{
  const s=fresh();visit(s);visit(s,'ranger');
  reject(s,'equip','witch',first);
  s.currency.chaos=9;reject(s,'roll');s.currency.chaos=20;
  assert.ok(act(s,'roll').ok);assert.equal(s.currency.chaos,10);
  const {seed,branch}=s.historyJewel;
  assert.ok(Number.isInteger(seed));assert.equal(branch,'');
  reject(s,'equip','warrior',first);reject(s,'equip','missing',first);
  reject(s,'equip','witch','missing');reject(s,'remove');
  const direct=structuredClone(s);
  assert.ok(act(s,'equip','witch',first).ok);
  reject(s,'roll');reject(s,'equip','warrior',first);
  assert.ok(act(s,'equip','ranger',first).ok);
  assert.ok(act(direct,'equip','ranger',first).ok);
  assert.deepEqual(getStats(s),getStats(direct));
  assert.ok(act(s,'remove').ok);
  assert.equal(s.historyJewel.seed,seed);assert.equal(s.historyJewel.branch,'');
  const copy=reload(s);
  for(const state of [s,copy])assert.ok(act(state,'roll').ok);
  assert.equal(s.currency.chaos,0);assert.notEqual(s.historyJewel.seed,seed);
  assert.deepEqual(s.historyJewel,copy.historyJewel);reject(s,'roll');
});

test('21 孔两种模式按半径 155 改造大小天赋和属性通路，预览、实装、读取一致',()=>{
  assert.equal(SOCKETS.length,21);
  assert.ok(modes.length>=2);
  for(const {branch,x,y,label} of SOCKETS){
    const s=fresh();assert.ok(act(s,'roll').ok);
    const nearby=TREE_NODES.filter(n=>!n.isJewelSocket&&['small','travel','notable'].includes(n.kind)&&
      (n.x-x)**2+(n.y-y)**2<=155**2);
    assert.ok(historyPreview(s,branch,first).reason);
    assert.throws(()=>reload({...s,historyJewel:{...s.historyJewel,branch}}),/历史珠宝/);
    visit(s,branch);
    const before=structuredClone(s),stats=getStats(s);
    for(const mode of modes){
      const preview=historyPreview(s,branch,mode);
      assert.ok(!preview.reason);assert.match(preview.bonus,/\p{Script=Han}/u);
      assert.deepEqual(preview.rows.map(row=>row.id),nearby.map(n=>n.id));
      assert.ok(preview.rows.some(r=>r.active&&r.before!==r.after));
      assert.ok(preview.rows.every(r=>r.name&&r.kind&&r.active===s.allocated.includes(r.id)));
      const life=2*Math.min(8,preview.rows.filter(r=>!r.active).length);
      assert.ok(preview.bonus.includes(`+${life} 生命`));
      assert.deepEqual(historyPreview(reload(s),branch,mode),preview);
      assert.deepEqual(s,before);
      const copy=structuredClone(s);
      assert.ok(act(copy,'equip',branch,mode).ok);
      assert.deepEqual(copy.historyJewel,{seed:s.historyJewel.seed,branch,mode});
      const loaded=reload(copy),effects=historyMap(loaded);
      assert.deepEqual(loaded.historyJewel,copy.historyJewel);
      assert.deepEqual(getStats(loaded),getStats(copy));
      assert.equal(dormantLife(loaded,effects),life);
      for(const row of preview.rows)assert.deepEqual(effects.get(row.id).stats,row.stats);
      const html=historyView(loaded,String,branch,mode);
      assert.ok(html.includes(`已镶嵌 · ${label}`));
      assert.ok(html.includes(`value="${branch}" selected`));
      assert.ok(!html.includes('undefined'));
      assert.notDeepEqual(getStats(copy),stats);
      assert.ok(act(copy,'remove').ok);assert.deepEqual(getStats(copy),stats);
    }
  }
});

test('21 孔与普通珠宝同槽且不耗天赋点，单退插槽和洗树均保留原种子',()=>{
  for(const {branch,nodeId} of SOCKETS){
    const s=fresh();visit(s,branch);s.bosses.fill(1);s.highestZone=11;
    s.jewelBag=[rollJewel(()=>.5,{kind:'normal',level:50,id:'history-test-jewel'})];
    assert.ok(perform(s,'jewel',{branch,id:'history-test-jewel'}).ok);
    assert.ok(act(s,'roll').ok);
    const {seed}=s.historyJewel,points=passivePoints(s),jewels=structuredClone(s.jewels);
    assert.ok(act(s,'equip',branch,first).ok);
    assert.deepEqual(s.jewels,jewels);assert.equal(passivePoints(s),points);
    for(const action of ['refund-node','refund']){
      const copy=reload(s);
      assert.ok(perform(copy,action,{nodeId}).ok);
      assert.equal(copy.historyJewel.branch,'');assert.equal(copy.historyJewel.seed,seed);
      assert.deepEqual(reload(copy).jewels,{});
      reject(copy,'equip',branch,first);visit(copy,branch);
      assert.ok(act(copy,'equip',branch,first).ok);
    }
  }
});

test('旧档可读，伪造种子、未点插槽和未知模式不可读；实战在线离线一致',()=>{
  const old=fresh();delete old.historyJewel;
  const s=reload(old);visit(s);assert.ok(act(s,'roll').ok);
  assert.ok(act(s,'equip','witch',first).ok);
  for(const patch of [{seed:-1},{seed:1.5},{branch:'ranger'},{branch:'missing'},{mode:'missing'}]){
    assert.throws(()=>reload({...s,historyJewel:{...s.historyJewel,...patch}}));
  }
  s.running=true;
  const online=reload(s),offline=structuredClone(online);
  assert.deepEqual(online.historyJewel,s.historyJewel);
  assert.deepEqual(getStats(online),getStats(s));
  advanceGame(online,3600);claimOffline(offline,3600);
  assert.ok(online.kills>s.kills);assert.deepEqual(offline,online);
});
