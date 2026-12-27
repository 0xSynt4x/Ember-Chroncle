import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,perform,getStats,serializeGame,deserializeGame,
  passivePoints,advanceGame,ascTree} from '../src/core/engine.mjs';
import {SOCKETS,CLUSTER_SOCKET_MESSAGE} from '../src/game/jewels.mjs';
import {TREE_NODES,CLASS_START_NODES,shortestTalentRoute}
  from '../src/core/talent-tree.mjs';
import {pathOriginStartIds,ascNodePassivePoints}
  from '../src/core/passive-points.mjs';
import {migrateTree319} from '../src/core/tree-migration.mjs';
import {totemLimitFor} from '../src/skills/trigger-totem-rules.mjs';
import {masteryClusters,masteryUnlocked} from '../src/core/mastery.mjs';
import {rankedTalentSearch} from '../src/core/talent-tree.mjs';
import {passiveLineEffect} from '../src/game/passive-line-effects.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const clusterJewel=id=>({id,kind:'cluster',size:'small',nodes:3,sockets:0,
  enchant:'affliction_maximum_life',level:60,rarity:'rare',affixes:[],
  name:'小型星团珠宝'});

test('3.19 星团珠宝只可镶外圈孔，内圈拒绝并提示',()=>{
  const outer=SOCKETS.filter(s=>s.acceptsClusterJewel);
  assert.equal(outer.length,6,'外圈扩张孔共 6 个');
  const s=createGame('witch',319);
  s.level=80;
  const inner=SOCKETS.find(x=>x.branch==='witch');
  assert.equal(inner.acceptsClusterJewel,false);
  assert.ok(perform(s,'allocate-path',{nodeId:inner.nodeId}).ok);
  s.jewelBag=[clusterJewel('c1'),
    {id:'n1',kind:'normal',base:'cobalt',level:50,rarity:'magic',
     affixes:[{id:'PercentIncreasedLifeJewel',side:'prefixes',values:[7]}],
     name:'测试珠宝'}];
  const rejected=perform(s,'jewel',{branch:'witch',id:'c1'});
  assert.equal(rejected.ok,false);
  assert.equal(rejected.message,CLUSTER_SOCKET_MESSAGE);
  assert.deepEqual(s.jewels??{},{},'拒绝后不镶嵌');
  assert.ok(perform(s,'jewel',{branch:'witch',id:'n1'}).ok,'内圈可镶普通珠宝');
  assert.ok(perform(s,'jewel',{branch:'witch',id:null}).ok);
  const outerSocket=outer.find(x=>x.region==='witch');
  assert.ok(perform(s,'allocate-path',{nodeId:outerSocket.nodeId}).ok);
  assert.ok(perform(s,'jewel',{branch:outerSocket.branch,id:'c1'}).ok,
    '外圈可镶星团珠宝');
  assert.doesNotThrow(()=>deserializeGame(serializeGame(s)));
  // 当前版本存档里伪造内圈星团直接拒绝（迁移只处理旧存档）。
  const forged=JSON.parse(serializeGame(s));
  forged.jewels={witch:'c1'};
  forged.clusterAlloc={};
  assert.throws(()=>deserializeGame(JSON.stringify(forged)),/外圈/);
});

test('3.19 不能花 1 点穿行他职业起点',()=>{
  const s=createGame('witch',320);
  s.level=80;
  const shadowStart=CLASS_START_NODES.shadow;
  assert.deepEqual(shortestTalentRoute(s.allocated,s.classId,shadowStart),[]);
  const direct=perform(s,'allocate-path',{nodeId:shadowStart});
  assert.equal(direct.ok,false);
  assert.match(direct.message,/不能点亮或穿行其他职业的起点/);
  // 先走到暗影起点相邻节点，再试图点起点本身 / 穿行路线。
  const adjacent=TREE_NODES.find(n=>n.id===shadowStart).connections[0];
  assert.ok(perform(s,'allocate-path',{nodeId:adjacent}).ok);
  const points=passivePoints(s);
  const step=perform(s,'allocate',{nodeId:shadowStart});
  assert.equal(step.ok,false);
  assert.match(step.message,/不能点亮或穿行/);
  assert.equal(passivePoints(s),points,'拒绝不花点');
  const beyond=TREE_NODES.find(n=>n.id===shadowStart).connections[1];
  const through=perform(s,'allocate-path',
    {nodeId:beyond,nodeIds:[shadowStart,beyond]});
  assert.equal(through.ok,false);
  assert.match(through.message,/穿行其他职业的起点/);
  assert.ok(!s.allocated.includes(shadowStart));
  assert.doesNotThrow(()=>deserializeGame(serializeGame(s)));
});

