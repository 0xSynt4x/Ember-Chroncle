import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,generateItem,perform} from '../src/core/engine.mjs';
import {VENDOR_RECIPES,vendorRecipeStatus} from '../src/items/vendor-recipes.mjs';
import {shopPageView} from '../src/ui/shop-view.mjs';

test('merchant exchange catalog covers official groups incl 60 unique rings',()=>{
  assert.ok(VENDOR_RECIPES.length>=80);
  const groups=new Set(VENDOR_RECIPES.map(r=>r.group));
  for(const g of ['通货兑换','孔位与品质','稀有组合','基础物品','工艺词缀',
    '药剂','传奇制作','宝石与地图'])assert.ok(groups.has(g),g);
  const lore=VENDOR_RECIPES.find(r=>r.id==='unique-loreweave');
  assert.equal(lore.inputs[0].need,60);
});

test('60 unique rings exchange into Loreweave, locked rings never consumed',()=>{
  const s=createGame('ranger',11);
  for(let i=0;i<60;i++)s.inventory.push({id:'ring'+i,name:'传奇戒指',
    baseName:'珊瑚戒指',slot:'ring1',level:70,rarity:'unique',
    uniqueId:'pob/unique/ring/X'+i,prefixes:[],suffixes:[],quality:0});
  s.inventory.push({id:'locked',name:'锁定戒指',baseName:'珊瑚戒指',
    slot:'ring1',level:70,rarity:'unique',protected:true,
    uniqueId:'pob/unique/ring/Locked',prefixes:[],suffixes:[],quality:0});
  const result=perform(s,'shop-exchange',{id:'unique-loreweave'});
  assert.ok(result.ok,result.message);
  assert.equal(s.inventory.length,2);
  assert.ok(s.inventory.some(i=>i.id==='locked'));
  assert.ok(s.inventory.some(i=>i.uniqueId==='pob/unique/body/Loreweave'));
});

test('currency exchange and rare set execute for real',()=>{
  const s=createGame('ranger',13);
  s.currency.regret=1;
  assert.ok(perform(s,'shop-exchange',{id:'cur-alchemy'}).ok);
  assert.equal(s.currency.alchemy,1);
  for(const slot of ['helmet','body','gloves','boots','belt','amulet',
      'ring1','ring2'])
    s.inventory.push(generateItem(s,65,'rare',slot));
  const weapon=generateItem(s,65,'rare','weapon','bow');
  s.inventory.push(weapon);
  const before=s.currency.chaos||0;
  const result=perform(s,'shop-exchange',{id:'rare-set'});
  assert.ok(result.ok,result.message);
  assert.ok((s.currency.chaos||0)>before);
});

test('insufficient materials consume nothing',()=>{
  const s=createGame('ranger',17);
  const result=perform(s,'shop-exchange',{id:'unique-loreweave'});
  assert.equal(result.ok,false);
  assert.match(result.message,/材料不足/);
});

test('shop page tabs: active/support buy, sell window, recipe guide',()=>{
  const s=createGame('ranger',19);
  const filters={attr:'all',query:''};
  const active=shopPageView(s,{tab:'active',filters});
  for(const label of ['主动技能','辅助技能','出售','配方说明'])
    assert.match(active,new RegExp(label));
  assert.match(active,/craft-panel-tab/);
  const guide=shopPageView(s,{tab:'guide',filters});
  assert.match(guide,/织命者/);
  assert.match(guide,/<b>60<\/b>/,'60 传奇戒指图标牌');
  assert.doesNotMatch(guide,/shop-recipe-name/,'配方说明只图标悬浮');
  assert.match(guide,/data-tip="[^"]*传奇戒指/,'悬浮说明材料');
  const sell=shopPageView(s,{tab:'sell',filters});
  assert.match(sell,/商人出价/);assert.match(sell,/接受/);assert.match(sell,/取消/);assert.doesNotMatch(sell,/✅|❌/);
  assert.ok(vendorRecipeStatus(s).length>=80);
});

