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

test('shop page tabs switch shelf and exchange, crafting-style tabs',()=>{
  const s=createGame('ranger',19);
  const shelf=shopPageView(s,{tab:'gems',
    filters:{attr:'all',kind:'all',query:''}});
  assert.match(shelf,/技能购买/);assert.match(shelf,/商人兑换/);
  assert.match(shelf,/craft-panel-tab/);
  const exchange=shopPageView(s,{tab:'exchange',
    filters:{attr:'all',kind:'all',query:''}});
  assert.match(exchange,/织命者/);
  assert.match(exchange,/传奇戒指 <b>0\/60<\/b>/);
  assert.ok(vendorRecipeStatus(s).length>=80);
});