test('贵族 Path of X 只 +2 点，并可从该职业起点点亮相邻天赋',()=>{
  const s=createGame('scion',321);
  s.level=80;
  s.currency.regret=10;
  assert.ok(perform(s,'ascend',{id:'ascendant'}).ok);
  const tree=ascTree(s);
  const byId=new Map(tree.map(n=>[n.id,n]));
  const start=tree.find(n=>n.start);
  const target=tree.find(n=>n.pobName==='Path of the Shadow');
  assert.equal(ascNodePassivePoints(target),2,'Path 节点本身只给 2 点');
  const parent=new Map([[start.id,null]]),queue=[start.id];
  for(const cur of queue){
    if(cur===target.id)break;
    for(const next of byId.get(cur).connections)
      if(!parent.has(next)){parent.set(next,cur);queue.push(next);}
  }
  const path=[];
  for(let id=target.id;id!==start.id;id=parent.get(id))path.push(id);
  path.reverse();
  for(const id of path.slice(0,-1))
    assert.ok(perform(s,'asc-allocate',{id}).ok,byId.get(id).pobName);
  const before=passivePoints(s);
  assert.ok(perform(s,'asc-allocate',{id:target.id}).ok);
  assert.equal(passivePoints(s),before+2,'Path of X 恰好 +2，不双计');
  assert.deepEqual(pathOriginStartIds(s),[CLASS_START_NODES.shadow]);
  const adjacent=TREE_NODES
    .find(n=>n.id===CLASS_START_NODES.shadow).connections[0];
  assert.ok(perform(s,'allocate',{nodeId:adjacent}).ok,
    '可从暗影起点点亮相邻天赋');
  assert.ok(!s.allocated.includes(CLASS_START_NODES.shadow),
    '起点本身不点亮、不花点');
  assert.doesNotThrow(()=>deserializeGame(serializeGame(s)));
  const refund=perform(s,'asc-allocate',{id:target.id});
  assert.equal(refund.ok,false,'靠该起点点亮的天赋未返还时不能退 Path');
  assert.match(refund.message,/先返还靠该职业起点/);
});

test('原生图腾上限为基础 1 + 加成，不再无上限堆叠',()=>{
  assert.equal(totemLimitFor({}),1);
  assert.equal(totemLimitFor({totemLimit:1}),2);
  assert.equal(totemLimitFor({ancestralBond:1}),2);
  assert.equal(totemLimitFor({ancestralBond:1,totemLimit:-1}),1,
    '符文绑定 -1 与先祖魂约 +1 抵消');
  assert.equal(totemLimitFor({totemLimit:-1}),0);
  assert.equal(totemLimitFor({},{extraLimit:2,multiple:true}),5,
    '弩炮图腾 +2、多重图腾 +2');
  assert.equal(totemLimitFor({totemLimit:5,totemSameTypeCap:2}),2);

  const setup=definitionIds=>{
    const state=createGame('scion',322);
    state.level=100;
    equipGemAttributes(state);
    state.equipment.weapon.sockets=createSocketLayout(
      Array(definitionIds.length).fill('白'),
      [definitionIds.map((_,i)=>i)]);
    for(const [index,id] of definitionIds.entries()){
      const instance=createGemInstance(state,id);
      instance.level=20;
      assert.ok(perform(state,'gem-socket',
        {slot:'weapon',index,id:instance.id}).ok);
    }
    state.running=true;
    state.playerHp=getStats(state).maxHp;
    state.mana=getStats(state).manaCap;
    advanceGame(state,.25);
    Object.assign(state.enemy,{hp:1e12,maxHp:1e12,damage:0,interval:10});
    state.mana=getStats(state).manaCap;
    return state;
  };
  const totemTotal=state=>state.deployments.instances
    .filter(d=>d.kind==='totem'&&d.status==='active')
    .reduce((sum,d)=>sum+d.count,0);
  const single=setup(['pob-decoy-totem']);
  advanceGame(single,30);
  assert.equal(totemTotal(single),1,'反复施放只保留 1 个原生图腾');
  const multiple=setup(['pob-decoy-totem','pob-support-multiple-totems']);
  advanceGame(multiple,30);
  assert.equal(totemTotal(multiple),3,'多重图腾单次放 2、上限基础 1+2=3');
});