test('sell window auto-matches 60 unique rings, rest pays vendor value',()=>{
  const s=createGame('ranger',23);
  for(let i=0;i<60;i++)s.inventory.push({id:'ring'+i,name:'传奇戒指',
    baseName:'珊瑚戒指',slot:'ring1',level:70,rarity:'unique',
    uniqueId:'pob/unique/ring/X'+i,prefixes:[],suffixes:[],quality:0});
  const extra={id:'extra',name:'普通头盔',baseName:'铁盔',slot:'helmet',
    level:10,rarity:'normal',prefixes:[],suffixes:[],quality:0};
  s.inventory.push(extra);
  const before=s.currency['transmute-shard']||0;
  const result=perform(s,'shop-sell-staged',
    {itemIds:s.inventory.map(i=>i.id),flaskIds:[]});
  assert.ok(result.ok,result.message);
  assert.ok(s.inventory.some(i=>i.uniqueId==='pob/unique/body/Loreweave'),
    '织命者入行囊');
  assert.ok(!s.inventory.some(i=>i.id==='extra'),'其余物品已出售');
  assert.ok((s.currency['transmute-shard']||0)>before,'其余按商人价入账');
});

test('sell window rejects locked pieces and empty window, eats nothing',()=>{
  const s=createGame('ranger',29);
  const locked={id:'locked',name:'锁定戒指',baseName:'珊瑚戒指',
    slot:'ring1',level:70,rarity:'unique',protected:true,
    uniqueId:'pob/unique/ring/Locked',prefixes:[],suffixes:[],quality:0};
  s.inventory.push(locked);
  assert.equal(perform(s,'shop-sell-staged',
    {itemIds:['locked'],flaskIds:[]}).ok,false);
  assert.ok(s.inventory.some(i=>i.id==='locked'));
  assert.equal(perform(s,'shop-sell-staged',
    {itemIds:[],flaskIds:[]}).ok,false);
});

test('sell window same-name rares match, unmatched rares not eaten',()=>{
  const s=createGame('ranger',31);
  const rare=(id,name)=>({id,name,baseName:'铁盔',slot:'helmet',level:70,
    rarity:'rare',prefixes:[{stat:'x',tier:3}],suffixes:[],quality:0});
  s.inventory.push(rare('a','同名盔'),rare('b','同名盔'),rare('c','同名盔'),
    rare('d','另一盔'));
  const alchemy=s.currency.alchemy||0;
  const result=perform(s,'shop-sell-staged',
    {itemIds:['a','b','c'],flaskIds:[]});
  assert.ok(result.ok,result.message);
  assert.equal(s.currency.alchemy,alchemy+1,'同名三件换点金石');
  assert.ok(s.inventory.some(i=>i.id==='d'),'未放入的物品不动');
});

test('sell window figure 1: merchant offer above your offer, accept left cancel right',()=>{
  const s=createGame('ranger',37);
  const item={id:'staged1',name:'普通头盔',baseName:'铁盔',slot:'helmet',
    level:10,rarity:'normal',prefixes:[],suffixes:[],quality:0};
  s.inventory.push(item);
  const sell=shopPageView(s,{tab:'sell',filters:{attr:'all',query:''},
    stagedItemIds:['staged1'],leftHtml:'<div>LEFT-DOLL-BAG</div>'});
  assert.ok(sell.indexOf('LEFT-DOLL-BAG')<sell.indexOf('商人出价'),
    '纸娃娃行囊在左');
  assert.ok(sell.indexOf('商人出价')<sell.indexOf('你的出价'),
    '上商人出价下你的出价');
  assert.ok(sell.indexOf('shop-accept')<sell.indexOf('shop-cancel'),
    '接受左取消右');
  assert.match(sell,/接受/);assert.match(sell,/取消/);
  assert.match(sell,/shop-offer-grid/);assert.match(sell,/shop-your-grid/);
  assert.doesNotMatch(sell,/shop-bag-window/,'出售窗不再自带行囊格阵');
});
