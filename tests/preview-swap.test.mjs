import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,createGame,generateItem,perform,getStats,previewEquipment,previewSwap,wearRequirementStats} from '../src/core/engine.mjs';
import {ITEM_BASES,applyBase} from '../src/items/item-bases.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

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

test('previews preserve live action queues, deployments and mutable combat resources',()=>{
  const s=createGame('witch',219);s.level=100;s.running=true;
  advanceGame(s,.25);s.running=false;
  const instanceId=s.equipment.weapon.sockets.gemIds[0];
  s.pobActiveSkillState[instanceId]={lastElement:'fire'};
  s.enemy.activeQueue=[{instanceId}];
  s.enemy.activeTimers=[{instanceId}];
  s.enemy.ailments=[{instanceId,kind:'ignite',remaining:2,rate:1}];
  s.enemy.equilibrium={until:s.elapsed+5,fire:1};
  s.deployments.instances=[{sourceId:instanceId,kind:'brand',status:'active',count:1}];
  s.manaFlask.remaining=2;s.manaFlask.rate=5;
  s.uniqueSystems.flameTouchedWas=true;
  s.rage.value=12;
  s.leech.life=[{remaining:2,rate:1}];
  const wand=generateItem(s,1,'normal','weapon','wand');s.inventory.push(wand);
  const before=structuredClone(s);
  const warning=previewSwap(s,wand);
  assert.equal(warning.ok,true);
  assert.equal(warning.skillId,null);
  assert.deepEqual(s,before,'warning preview does not run action cleanup');
  const panel=previewEquipment(s,wand);
  assert.ok(panel);
  assert.deepEqual(s,before,'numeric preview owns its mutable combat runtime');
  assert.ok(perform(s,'equip',{id:wand.id}).ok);
  assert.deepEqual(getStats(s),panel,'isolated preview matches real action settlement');
  assert.equal(s.pobActiveSkillState[instanceId],undefined);
  assert.deepEqual(s.enemy.activeQueue,[]);
  assert.deepEqual(s.enemy.activeTimers,[]);
  assert.deepEqual(s.deployments.instances,[]);
});

test('emptied-slot requirements and previews preserve the live Desecrate corpse pool',()=>{
  const s=createGame('witch',220);s.level=100;
  const weapon=s.equipment.weapon;
  const fireball=weapon.sockets.gemIds[0];
  weapon.sockets=createSocketLayout(['白','白'],[[0,1]]);
  weapon.sockets.gemIds[0]=fireball;
  const desecrate=createGemInstance(s,'pob-desecrate');
  assert.ok(perform(s,'gem-socket',{itemId:weapon.id,index:1,id:desecrate.id}).ok);
  s.enemy={isBoss:false,rarity:'normal',hp:100,maxHp:100,ailments:[],corpseCount:8};
  s.allies.corpses=8;
  const wand=generateItem(s,1,'normal','weapon','wand');s.inventory.push(wand);
  const before=structuredClone(s);
  getStats(s);
  assert.deepEqual(s,before,'ordinary equipment panels keep the live corpse counters');
  wearRequirementStats(s,'weapon');
  assert.deepEqual(s,before,'requirement baseline has its own corpse counters');
  assert.equal(previewSwap(s,wand).ok,true);
  assert.deepEqual(s,before);
  assert.ok(previewEquipment(s,wand));
  assert.deepEqual(s,before);
});

test('previewing gear with a newly socketed reservation gem does not initialize live runtime',()=>{
  const s=createGame('witch',221);s.level=100;
  const helmet=generateItem(s,1,'normal','helmet');
  helmet.sockets=createSocketLayout(['白'],[[0]]);
  s.inventory.push(helmet);
  const clarity=createGemInstance(s,'pob-clarity');
  assert.ok(perform(s,'gem-socket',{itemId:helmet.id,index:0,id:clarity.id}).ok);
  assert.equal(Object.hasOwn(s.gemRuntime,clarity.id),false);
  const before=structuredClone(s);
  assert.equal(previewSwap(s,helmet).ok,true);
  assert.ok(previewEquipment(s,helmet));
  assert.deepEqual(s,before);
  // The ordinary getter and requirement trials own the same lazy
  // bookkeeping even when the reservation gem is already worn.
  s.inventory.splice(s.inventory.indexOf(helmet),1);s.equipment.helmet=helmet;
  const worn=structuredClone(s);
  assert.equal(getStats(s).persistentSkillStatus[clarity.id].active,true);
  wearRequirementStats(s,'weapon');
  assert.deepEqual(s,worn);
});

test('two-handed preview removes the offhand without changing live grid or equipment references',()=>{
  const s=createGame('witch',222);s.level=100;equipGemAttributes(s);
  const offhand=generateItem(s,1,'normal','weapon','wand');
  s.inventory.push(offhand);
  assert.ok(perform(s,'equip',{id:offhand.id,slot:'offhand'}).ok);
  const staff=generateItem(s,1,'normal','weapon','staff');
  applyBase(staff,ITEM_BASES.find(base=>base.english==='Long Staff'));
  s.inventory.push(staff);
  const pages=s.gridPages,equipment=s.equipment,weapon=s.equipment.weapon;
  const before=structuredClone(s);
  assert.equal(previewSwap(s,staff).ok,true);
  assert.ok(previewEquipment(s,staff));
  assert.equal(s.gridPages,pages);
  assert.equal(s.equipment,equipment);
  assert.equal(s.equipment.weapon,weapon);
  assert.equal(s.equipment.offhand,offhand);
  assert.deepEqual(s,before);
  checkSwap(s,staff);
  assert.equal(s.equipment.weapon,staff);
  assert.equal(s.equipment.offhand,null);
  assert.ok(s.inventory.includes(weapon));
  assert.ok(s.inventory.includes(offhand));
});
