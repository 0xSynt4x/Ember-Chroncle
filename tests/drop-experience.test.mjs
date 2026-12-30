import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, advanceGame, claimOffline, serializeGame, deserializeGame, generateItem, perform, equipmentDropChance, lootReplacementTarget, storeDrop} from '../src/core/engine.mjs';
import {rollCurrencyDrops} from '../src/core/systems.mjs';
import {CURRENCIES} from '../src/core/data.mjs';

function kill(s,isBoss=false){
  s.running=true;s.attackTimer=0;
  s.enemy={name:'掉落测试',hp:0,maxHp:1,damage:0,interval:2,isBoss,ailments:[]};
  advanceGame(s,.25);
}

test('每成员装备期望随数量倍率上升，首领单次判定率独立',()=>{
  let previous=0;
  for(const quantity of [0,.2,.5,.8,1,2,3,10]){
    const chance=equipmentDropChance(false,quantity);
    assert.ok(chance>=previous);previous=chance;
  }
  assert.equal(equipmentDropChance(false,0),.08); // 2026-12-27 掉率上调定版
  assert.equal(equipmentDropChance(true,0),.04);
  assert.ok(equipmentDropChance(true,4)>equipmentDropChance(false,0));
});

test('成员掉落：普通成员与首领的装备产量落在新模型区间',()=>{
  const counts=[];
  for(const isBoss of [false,true]){
    const s=createGame('ranger',721);s.level=100;s.running=true;

    let drops=0;
    for(let n=0;n<4000;n++){
      s.inventory=[];kill(s,isBoss);drops+=s.inventory.length;
    }
    counts.push(drops);
  }
  // 普通成员：1 次判定 ×8% ≈ 320/4000；首领：5 次判定 ×4% ≈ 800/4000（同种类限制略降）
  assert.ok(counts[0]>200&&counts[0]<460,JSON.stringify(counts));
  assert.ok(counts[1]>500&&counts[1]<1100,JSON.stringify(counts));
});

test('自动出售全走过滤器：Hide 金及以下卖、传奇保留',()=>{
  const s=createGame('ranger',7);assert.ok(perform(s,'lootFilter',{action:'import',text:'Hide\n    Rarity <= Rare'}).ok);
  let sawUnique=false;
  for(let n=0;n<3000&&!sawUnique;n++){
    s.inventory=[];kill(s,true);
    if(s.inventory.some(i=>i.rarity==='unique'))sawUnique=true;
    assert.ok(s.inventory.every(i=>i.rarity==='unique'));
  }
  assert.ok(sawUnique,'首领应能掉传奇且不被品质出售');
});

test('满包优先留住传奇，但不牺牲受保护、已打造、另一部位或其他传奇',()=>{
  const s=createGame('ranger',61);
  const make=(level,rarity,slot='ring1')=>({...generateItem(s,level,rarity,slot),drop:true});
  const unique=make(1,'unique'),rare=make(100,'rare');
  assert.equal(lootReplacementTarget([unique],rare),-1);
  assert.equal(lootReplacementTarget([rare],unique),0);
  const keep=[unique,{...rare,protected:true},{...rare,quality:1},make(1,'normal','boots')];
  assert.equal(lootReplacementTarget(keep,make(100,'unique')),-1);
});

test('满包溢出不卖 Show/T2 保护装备，宁可新掉落不进包',()=>{
  const s=createGame('ranger',67);
  assert.ok(perform(s,'lootFilter',{action:'import',text:'Show\n    Rarity Rare'}).ok);
  const oldShow={...generateItem(s,1,'rare','ring1'),drop:true};
  s.inventoryLimit=1;s.inventory=[oldShow];
  const currency={...s.currency};
  assert.equal(storeDrop(s,generateItem(s,100,'rare','ring1'),true),'discarded');
  assert.deepEqual(s.inventory,[oldShow],'Show 旧装备不作替换牺牲品');
  assert.deepEqual(s.currency,currency,'Show 新掉落未出售，无出售收益');
  assert.equal(s.lootStats.salvaged,0);

  // 有其他合格旧装备时，Show 新掉落仍可替换入包，只卖合格旧件。
  const other={...generateItem(s,1,'normal','ring1'),drop:true};
  s.inventoryLimit=2;s.inventory=[oldShow,other];
  const incoming=generateItem(s,100,'rare','ring1');
  assert.equal(storeDrop(s,incoming,true),'replaced');
  assert.deepEqual(s.inventory,[oldShow,incoming]);

  // T2 保护独立于过滤器启用状态：无合格替换位时不进包、不出售。
  const t=createGame('ranger',71),locked={...generateItem(t,1,'normal','boots'),drop:true,protected:true};
  t.inventoryLimit=1;t.inventory=[locked];
  const tCurrency={...t.currency};
  const kaom=generateItem(t,86,'unique','weapon','axe',"pob/unique/axe/Kaom's Primacy");
  assert.equal(storeDrop(t,kaom,true),'discarded');
  assert.deepEqual(t.inventory,[locked]);
  assert.deepEqual(t.currency,tCurrency,'T2 保护新掉落未出售，无出售收益');
  assert.equal(t.lootStats.salvaged,0);
});

test('在线离线逐帧一致（含怪群与成员掉落）',()=>{
  const original=createGame('ranger',276);original.running=true;
  advanceGame(original,60);
  const offline=deserializeGame(serializeGame(original)),online=structuredClone(offline);
  claimOffline(offline,600);for(let n=0;n<2400;n++)advanceGame(online,.25);
  assert.deepEqual(offline,online);
});

test('特殊通货仍有等级限制，旧 quantity 调用倍率封顶两倍',()=>{
  const s=createGame('ranger',631);
  for(let n=0;n<2000;n++)rollCurrencyDrops(s,1,{quantity:10,inMap:true});
  for(const item of CURRENCIES.filter(c=>c.minLevel>1))assert.equal(s.currency[item.id],0);
  const twin=structuredClone(s);
  for(let n=0;n<10000;n++){
    rollCurrencyDrops(s,100,{quantity:10,inMap:true});
    rollCurrencyDrops(twin,100,{quantity:2,inMap:true});
  }
  assert.deepEqual(s.currency,twin.currency);assert.equal(s.seed,twin.seed);
  assert.ok(s.currency['lesser-ember']>0);
});
