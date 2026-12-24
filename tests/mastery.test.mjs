import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,perform,getStats,serializeGame,deserializeGame,passivePoints,generateItem} from '../src/core/engine.mjs';
import {schools,choice,unlocked} from '../src/core/mastery.mjs';
import {bagItems,comparison} from '../src/items/wardrobe.mjs';
import {makePobMod} from '../src/items/pob-mods.mjs';
import {TREE_NODES,talentRoad,rankedTalentSearch,shortestTalentRoute} from '../src/core/talent-tree.mjs';
import {coreGlyph} from '../src/items/core-glyph.mjs';

test('每条道路都可绘制，机制核心有不同印记',()=>{
  const nodes=new Map(TREE_NODES.map(n=>[n.id,n]));
  for(const node of TREE_NODES)for(const id of node.connections){
    assert.doesNotMatch(talentRoad(node,nodes.get(id)),/NaN|undefined|Infinity/,`${node.id} → ${id}`);
  }
  const active=TREE_NODES.filter(n=>n.effect);
  assert.ok(active.length>=28);
  assert.equal(new Set(active.map(n=>coreGlyph(n.effect))).size,active.length);
});

test('所有珠宝孔仅解锁镶嵌，专精须点亮本区大天赋',()=>{
  const sockets=TREE_NODES.filter(n=>n.isJewelSocket);
  assert.equal(sockets.length,21);
  for(const {id,branch} of sockets){
    assert.equal(unlocked({allocated:[id]},branch),false,id);
  }
  for(const branch of Object.keys(schools)){
    const s=createGame(branch,17);
    s.level=20;
    assert.ok(perform(s,'allocate-path',{nodeId:`${branch}-1-5`}).ok);
    assert.equal(perform(s,'mastery',{branch,name:schools[branch][1][0]}).ok,false);
    assert.throws(()=>deserializeGame(serializeGame({...s,masteries:{[branch]:schools[branch][1][0]}})),/专精/);
  }
});

function nearestNotable(s){
  const target=rankedTalentSearch('大天赋',s.allocated).find(n=>n.branch===s.classId&&n.cost>0);
  assert.ok(target&&!target.isJewelSocket,s.classId);
  return target.id;
}

for(const [branch,[title,...options]] of Object.entries(schools))test(`${title}：三选一、切换、退点和读档`,()=>{
  const s=createGame(branch,21);s.level=40;
  const pick=name=>perform(s,'mastery',{branch,name});
  assert.equal(pick(options[0][0]).ok,false);
  const nodeId=nearestNotable(s);
  assert.ok(perform(s,'allocate-path',{nodeId}).ok);
  const points=passivePoints(s),base=getStats(s);s.playerHp=base.maxHp*.4;
  assert.ok(pick(options[0][0]).ok);
  const snap=structuredClone(s);assert.equal(pick(options[1][0]).ok,false);assert.deepEqual(s,snap);
  s.currency.regret=3;
  for(const [idx,[name]] of options.entries()){
    if(idx)assert.ok(pick(name).ok);
    assert.equal(choice(s,branch)[0],name);assert.equal(passivePoints(s),points);
    assert.ok(Math.abs(s.playerHp/getStats(s).maxHp-.4)<1e-8);
    assert.deepEqual(getStats(deserializeGame(serializeGame(s))),getStats(s));
  }
  assert.equal(s.currency.regret,1);assert.ok(perform(s,'refund-node',{nodeId}).ok);
  assert.deepEqual(s.masteries,{});assert.doesNotThrow(()=>deserializeGame(serializeGame(s)));
});
test('新角色未选专精，拒绝伪造，双锚点退掉一个仍保留，全部返还清空',()=>{
  const s=createGame('witch',6);s.level=50;s.currency.regret=50;
  assert.equal(deserializeGame(serializeGame(s)).masteries,undefined);
  for(const masteries of [null,[],{witch:'咏唱'},{unknown:'未知'}])assert.throws(()=>deserializeGame(serializeGame({...s,masteries})),/专精/);
  const first=nearestNotable(s),route=shortestTalentRoute(s.allocated,s.classId,first);
  assert.ok(perform(s,'allocate-path',{nodeId:first}).ok);
  const second=nearestNotable(s);
  assert.ok(perform(s,'allocate-path',{nodeId:second}).ok);
  const base=getStats(s);assert.ok(perform(s,'mastery',{branch:'witch',name:'镜面'}).ok);
  assert.ok(getStats(s).barrierMax>base.barrierMax);
  assert.equal(perform(s,'refund-node',{nodeId:route.at(-2)}).ok,false,'不能断开大天赋支路');
  assert.ok(perform(s,'refund-node',{nodeId:second}).ok);assert.equal(s.masteries.witch,'镜面');
  assert.ok(perform(s,'refund').ok);assert.deepEqual(s.masteries,{});
});
test('阶级和词缀须匹配同一条；查阅实际部位可洗属性',()=>{
  const s=createGame('witch',47);s.level=100;const item=generateItem(s,85,'rare','helmet');s.inventory=[item];
  item.prefixes=[makePobMod(item,'IncreasedLife0',()=>0)];
  item.suffixes=[makePobMod(item,'FireResist8',()=>0)];
  const find=query=>bagItems(s,{slot:'all',rarity:'all',query,sort:'recent'}).length;
  assert.equal(find('t1 生命'),0);assert.equal(find('T10 生命'),1);assert.equal(find('T1 火焰抗性'),1);
  const {html}=comparison(s,item,null,String,()=> '');
  assert.match(html,/最高 T1/);assert.match(html,/Fecund/);assert.doesNotMatch(html,/LocalPhysicalDamage/);
});
