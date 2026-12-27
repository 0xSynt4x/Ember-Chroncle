import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,perform,getStats,serializeGame,deserializeGame,passivePoints} from '../src/core/engine.mjs';
import {SOCKETS,rollJewel,rollClusterJewel,jewelStats,validateJewels,
  clusterNodeList,clusterNotables,jewelLines} from '../src/game/jewels.mjs';
import {CLUSTER_SIZES,CLUSTER_NOTABLES,CLUSTER_KEYSTONES,CLUSTER_MODS}
  from '../src/data/cluster-jewel-data.mjs';

const rngFrom=seed=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};

test('星团数据全量：附魔/大点/基石/词缀池来自 PoB',()=>{
  assert.equal(CLUSTER_SIZES.large.enchants.length,17);
  assert.equal(CLUSTER_SIZES.medium.enchants.length,21);
  assert.equal(CLUSTER_SIZES.small.enchants.length,17);
  assert.equal(Object.keys(CLUSTER_NOTABLES).length,299);
  assert.equal(Object.keys(CLUSTER_KEYSTONES).length,8);
  assert.equal(CLUSTER_MODS.length,555);
});

test('星团生成：尺寸/节点/插槽/词缀侧与物等合法',()=>{
  const rng=rngFrom(7);
  const seen={large:0,medium:0,small:0};
  for(let i=0;i<600;i++){
    const jewel=rollClusterJewel(rng,{level:85});
    seen[jewel.size]++;
    const spec=CLUSTER_SIZES[jewel.size];
    assert.ok(jewel.nodes>=spec.minNodes&&jewel.nodes<=spec.maxNodes);
    assert.ok(jewel.sockets<=(jewel.size==='large'?2:jewel.size==='medium'?1:0));
    assert.equal(clusterNodeList(jewel).length,jewel.nodes);
    const prefixes=jewel.affixes.filter(a=>a.side==='prefixes').length;
    const suffixes=jewel.affixes.filter(a=>a.side==='suffixes').length;
    assert.ok(prefixes<=(jewel.rarity==='rare'?2:1));
    assert.ok(suffixes<=(jewel.rarity==='rare'?2:1));
    assert.doesNotThrow(()=>validateJewels(
      {allocated:[],jewelBag:[jewel],jewels:{},clusterAlloc:{}}));
  }
  assert.ok(seen.large>100&&seen.medium>100&&seen.small>100);
});

test('大点按附魔标签出：物理大星团的大点来自物理池',()=>{
  const rng=rngFrom(99);
  let notables=0;
  for(let i=0;i<200;i++){
    const jewel=rollClusterJewel(rng,{level:85,size:'large',
      enchant:'affliction_physical_damage',rarity:'rare'});
    for(const notable of clusterNotables(jewel)){
      notables++;
      assert.ok(CLUSTER_NOTABLES[notable.name],notable.name);
    }
  }
  assert.ok(notables>50,'稀有大星团应常出大点');
});

const OUTER=SOCKETS.find(x=>x.region==='witch'&&x.acceptsClusterJewel).branch;
function socketedGame(){
  const s=createGame('witch',21);
  s.level=80;
  const socket=SOCKETS.find(x=>x.branch===OUTER);
  assert.ok(perform(s,'allocate-path',{nodeId:socket.nodeId}).ok);
  return s;
}

test('嵌套插槽：大星团插槽镶中星团，中星团插槽镶小星团并生效',()=>{
  const s=socketedGame();
  const large={id:'L',kind:'cluster',size:'large',nodes:8,sockets:2,
    enchant:'affliction_spell_damage',level:80,rarity:'rare',affixes:[],
    name:'大型星团珠宝'};
  const medium={id:'M',kind:'cluster',size:'medium',nodes:4,sockets:1,
    enchant:'affliction_area_damage',level:80,rarity:'rare',affixes:[],
    name:'中型星团珠宝'};
  const small={id:'S',kind:'cluster',size:'small',nodes:3,sockets:0,
    enchant:'affliction_maximum_life',level:80,rarity:'rare',affixes:[],
    name:'小型星团珠宝'};
  s.jewelBag=[large,medium,small];
  assert.ok(perform(s,'jewel',{branch:OUTER,id:'L'}).ok);
  // 大星团不能镶进自己的插槽（尺寸限制在镶嵌时校验）
  const largeNodes=clusterNodeList(large);
  const socketNode=largeNodes.find(n=>n.kind==='socket');
  // 沿环点到插槽节点
  const path=[0];
  while(path.at(-1)!==socketNode.index){
    const next=largeNodes.find(n=>n.index===path.at(-1)).links
      .find(link=>!path.includes(link));
    path.push(next);
  }
  for(const index of path)
    assert.ok(perform(s,'cluster',{branch:OUTER,index}).ok,`点亮 ${index}`);
  const nestedKey=`${OUTER}/${socketNode.index}`;
  assert.ok(perform(s,'jewel',{branch:nestedKey,id:'M'}).ok,'中星团镶入大星团插槽');
  const mediumNodes=clusterNodeList(medium);
  const mediumSocket=mediumNodes.find(n=>n.kind==='socket');
  const mediumPath=[0];
  while(mediumPath.at(-1)!==mediumSocket.index){
    const next=mediumNodes.find(n=>n.index===mediumPath.at(-1)).links
      .find(link=>!mediumPath.includes(link));
    mediumPath.push(next);
  }
  for(const index of mediumPath)
    assert.ok(perform(s,'cluster',{branch:nestedKey,index}).ok);
  const smallKey=`${nestedKey}/${mediumSocket.index}`;
  assert.ok(perform(s,'jewel',{branch:smallKey,id:'S'}).ok,'小星团镶入中星团插槽');
  const before=getStats(s).maxHp;
  assert.ok(perform(s,'cluster',{branch:smallKey,index:0}).ok);
  assert.ok(getStats(s).maxHp>before,'嵌套小星团生命小点生效');
  assert.doesNotThrow(()=>deserializeGame(serializeGame(s)));
  // 取下大星团级联清空嵌套
  assert.ok(perform(s,'jewel',{branch:OUTER,id:null}).ok);
  assert.deepEqual(s.jewels,{});
  assert.equal(getStats(s).maxHp,before);
});

