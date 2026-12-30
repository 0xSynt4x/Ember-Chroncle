import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,generateItem,perform} from '../src/core/engine.mjs';
import {shopCatalog,shopEntry,gemPrice,buyGem,sellPreview,ownedGemCount} from '../src/items/shop.mjs';
import {shopView} from '../src/ui/shop-view.mjs';
import {gemInventory} from '../src/skills/gem-instances.mjs';
import {vendorValue,gainsText} from '../src/items/vendor.mjs';

test('商店货架按需求等级/属性陈列，不卖异变/卓越/瓦尔石',()=>{
  const catalog=shopCatalog();
  assert.ok(catalog.length>200);
  for(let i=1;i<catalog.length;i++){
    assert.ok(catalog[i].unlockLevel>=catalog[i-1].unlockLevel,'按需求等级升序');
  }
  for(const entry of catalog){
    assert.doesNotMatch(entry.id,/-alt-[xy]$/);
    assert.ok(!entry.tags.includes('exceptional'),entry.id);
    assert.ok(!entry.tags.includes('瓦尔'),entry.id);
    assert.ok(['red','green','blue','none'].includes(entry.attribute.id));
    assert.ok(['skill','support'].includes(entry.kind));
  }
  assert.equal(shopEntry('pob-support-empower'),null,'卓越辅助不上架');
  assert.equal(shopEntry('pob-vaal-fireball'),null,'瓦尔石不上架');
  assert.equal(shopEntry('no-such-gem'),null);
});

test('灵体撕裂与灵魂吸取是两颗不同混沌法术，不重复上架',()=>{
  const active=shopCatalog().filter(entry=>entry.kind==='skill');
  const soulrend=active.filter(entry=>entry.id==='soul-drain');
  const essenceDrain=active.filter(entry=>entry.id==='pob-essence-drain');
  assert.equal(soulrend.length,1,'Soulrend 只上架一次');
  assert.equal(soulrend[0].name,'灵体撕裂');
  assert.equal(essenceDrain.length,1,'Essence Drain 只上架一次');
  assert.equal(essenceDrain[0].name,'灵魂吸取');
  assert.equal(active.some(entry=>entry.name==='灵魂汲取'),false,'不再用近义误译冒充第二颗');
  assert.equal(soulrend[0].unlockLevel,28);
  assert.equal(essenceDrain[0].unlockLevel,12,'直连适配技能按源数据需求等级上架');
  assert.equal(essenceDrain[0].price.currency,'alteration');
  const names=active.map(entry=>entry.name);
  assert.equal(new Set(names).size,names.length,'主动技能中文名不重复');
});

test('价格口径：需求等级四档通货各一颗',()=>{
  assert.deepEqual(gemPrice({unlockLevel:1}),{currency:'transmute',count:1,text:'蜕变石 ×1'});
  assert.equal(gemPrice({unlockLevel:4}).currency,'transmute');
  assert.equal(gemPrice({unlockLevel:8}).currency,'alteration');
  assert.equal(gemPrice({unlockLevel:12}).currency,'alteration');
  assert.equal(gemPrice({unlockLevel:16}).currency,'chance');
  assert.equal(gemPrice({unlockLevel:24}).currency,'chance');
  assert.equal(gemPrice({unlockLevel:28}).currency,'alchemy');
  assert.equal(gemPrice({unlockLevel:38}).currency,'alchemy');
  for(const entry of shopCatalog())assert.equal(entry.price.count,1);
});