function oldSaveWithInvalidAllocations(){
  const s=createGame('witch',323);
  s.level=60;
  s.currency.chaos=777;
  const inner=SOCKETS.find(x=>x.branch==='witch');
  assert.ok(perform(s,'allocate-path',{nodeId:inner.nodeId}).ok);
  // 一个有效专精，迁移后应保留。
  let validMastery=null;
  for(let i=0;i<40&&!validMastery;i++){
    const target=rankedTalentSearch('大天赋',s.allocated)
      .find(n=>n.cost>0&&!n.isJewelSocket);
    if(!target)break;
    assert.ok(perform(s,'allocate-path',{nodeId:target.id}).ok);
    const cluster=masteryClusters().find(c=>masteryUnlocked(s,c.group)
      &&c.mastery.effects.some(e=>e.stats)&&!s.masteries?.[c.group]);
    if(cluster){
      const effect=cluster.mastery.effects.find(e=>e.stats);
      assert.ok(perform(s,'mastery',
        {group:cluster.group,effect:effect.effect}).ok);
      validMastery={group:String(cluster.group),effect:effect.effect};
    }
  }
  assert.ok(validMastery,'应能选到一个有效专精');
  const raw=JSON.parse(serializeGame(s));
  delete raw.passiveTreeVersion; // 旧版本存档
  const disconnected=TREE_NODES.find(n=>n.kind==='notable'
    &&!n.isJewelSocket&&!raw.allocated.includes(n.id)
    &&!n.connections.some(id=>raw.allocated.includes(id)));
  raw.allocated.push('pob-999999',CLASS_START_NODES.shadow,disconnected.id);
  raw.ascendancy='elementalist';
  raw.ascAllocated=[999999];
  const invalidCluster=masteryClusters()
    .find(c=>String(c.group)!==validMastery.group
      &&!masteryUnlocked(raw,c.group)
      &&c.mastery.effects.some(e=>e.stats));
  raw.masteries={...raw.masteries,999999:12345,
    [invalidCluster.group]:
      invalidCluster.mastery.effects.find(e=>e.stats).effect};
  raw.jewelBag=[clusterJewel('inner-cluster')];
  raw.jewels={witch:'inner-cluster'};
  raw.clusterAlloc={witch:[0]};
  return {raw,validMastery,disconnectedId:disconnected.id};
}

test('存档迁移：失效节点/升华/专精退点，内圈星团取下，幂等',()=>{
  const {raw,validMastery,disconnectedId}=oldSaveWithInvalidAllocations();
  const restored=deserializeGame(JSON.stringify(raw));
  const notice=restored.treeMigration319;
  assert.ok(notice,'存档里留迁移提示标记供 UI 显示');
  assert.equal(notice.acknowledged,false);
  assert.match(notice.message,/天赋树已回退 3\.19/);
  // 未知节点 + 他职业起点 + 断连节点 + 星团 1 点 + 失效专精 2 项。
  assert.equal(notice.refundedPassivePoints,6);
  assert.equal(notice.refundedAscendancyPoints,1);
  assert.equal(notice.clearedMasteries,2);
  assert.equal(notice.unsocketedClusterJewels,1);
  assert.ok(!restored.allocated.includes('pob-999999'));
  assert.ok(!restored.allocated.includes(CLASS_START_NODES.shadow));
  assert.ok(!restored.allocated.includes(disconnectedId));
  assert.deepEqual(restored.ascAllocated,[]);
  assert.deepEqual(restored.masteries,
    {[validMastery.group]:validMastery.effect},'有效专精保留');
  assert.deepEqual(restored.jewels,{},'内圈星团已取下');
  assert.ok(restored.jewelBag.some(j=>j.id==='inner-cluster'),
    '星团珠宝本体不丢，回到仓库');
  assert.equal(restored.currency.chaos,777,'其他存档数据不丢');
  // 幂等：再读档不重复退点，提示不叠加。
  const again=deserializeGame(serializeGame(restored));
  assert.deepEqual(again.allocated,restored.allocated);
  assert.deepEqual(again.treeMigration319,notice);
  assert.equal(passivePoints(again),passivePoints(restored));
  assert.equal(migrateTree319(again),null);
  assert.deepEqual(again.treeMigration319,notice);
});

test('当前版本存档的失效分配仍严格拒绝，不靠迁移放行',()=>{
  const {raw}=oldSaveWithInvalidAllocations();
  const current=deserializeGame(JSON.stringify(raw));
  const forged=JSON.parse(serializeGame(current));
  forged.allocated.push('pob-999999');
  assert.throws(()=>deserializeGame(JSON.stringify(forged)),/天赋数据无效/);
  const forgedAsc=JSON.parse(serializeGame(current));
  forgedAsc.ascAllocated=[999999];
  assert.throws(()=>deserializeGame(JSON.stringify(forgedAsc)),/升华/);
});

test('限定范围词条已定版折入怪群倍率，标注去掉未拍板',()=>{
  const effect=passiveLineEffect(
    '10% increased Area of Effect of Hex Skills');
  assert.ok(effect);
  assert.deepEqual(effect.stats,{hexAreaPct:.1});
  assert.doesNotMatch(JSON.stringify(effect),/折算系数未拍板|暂无实际效果/);
});
