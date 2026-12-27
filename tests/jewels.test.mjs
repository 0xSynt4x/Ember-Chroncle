import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,perform,getStats,serializeGame,deserializeGame,passivePoints} from '../src/core/engine.mjs';
import {SOCKETS,rollJewel,jewelStats,validateJewels} from '../src/game/jewels.mjs';
import {NORMAL_JEWEL_MODS,ABYSS_JEWEL_MODS} from '../src/data/pob-jewel-data.mjs';

const rngFrom=seed=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
test('珠宝词缀池来自 PoB 且掷值在范围内',()=>{
  assert.ok(NORMAL_JEWEL_MODS.length>=50);
  assert.ok(ABYSS_JEWEL_MODS.length>=20);
  const rng=rngFrom(42);
  for(let i=0;i<200;i++){
    const jewel=rollJewel(rng,{kind:i%2?'abyss':'normal',level:85});
    const prefixes=jewel.affixes.filter(a=>a.side==='prefixes').length;
    const suffixes=jewel.affixes.filter(a=>a.side==='suffixes').length;
    assert.ok(prefixes<=(jewel.rarity==='rare'?2:1));
    assert.ok(suffixes<=(jewel.rarity==='rare'?2:1));
    assert.doesNotThrow(()=>validateJewels({allocated:[],jewelBag:[jewel],jewels:{},clusterAlloc:{}}));
  }
});
test('珠宝镶入已点插槽后真生效，取下失效',()=>{
  const s=createGame('witch',11);
  s.level=40;
  const socket=SOCKETS.find(x=>x.branch==='witch');
  assert.equal(perform(s,'jewel',{branch:'witch',id:'x'}).ok,false,'插槽未点亮');
  assert.ok(perform(s,'allocate-path',{nodeId:socket.nodeId}).ok);
  const jewel={id:'j1',kind:'normal',base:'cobalt',level:50,rarity:'magic',
    affixes:[{id:'PercentIncreasedLifeJewel',side:'prefixes',values:[7]}],name:'测试珠宝'};
  s.jewelBag=[jewel];
  const before=getStats(s).maxHp;
  assert.ok(perform(s,'jewel',{branch:'witch',id:'j1'}).ok);
  assert.ok(getStats(s).maxHp>before,'7% 最大生命生效');
  assert.ok(Math.abs(jewelStats(s).hpPct-.07)<1e-9);
  assert.ok(perform(s,'jewel',{branch:'witch',id:null}).ok);
  assert.equal(getStats(s).maxHp,before);
  assert.doesNotThrow(()=>deserializeGame(serializeGame(s)));
});
test('通货制作重铸珠宝词缀',()=>{
  const s=createGame('witch',13);
  s.jewelBag=[rollJewel(rngFrom(9),{kind:'normal',level:60,rarity:'magic',id:'j2'})];
  assert.equal(perform(s,'jewel-craft',{id:'j2',currency:'alteration'}).ok,false,'无改造石');
  s.currency.alteration=1;
  assert.ok(perform(s,'jewel-craft',{id:'j2',currency:'alteration'}).ok);
  assert.equal(s.currency.alteration,0);
  assert.equal(s.jewelBag[0].rarity,'magic');
  assert.doesNotThrow(()=>deserializeGame(serializeGame(s)));
});
test('星团珠宝节点花天赋点并生效',()=>{
  const s=createGame('witch',15);
  s.level=60;
  const socket=SOCKETS.find(x=>x.region==='witch'&&x.acceptsClusterJewel);
  assert.ok(perform(s,'allocate-path',{nodeId:socket.nodeId}).ok);
  const cluster={id:'c1',kind:'cluster',size:'small',nodes:3,sockets:0,enchant:'affliction_maximum_life',level:60,rarity:'rare',affixes:[],name:'小型星团珠宝'};
  s.jewelBag=[cluster];
  assert.ok(perform(s,'jewel',{branch:socket.branch,id:'c1'}).ok);
  const points=passivePoints(s),before=getStats(s).maxHp;
  assert.equal(perform(s,'cluster',{branch:socket.branch,index:1}).ok,false,'须先点入口节点');
  assert.ok(perform(s,'cluster',{branch:socket.branch,index:0}).ok);
  assert.equal(passivePoints(s),points-1);
  assert.ok(getStats(s).maxHp>before,'生命小点 4% 生效');
  assert.equal(perform(s,'cluster',{branch:socket.branch,index:0}).ok,true,'尾节点可返还');
  assert.equal(passivePoints(s),points);
  assert.ok(perform(s,'cluster',{branch:socket.branch,index:0}).ok);
  assert.doesNotThrow(()=>deserializeGame(serializeGame(s)));
  const forged=structuredClone(s);
  forged.clusterAlloc={[socket.branch]:[2]};
  assert.throws(()=>deserializeGame(serializeGame(forged)),/星团天赋数据无效/);
});
