import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,generateItem,perform} from '../src/core/engine.mjs';
import {VENDOR_RECIPES,vendorRecipeStatus,stagedOffer,uniqueResultIcon}
  from '../src/items/vendor-recipes.mjs';
import {shopPageView} from '../src/ui/shop-view.mjs';

test('merchant exchange catalog covers official groups incl 60 unique rings',()=>{
  assert.ok(VENDOR_RECIPES.length>=80);
  const groups=new Set(VENDOR_RECIPES.map(r=>r.group));
  for(const g of ['通货兑换','孔位与品质','稀有组合','基础物品','工艺词缀',
    '药剂','传奇制作','宝石与地图'])assert.ok(groups.has(g),g);
  const lore=VENDOR_RECIPES.find(r=>r.id==='unique-loreweave');
  assert.equal(lore.inputs[0].need,60);
  // 双手传奇结果占格原版 2x4：真实基底路径（王者之刃双手斧、
  // 黄昏之辉长杖）与 staff 回退表同口径。
  assert.deepEqual(
    (({w,h})=>({w,h}))(uniqueResultIcon('pob/unique/axe/Kingmaker')),
    {w:2,h:4});
  assert.deepEqual(
    (({w,h})=>({w,h}))(uniqueResultIcon('pob/unique/staff/Duskdawn')),
    {w:2,h:4});
  assert.deepEqual(
    (({w,h})=>({w,h}))(uniqueResultIcon('pob/unique/staff/Unknown')),
    {w:2,h:4});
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

test('配方说明与出售窗匹配同一组品质装备，不误耗先出现的其他件',()=>{
  const s=createGame('ranger',319);
  const extra=generateItem(s,70,'normal','helmet');extra.quality=1;
  const ready=generateItem(s,70,'normal','body');ready.quality=20;
  s.inventory=[extra];s.stash=[ready];
  assert.equal(vendorRecipeStatus(s).find(r=>r.id==='qual-armour').ready,true);
  const before=s.currency.armourer||0;
  const result=perform(s,'shop-exchange',{id:'qual-armour'});
  assert.ok(result.ok,result.message);
  assert.equal(s.currency.armourer,before+1);
  assert.deepEqual(s.inventory,[extra]);
  assert.equal(s.stash.length,0);
});

test('同名配方组合不足时预览不可兑换，执行不消耗装备与钱包',()=>{
  const s=createGame('ranger',320);
  const a=generateItem(s,70,'rare','helmet');a.name='甲';
  const b=generateItem(s,70,'rare','body');b.name='乙';
  s.inventory=[a,b];
  const before=structuredClone({inventory:s.inventory,stash:s.stash,currency:s.currency});
  assert.equal(vendorRecipeStatus(s).find(r=>r.id==='same-name-2').ready,false);
  assert.equal(perform(s,'shop-exchange',{id:'same-name-2'}).ok,false);
  assert.deepEqual({inventory:s.inventory,stash:s.stash,currency:s.currency},before);
});

test('说明页兑换只消耗完整同名组合，其余装备保留原位',()=>{
  const s=createGame('ranger',321);
  const extra=generateItem(s,70,'rare','helmet');extra.name='其他';
  const a=generateItem(s,70,'rare','boots');a.name='同名';
  const b=generateItem(s,70,'rare','body');b.name='同名';
  s.inventory=[extra,a];s.stash=[b];
  const before=s.currency.chance||0;
  const result=perform(s,'shop-exchange',{id:'same-name-2'});
  assert.ok(result.ok,result.message);
  assert.equal(s.currency.chance,before+1);
  assert.deepEqual(s.inventory,[extra]);
  assert.equal(s.stash.length,0);
});

test('出售窗重复投入同一实物时拒绝成交',()=>{
  const s=createGame('ranger',322);
  const item=generateItem(s,70,'normal','helmet');s.inventory=[item];
  const before=structuredClone(s.currency);
  const result=perform(s,'shop-sell-staged',{itemIds:[item.id,item.id],flaskIds:[]});
  assert.equal(result.ok,false);
  assert.deepEqual(s.inventory,[item]);
  assert.deepEqual(s.currency,before);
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

test('sell offer adapts per recipe category without duplicate currency cells',()=>{
  const s=createGame('ranger',41);
  const item=(id,slot,extra={})=>({id,name:id,baseName:'铁盔',slot,
    level:70,rarity:'rare',prefixes:[],suffixes:[],quality:0,...extra});
  const flask=(id,baseId,extra={})=>({id,name:baseId,baseId,level:70,
    rarity:'normal',affixes:[],quality:0,...extra});
  const offerHtml=(items,flasks=[])=>{
    s.inventory=items;s.flaskBag=flasks;
    const html=shopPageView(s,{tab:'sell',filters:{attr:'all',query:''},
      stagedItemIds:items.map(i=>i.id),
      stagedFlaskIds:flasks.map(f=>f.id)});
    return html.match(/<div class="shop-offer-grid"[^>]*>(.*?)<\/div>\s*<h3/s)[1];
  };
  // Currency result: exactly one total-gains cell, no recipe duplicate.
  const same=[0,1,2].map(i=>item('same'+i,'helmet',{name:'同名盔'}));
  assert.deepEqual(stagedOffer(same,[]).matches.map(m=>m.recipe.id),
    ['same-name-3']);
  assert.equal((offerHtml(same).match(/data-currency-tooltip="alchemy"/g)||[])
    .length,1,'点金石只显示一格');
  assert.doesNotMatch(offerHtml(same),/data-offer-recipe="same-name-3"/);
  // Item result: real icon at real footprint (body 2x3, flask 1x2).
  const five=Array.from({length:5},(_,i)=>
    item('five'+i,'body',{baseId:'pob/body/Zodiac Leather',
      baseName:'星辰皮甲',name:'稀有星辰皮甲'+i}));
  assert.deepEqual(stagedOffer(five,[]).matches.map(m=>m.recipe.id),
    ['five-to-one-rare'],'五换一优先于同名组合');
  assert.match(offerHtml(five),
    /data-offer-recipe="five-to-one-rare"[^>]*grid-column:span 2;grid-row:span 3[^>]*><img/);
  const lore=Array.from({length:60},(_,i)=>item('ring'+i,'ring1',
    {rarity:'unique',uniqueId:'pob/unique/ring/X'+i}));
  assert.match(offerHtml(lore),
    /data-offer-recipe="unique-loreweave"[^>]*grid-column:span 2;grid-row:span 3[^>]*><img/,
    '织命者胸甲占 2x3');
  const flaskUp=[0,1,2].map(i=>flask('fu'+i,'life-small'));
  assert.deepEqual(stagedOffer([],flaskUp).matches.map(m=>m.recipe.id),
    ['flask-up-life']);
  assert.match(offerHtml([],flaskUp),
    /data-offer-recipe="flask-up-life"[^>]*grid-column:span 1;grid-row:span 2[^>]*><img/,
    '升阶药剂占 1x2');
  // Basic item result: prismatic ring icon in one cell.
  const prismatic=[0,1,2].map(i=>item('prism'+i,'ring1',
    {baseId:'Metadata/Items/Rings/Ring12',baseName:'双玉戒指',
     rarity:'normal',implicits:[{stat:'res'+i}]}));
  assert.deepEqual(stagedOffer(prismatic,[]).matches.map(m=>m.recipe.id),
    ['ring-prismatic']);
  assert.match(offerHtml(prismatic),
    /data-offer-recipe="ring-prismatic"[^>]*grid-column:span 1;grid-row:span 1[^>]*><img/);
  // Quality total across pieces matches in the sell window and pays.
  const quality=[0,1,2,3].map(i=>
    item('qual'+i,'body',{rarity:'normal',quality:10}));
  assert.deepEqual(stagedOffer(quality,[]).matches.map(m=>m.recipe.id),
    ['qual-armour']);
  assert.deepEqual(stagedOffer(quality,[]).gains,{armourer:1});
  s.inventory=quality;
  const armourer=s.currency.armourer||0;
  assert.ok(perform(s,'shop-sell-staged',
    {itemIds:quality.map(i=>i.id),flaskIds:[]}).ok);
  assert.equal(s.currency.armourer,armourer+1);
  assert.equal(s.inventory.length,0);
  const qualityFlasks=[0,1].map(i=>
    flask('qflask'+i,'life-medium',{rarity:'magic',quality:20}));
  assert.deepEqual(stagedOffer([],qualityFlasks).gains,{bauble:1});
  // Rare set dynamic orb adapts to lowest item level.
  const set=['helmet','body','gloves','boots','belt','amulet','ring1','ring2']
    .map((slot,i)=>item('set'+i,slot,{level:68,baseName:'基底'+i}));
  set.push(item('setbow','weapon',
    {level:68,weaponType:'bow',baseName:'长弓'}));
  assert.deepEqual(stagedOffer(set,[]).matches.map(m=>m.recipe.id),
    ['rare-set']);
  assert.deepEqual(stagedOffer(set,[]).gains,{chaos:1});
  // Socket recipes adapt through total gains cells.
  const sixLink=item('sixlink','body',{sockets:{
    colors:['红','绿','蓝','红','绿','蓝'],
    gemIds:Array(6).fill(null),linkGroups:[[0,1,2,3,4,5]]}});
  assert.equal(stagedOffer([sixLink],[]).gains.fusing,20);
  assert.match(offerHtml([sixLink]),/data-currency-tooltip="fusing"[^>]*><img[^>]*><b>20<\/b>/);
  // Every catalog recipe carries a result icon descriptor for the guide.
  for(const recipe of VENDOR_RECIPES)
    assert.ok(recipe.resultIcons?.length,recipe.id);
});
