import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame,generateItem,perform,getStats,advanceGame,
  serializeGame,deserializeGame,bulkSalvagePlan,previewSwap}
  from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {NO_SKILL,skillFor} from '../src/skills/skill-data.mjs';
import {sellPreview} from '../src/items/shop.mjs';
import {executeStagedSale,stageRecipeInputs,vendorRecipeStatus,poolItems}
  from '../src/items/vendor-recipes.mjs';
import {autoSellDecision} from '../src/items/loot-filter.mjs';
import {itemDetail} from '../src/items/wardrobe.mjs';
import {exportBuild,importBuild} from '../src/core/builds.mjs';

const esc=value=>String(value??'');
function plainWeapon(s,type='bow'){
  const item=generateItem(s,1,'normal','weapon',type);
  item.sockets={colors:['白'],gemIds:[null],linkGroups:[[0]]};
  s.inventory.push(item);return item;
}
function gemWeapon(s,type,skillId){
  const item=plainWeapon(s,type);
  item.sockets.gemIds[0]=createGemInstance(s,skillId).id;
  return item;
}

test('换上无技能石装备取消自动释放，不回退职业技能或武器普攻',()=>{
  const s=createGame('duelist',42);
  assert.equal(s.skillId,'cleave');
  const bow=plainWeapon(s);
  assert.equal(previewSwap(s,bow,'weapon').skillId,null);
  assert.match(itemDetail(s,bow,'weapon',esc).html,/自动释放将取消/);
  const result=perform(s,'equip',{id:bow.id,slot:'weapon'});
  assert.equal(result.ok,true);
  assert.match(result.message,/自动释放已取消/);
  assert.equal(s.skillId,null);
  assert.equal(s.socketSlot,null);
  assert.deepEqual(s.supports,[]);
  assert.equal(skillFor(s),NO_SKILL);
  assert.equal(NO_SKILL.power,0);
  assert.equal(getStats(s).dps,0);
  assert.equal(getStats(s).manaCost,0);
  s.running=true;advanceGame(s,2);
  assert.equal(s.actionCount,0);
  assert.equal(s.enemy.hp,s.enemy.maxHp);
  const restored=deserializeGame(serializeGame(s));
  assert.equal(restored.skillId,null);
  assert.equal(getStats(restored).dps,0);
});

test('换上有技能石装备以新技能替换，卸下后无宝石再取消',()=>{
  const s=createGame('duelist',42);
  const bow=gemWeapon(s,'bow','split');
  const swapped=perform(s,'equip',{id:bow.id,slot:'weapon'});
  assert.match(swapped.message,/主技能已替换为分裂箭/);
  assert.equal(s.skillId,'split');
  assert.ok(getStats(s).dps>0);
  const plain=plainWeapon(s,'sword');
  assert.match(perform(s,'equip',{id:plain.id,slot:'weapon'}).message,
    /自动释放已取消/);
  assert.equal(s.skillId,null);
  assert.match(perform(s,'equip',{id:bow.id,slot:'weapon'}).message,
    /主技能已切换为分裂箭/);
  assert.equal(s.skillId,'split');
  const unequipped=perform(s,'unequip',{id:bow.id});
  assert.match(unequipped.message,/自动释放已取消/);
  assert.equal(s.skillId,null);
});

test('卸下主动宝石取消自动释放，重新镶嵌恢复该技能',()=>{
  const s=createGame('duelist',42);
  const gemId=s.equipment.weapon.sockets.gemIds[0];
  const removed=perform(s,'gem-unsocket',{slot:'weapon',index:0});
  assert.match(removed.message,/自动释放已取消/);
  assert.equal(s.skillId,null);
  assert.equal(getStats(s).dps,0);
  const socketed=perform(s,'gem-socket',{slot:'weapon',index:0,id:gemId});
  assert.equal(socketed.ok,true);
  assert.equal(s.skillId,'cleave');
});