test('星团洗练：改造/混沌/增幅/富豪/剥离/重铸/神圣/瓦尔',()=>{
  const s=socketedGame();
  const jewel=rollClusterJewel(rngFrom(3),{level:85,size:'large',rarity:'magic'});
  jewel.id='cj';
  s.jewelBag=[jewel];
  for(const c of ['alteration','augment','regal','exalt','annul','chaos',
    'divine','scour','transmute','alchemy','vaal'])s.currency[c]=2;
  assert.ok(perform(s,'jewel-craft',{id:'cj',currency:'alteration'}).ok);
  assert.equal(jewel.rarity,'magic');
  assert.ok(perform(s,'jewel-craft',{id:'cj',currency:'regal'}).ok);
  assert.equal(jewel.rarity,'rare');
  assert.ok(perform(s,'jewel-craft',{id:'cj',currency:'chaos'}).ok);
  assert.ok(perform(s,'jewel-craft',{id:'cj',currency:'divine'}).ok);
  assert.ok(perform(s,'jewel-craft',{id:'cj',currency:'annul'}).ok);
  assert.ok(perform(s,'jewel-craft',{id:'cj',currency:'scour'}).ok);
  assert.equal(jewel.rarity,'normal');
  assert.equal(jewel.affixes.length,0);
  assert.ok(perform(s,'jewel-craft',{id:'cj',currency:'alchemy'}).ok);
  assert.equal(jewel.rarity,'rare');
  assert.ok(perform(s,'jewel-craft',{id:'cj',currency:'vaal'}).ok);
  assert.equal(jewel.corrupted,true);
  assert.equal(perform(s,'jewel-craft',{id:'cj',currency:'chaos'}).ok,false,'腐化后不能制作');
  assert.doesNotThrow(()=>deserializeGame(serializeGame(s)));
});

test('基石小星团与传奇星团生成合法',()=>{
  const rng=rngFrom(1234);
  let keystones=0,uniques=0;
  for(let i=0;i<400;i++){
    const jewel=rollJewel(rng,{kind:'cluster',level:85});
    if(jewel.enchant==='nothingness'&&jewel.rarity!=='unique')keystones++;
    if(jewel.rarity==='unique'){
      uniques++;
      assert.ok(['voices','megalomaniac','calamitous-visions','the-front-line',
        'the-interrogation','kitavas-teachings','natural-affinity',
        'one-with-nothing','the-siege'].includes(jewel.unique));
      if(jewel.unique==='voices')assert.equal(jewel.sockets,3);
      if(jewel.unique==='megalomaniac')
        assert.equal(clusterNotables(jewel).length,3);
    }
    assert.doesNotThrow(()=>validateJewels(
      {allocated:[],jewelBag:[jewel],jewels:{},clusterAlloc:{}}));
  }
  assert.ok(keystones>0,'基石小星团应能掉落');
  assert.ok(uniques>0,'传奇星团应能掉落');
});

test('星团节点连接规则：入口外不可跳点，返还不许断链',()=>{
  const s=socketedGame();
  const jewel={id:'c9',kind:'cluster',size:'large',nodes:8,sockets:0,
    enchant:'affliction_spell_damage',level:80,rarity:'rare',affixes:[],
    name:'大型星团珠宝'};
  s.jewelBag=[jewel];
  assert.ok(perform(s,'jewel',{branch:OUTER,id:'c9'}).ok);
  const nodes=clusterNodeList(jewel);
  const far=nodes.at(-1);
  assert.equal(perform(s,'cluster',{branch:OUTER,index:far.index}).ok,false,
    '未连通入口不可点');
  assert.ok(perform(s,'cluster',{branch:OUTER,index:0}).ok);
  const next=nodes.find(n=>n.index===0).links[0];
  assert.ok(perform(s,'cluster',{branch:OUTER,index:next}).ok);
  assert.equal(perform(s,'cluster',{branch:OUTER,index:0}).ok,false,
    '返还入口会断链');
  assert.ok(jewelLines(jewel).length>=2);
  assert.ok(passivePoints(s)>=0);
});