test('购买扣通货并入宝石仓库，余额不足不扣不入',()=>{
  const s=createGame('witch',7);
  const entry=shopCatalog().find(e=>e.unlockLevel<=4&&e.kind==='skill');
  const before=ownedGemCount(s,entry.id);
  s.currency[entry.price.currency]=0;
  const poor=perform(s,'shop-buy',{id:entry.id});
  assert.equal(poor.ok,false);
  assert.match(poor.message,/余额不足/);
  assert.equal(s.currency[entry.price.currency],0);
  assert.equal(ownedGemCount(s,entry.id),before);

  s.currency[entry.price.currency]=2;
  const bought=perform(s,'shop-buy',{id:entry.id});
  assert.equal(bought.ok,true,bought.message);
  assert.equal(s.currency[entry.price.currency],1);
  assert.equal(ownedGemCount(s,entry.id),before+1);
  const inWarehouse=gemInventory(s).filter(i=>i.definitionId===entry.id);
  assert.ok(inWarehouse.some(i=>i.level===1&&i.quality===0),'Lv.1 入仓库');

  assert.equal(perform(s,'shop-buy',{id:'pob-vaal-fireball'}).ok,false);
  assert.equal(buyGem(s,'no-such-gem').ok,false);
});

test('商店购买照图二连续格阵、属性筛选、价格只走悬停',()=>{
  const s=createGame('ranger',8);
  for(const id of ['transmute','alteration','chance','alchemy'])s.currency[id]=0;
  const html=shopView(s,{attr:'all',kind:'skill',query:''},null,'');
  assert.match(html,/shop-buy-grid/,'单张连续商人格阵');
  assert.doesNotMatch(html,/shop-level|shop-gem-price/,'无等级分组与常显价签');
  assert.match(html,/cant-afford/,'买不起的石有标记');
  assert.match(html,/余额不足/,'价格与余额在悬停/aria');
  assert.match(html,/高亮：输入关键词/,'底部高亮搜索照图二');
  const red=shopView(s,{attr:'red',kind:'support',query:''},null,'');
  assert.doesNotMatch(red,/attr-blue|attr-green/);
  assert.doesNotMatch(red,/attr-white/,'辅助页只陈列辅助石');
  const searched=shopView(s,{attr:'all',kind:'all',query:'火球'},null,'');
  assert.match(searched,/火球术/);
  assert.doesNotMatch(searched,/分裂箭/);
});

test('拖拽售出预览走商人配方，确认后入账并移除',()=>{
  const s=createGame('ranger',9);
  const item=generateItem(s,30,'rare','helmet');
  item.sockets={colors:['红','绿','蓝'],gemIds:[null,null,null],linkGroups:[[0,1,2]]};
  s.inventory.push(item);
  const preview=sellPreview(s,item.id);
  assert.equal(preview.ok,true);
  assert.equal(preview.text,gainsText(vendorValue([item]).gains));
  assert.match(preview.text,/幻色石/,'RGB 相连配方进预览');
  assert.ok(s.inventory.includes(item),'预览不移除');

  const chromaticBefore=s.currency.chromatic||0;
  const sold=perform(s,'shop-sell',{id:item.id});
  assert.equal(sold.ok,true,sold.message);
  assert.ok(!s.inventory.includes(item));
  assert.equal(s.currency.chromatic,chromaticBefore+1);
  assert.equal(perform(s,'shop-sell',{id:item.id}).ok,false,'不能重复出售');
});

test('锁定、已装备与仓库装备不可售，只能行囊出售',()=>{
  const s=createGame('warrior',10);
  const locked=generateItem(s,20,'rare','boots');
  locked.protected=true;
  s.inventory.push(locked);
  assert.equal(sellPreview(s,locked.id).ok,false);
  assert.match(sellPreview(s,locked.id).message,/已锁定/);
  assert.equal(perform(s,'shop-sell',{id:locked.id}).ok,false);
  assert.ok(s.inventory.includes(locked));

  const worn=s.equipment.weapon;
  assert.equal(sellPreview(s,worn.id).ok,false);
  assert.match(sellPreview(s,worn.id).message,/已装备/);
  assert.equal(perform(s,'shop-sell',{id:worn.id}).ok,false);
  assert.equal(s.equipment.weapon,worn);

  const stashed=generateItem(s,20,'magic','gloves');
  s.stash.push(stashed);
  assert.equal(sellPreview(s,stashed.id).ok,false);
  assert.match(sellPreview(s,stashed.id).message,/仓库.*取出到行囊/);
  assert.equal(perform(s,'shop-sell',{id:stashed.id}).ok,false);
  assert.ok(s.stash.includes(stashed),'仓库物品不被出售移除');
});