test('镶宝石装备所有售卖入口都拒绝，先卸宝石才可卖',()=>{
  const s=createGame('duelist',42);
  const plain=plainWeapon(s);
  assert.ok(perform(s,'equip',{id:plain.id,slot:'weapon'}).ok);
  const socketed=s.inventory.find(item=>item.sockets?.gemIds?.some(Boolean));
  assert.ok(socketed);
  const before=structuredClone(s);
  for(const action of ['salvage','shop-sell']){
    const result=perform(s,action,{id:socketed.id});
    assert.equal(result.ok,false,action);
    assert.match(result.message,/镶有宝石，先卸下宝石才能出售/);
  }
  assert.equal(sellPreview(s,socketed.id).ok,false);
  assert.match(sellPreview(s,socketed.id).message,/先卸下宝石/);
  const staged=executeStagedSale(s,[socketed.id],[],{});
  assert.equal(staged.ok,false);
  assert.match(staged.message,/先卸下宝石/);
  const plan=bulkSalvagePlan(s,{ids:[socketed.id]});
  assert.equal(plan.socketed,1);
  assert.deepEqual(plan.ids,[]);
  assert.equal(perform(s,'salvage-bulk',{ids:[socketed.id]}).ok,false);
  assert.ok(perform(s,'lootFilter',{action:'import',text:'Hide\n    Rarity <= Rare'}).ok);
  assert.equal(autoSellDecision(s,socketed,{}),false);
  const unsocketed=structuredClone(socketed);
  unsocketed.sockets.gemIds=unsocketed.sockets.gemIds.map(()=>null);
  assert.equal(autoSellDecision(s,unsocketed,{}),true);
  assert.equal(poolItems(s).some(item=>item.id===socketed.id),false);
  const detail=itemDetail(s,socketed,'weapon',esc,{detail:true});
  assert.match(detail.actions,/镶有宝石不可出售/);
  assert.match(detail.actions,/data-action="salvage"[^>]*disabled/);
  assert.deepEqual(s.inventory,before.inventory);
  assert.ok(s.inventory.some(item=>item.id===socketed.id));
});

test('商人配方不投入镶宝石装备，辅助宝石也算镶宝石',()=>{
  const s=createGame('duelist',42);
  const helmet=generateItem(s,1,'normal','helmet');
  helmet.sockets={colors:['红','绿','蓝'],
    gemIds:[createGemInstance(s,'guard').id,null,null],
    linkGroups:[[0,1,2]]};
  s.inventory=[helmet];
  assert.equal(poolItems(s).some(item=>item.id===helmet.id),false);
  assert.equal(stageRecipeInputs(s,'sock-rgb'),null);
  const status=vendorRecipeStatus(s).find(r=>r.id==='sock-rgb');
  assert.equal(status.ready,false);
  assert.equal(status.inputs[0].have,0);
  const result=perform(s,'shop-exchange',{id:'sock-rgb'});
  assert.equal(result.ok,false);
  assert.ok(s.inventory.some(item=>item.id===helmet.id));
  assert.equal(perform(s,'salvage',{id:helmet.id}).ok,false);
});

test('旧回退字段存档与构筑方案被拒绝，导出不再带 savedLink',()=>{
  const s=createGame('duelist',42);
  for(const field of ['savedLink','sandboxSavedGem']){
    const forged=structuredClone(s);
    forged[field]={skillId:'cleave',supports:[]};
    assert.throws(()=>deserializeGame(serializeGame(forged)),
      /技能回退字段已删除/,field);
  }
  const text=exportBuild(s);
  assert.equal(Object.hasOwn(JSON.parse(text).build,'savedLink'),false);
  const packet=JSON.parse(text);
  packet.build.savedLink={skillId:'cleave',supports:[]};
  assert.throws(()=>importBuild(JSON.stringify(packet)),/构筑字段无效/);
});

test('回退 UI 与代码无残留',()=>{
  const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
  assert.doesNotMatch(read('../src/core/class-rules.mjs'),/weaponFallback/);
  assert.doesNotMatch(read('../src/core/sandbox-gear.mjs'),
    /weaponFallback|savedLink|sandboxSavedGem/);
  assert.doesNotMatch(read('../src/app.mjs'),/回退到新武器的基础技能/);
  assert.doesNotMatch(read('../src/core/engine.mjs'),
    /Default-attack fallback|CLASS_RULES\[s\.classId\]\.skill/);
});
