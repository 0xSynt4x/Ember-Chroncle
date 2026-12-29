import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,generateItem,perform,getStats,previewEquipment,previewSwap} from '../src/core/engine.mjs';
import {ITEM_BASES,applyBase} from '../src/items/item-bases.mjs';

function checkSwap(s,item,slot){
  const before=structuredClone(s),result=previewSwap(s,item,slot),after=previewEquipment(s,item,slot);
  assert.equal(result.ok,after!==null);
  assert.deepEqual(s,before);
  const equip=perform(s,'equip',{id:item.id,slot});
  if(equip.ok){
    assert.deepEqual(after,getStats(s));
    assert.deepEqual(result,{ok:true,reason:'',skillId:s.skillId,removed:before.supports.filter(id=>!s.supports.includes(id))});
  }else{
    assert.equal(after,null);
    assert.deepEqual(result,{ok:false,reason:equip.message,skillId:s.skillId,removed:[]});
    assert.deepEqual(s,before);
  }
  return {...result,after};
}

test('every slot previews full character stats on first equip and replacement, preserving health fraction',()=>{
  const s=createGame('scion',254);s.level=75;s.playerHp=getStats(s).maxHp*.43;
  for(const level of [10,75])for(const slot of Object.keys(s.equipment)){
    const old=s.equipment[slot];
    const item=generateItem(s,1,'rare',slot,slot==='weapon'?'wand':undefined);
    item.level=level;
    s.inventory.push(item);
    const {after}=checkSwap(s,item,slot);
    assert.equal(s.equipment[slot],item);
    if(old)assert.ok(s.inventory.includes(old));
    assert.ok(Math.abs(s.playerHp/after.maxHp-.43)<1e-10);
  }
});

test('ring preview follows empty hand and explicit replacement hand even at inventory capacity',()=>{
  const s=createGame('ranger',91);
  const rings=Array.from({length:3},()=>generateItem(s,1,'rare','ring1'));s.inventory.push(...rings);
  checkSwap(s,rings[0]);checkSwap(s,rings[1]);
  while(s.inventory.length<s.inventoryLimit)s.inventory.push(generateItem(s,1,'normal','boots'));
  checkSwap(s,rings[2],'ring2');
  assert.equal(s.equipment.ring1,rings[0]);assert.equal(s.equipment.ring2,rings[2]);
  assert.ok(s.inventory.includes(rings[1]));assert.equal(s.inventory.length,s.inventoryLimit);
});

test('swapping to gemless gear previews cancelled auto-cast and leaves support experience intact',()=>{
  const s=createGame('duelist',42);s.level=30;s.supports=['melee-physical','guard'];const mpInstance=Object.values(s.gemInstances).find(g=>g.definitionId==='melee-physical');if(mpInstance)mpInstance.xp=23;
  const bow=generateItem(s,1,'normal','weapon','bow');s.inventory.push(bow);
  const preview=checkSwap(s,bow);
  assert.equal(preview.skillId,null); // gemless gear cancels auto-cast, no fallback
  assert.deepEqual(preview.removed,['melee-physical','guard']);
  assert.deepEqual(s.supports,[]);assert.equal(mpInstance?mpInstance.xp:23,23);
});

test('invalid slots, level, class and missing items show actual rejection without changing state',()=>{
  const s=createGame('ranger',42),ring=generateItem(s,1,'rare','ring1'),high=generateItem(s,12,'normal','ring2'),wand=generateItem(s,1,'normal','weapon','wand');
  applyBase(high,ITEM_BASES.find(b=>b.english==='Topaz Ring'));
  s.inventory.push(ring,high,wand);
  for(const [item,slot] of [[ring,'body'],[high],[s.equipment.weapon]])assert.ok(checkSwap(s,item,slot).reason);
  // 武器无职业需求（2026-12-28 定版）：游侠也能预览/装备法杖。
  assert.equal(checkSwap(s,wand).reason,'');
  const before=structuredClone(s);assert.equal(perform(s,'unequip',{}).ok,false);assert.deepEqual(s,before);
});
