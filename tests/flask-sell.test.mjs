import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame,perform,bulkSalvagePlan,serializeGame,deserializeGame} from '../src/core/engine.mjs';
import {vendorValue} from '../src/items/vendor.mjs';
import {sellPreview} from '../src/items/shop.mjs';
import {generateFlask} from '../src/items/flasks.mjs';
import {generateTincture} from '../src/items/tinctures.mjs';

const flask=(rarity,affixes,quality=0)=>({id:'f-'+Math.random(),baseId:'life-small',name:'生命药剂',
  level:30,rarity,quality,affixes});
const affix=id=>({id,name:id,stat:'x',value:1});

test('药剂收益走商人配方：普通碎片、魔法按词缀、品质加成与 20% 玻璃弹珠',()=>{
  assert.deepEqual(vendorValue([flask('normal',[])]).gains,{'transmute-shard':1});
  assert.deepEqual(vendorValue([flask('normal',[],10)]).gains,{'transmute-shard':3});
  assert.deepEqual(vendorValue([flask('magic',[affix('a')])]).gains,{'alteration-shard':1});
  assert.deepEqual(vendorValue([flask('magic',[affix('a'),affix('b')],5)]).gains,{'alteration-shard':3});
  const quality=vendorValue([flask('magic',[affix('a')],20)]);
  assert.equal(quality.gains.bauble,1);
  assert.equal(quality.gains['alteration-shard'],1,'品质已付玻璃弹珠不再叠碎片加成');
  assert.match(quality.recipes.join('；'),/品质 20% 药剂 → 玻璃弹珠/);
  const tincture={id:'t1',kind:'tincture',baseId:'oakbranch',name:'橡枝酊剂',level:30,
    rarity:'normal',quality:20,affixes:[],implicit:[]};
  assert.equal(vendorValue([tincture]).gains.bauble,1);
  assert.match(vendorValue([tincture]).recipes.join('；'),/酊剂/);
});

test('行囊药剂/酊剂拖柜台预览并确认出售入账移除',()=>{
  const s=createGame('ranger',91);
  const f=generateFlask(()=>0.1,30,'flask-sell-1');
  const t=generateTincture(()=>0.1,30,'tincture-sell-1');
  s.flaskBag=[f,t];
  for(const item of [f,t]){
    const preview=sellPreview(s,item.id);
    assert.equal(preview.ok,true,preview.message);
    assert.equal(preview.source,'flaskBag');
    assert.ok(preview.text.length);
    const sold=perform(s,'shop-sell',{id:item.id});
    assert.equal(sold.ok,true,sold.message);
    assert.ok(!s.flaskBag.includes(item));
    assert.equal(perform(s,'shop-sell',{id:item.id}).ok,false,'不能重复出售');
  }
});

test('已装配药剂不可售，详情出售走 salvage',()=>{
  const s=createGame('ranger',93);
  const equipped=flask('normal',[]);equipped.id='flask-equipped';
  s.flasks[0].flask=equipped;
  assert.equal(sellPreview(s,equipped.id).ok,false);
  assert.match(sellPreview(s,equipped.id).message,/已装配/);
  assert.equal(perform(s,'shop-sell',{id:equipped.id}).ok,false);
  assert.equal(perform(s,'salvage',{id:equipped.id}).ok,false);
  assert.equal(s.flasks[0].flask,equipped);

  const bag=flask('magic',[affix('a'),affix('b')]);bag.id='flask-bag-sell';
  s.flaskBag=[bag];
  const before=s.currency['alteration-shard']||0;
  const sold=perform(s,'salvage',{id:bag.id});
  assert.equal(sold.ok,true,sold.message);
  assert.equal(s.flaskBag.length,0);
  assert.equal((s.currency['alteration-shard']||0),before+2);
});

test('批量出售包含药剂，锁定药剂排除且不可单卖，锁定存档往返',()=>{
  const s=createGame('shadow',95);
  const free=flask('normal',[]);free.id='flask-free';
  const locked=flask('magic',[affix('a')]);locked.id='flask-locked';locked.protected=true;
  const tincture={id:'tincture-free',kind:'tincture',baseId:'oakbranch',name:'橡枝酊剂',
    level:30,rarity:'normal',quality:0,affixes:[],implicit:[]};
  s.inventory=[];s.flaskBag=[free,locked,tincture];
  const plan=bulkSalvagePlan(s);
  assert.deepEqual(plan.ids.sort(),['flask-free','tincture-free']);
  assert.equal(plan.protected,1);
  assert.equal(plan.gains['transmute-shard'],2);

  assert.equal(sellPreview(s,locked.id).ok,false);
  assert.match(sellPreview(s,locked.id).message,/已锁定/);
  assert.equal(perform(s,'salvage',{id:locked.id}).ok,false);
  assert.equal(perform(s,'shop-sell',{id:locked.id}).ok,false);

  const result=perform(s,'salvage-bulk',{ids:plan.ids});
  assert.equal(result.ok,true,result.message);
  assert.deepEqual(s.flaskBag.map(f=>f.id),['flask-locked']);
  assert.equal(s.currency['transmute-shard'],2);

  const loaded=deserializeGame(serializeGame(s));
  assert.equal(loaded.flaskBag[0].protected,true,'锁定状态存档往返');
  assert.ok(perform(s,'protect',{id:locked.id}).ok);
  assert.equal(locked.protected,false);
  assert.ok(perform(s,'protect',{id:locked.id}).ok);
  assert.equal(locked.protected,true);
});

test('界面接线：药剂格锁按钮、详情出售按钮、拖到商店、批量含药剂',()=>{
  const app=readFileSync(new URL('../src/app.mjs',import.meta.url),'utf8');
  assert.match(app,/flaskBagCell[\s\S]*?class="item-lock/,'药剂格有小锁按钮');
  assert.match(app,/data-action="salvage" data-id="\$\{esc\(flask\.id\)\}"/,'详情卡出售按钮');
  assert.match(app,/kind==='shop'\?\(d\.kind==='item'\|\|d\.kind==='flask'\)&&\(d\.from==='bag'\|\|d\.from==='shop'\)/,'行囊药剂可拖到商店柜台');
  assert.doesNotMatch(app,/药剂不能在商店出售/);
  assert.match(app,/filteredInventoryItems\(\),\.\.\.filteredBagFlasks\(\)/,'批量出售含筛选后药剂');
});
