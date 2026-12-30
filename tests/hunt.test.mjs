import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,perform,advanceGame,claimOffline,monsterStats,generateItem,getStats,serializeGame,deserializeGame} from '../src/core/engine.mjs';
import {ZONES} from '../src/core/data.mjs';
import {HUNTS,huntReward} from '../src/game/hunts.mjs';
import {pobUniqueDefinition,validatePobUnique} from '../src/items/pob-uniques.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const [first,second]=HUNTS;
const reload=s=>deserializeGame(serializeGame(s));
function act(s,type,p){const result=perform(s,type,p);assert.ok(result.ok,result.message);}
function veteran(){
  const s=createGame('ranger',42);
  s.level=100;s.highestZone=s.bosses.length-1;
  equipGemAttributes(s);
  const sockets=s.equipment.weapon.sockets;
  // A generated rare can roll a base whose attribute requirement exceeds
  // the fixture's attributes (e.g. Ranger Bow needs 212 dexterity);
  // reroll until the main skill is actually usable.
  for(let attempt=0;attempt<50;attempt++){
    s.equipment.weapon=generateItem(s,100,'rare','weapon',s.equipment.weapon.weaponType);
    s.equipment.weapon.sockets=sockets;
    if(getStats(s).gemLayout.mainActive)break;
  }
  assert.equal(getStats(s).gemLayout.mainActive,true);
  s.playerHp=getStats(s).maxHp;
  return s;
}
function checkItem(item,h){
  assert.equal(item.uniqueId,h.uniqueId);assert.equal(item.rarity,'unique');
  assert.ok(pobUniqueDefinition(item));assert.ok(validatePobUnique(item)); // Heatshiver (3.19) is general-drop, not restricted-source
  assert.equal(item.slot,h.slot);assert.ok(item.name.includes(h.name));
}

test('追猎仅前往已解锁的普通区域，关闭推进，可更换或取消目标',()=>{
  const s=createGame('ranger',42);s.autoAdvance=true;
  assert.equal(perform(s,'hunt',first).ok,false);
  assert.equal(s.hunt.target,null);assert.equal(s.zoneId,0);assert.ok(s.autoAdvance);
  s.highestZone=s.bosses.length-1;
  for(const h of HUNTS){
    act(s,'hunt',{id:h.id});assert.equal(s.zoneId,h.zone);assert.equal(s.hunt.target,h.id);
    assert.equal(s.autoAdvance,false);
  }
  act(s,'hunt',{id:HUNTS.at(-1).id});assert.equal(s.hunt.target,null);
});

test('进行中的地图和远征不被追猎打断',()=>{
  for(const mode of ['map','expedition']){
    const s=veteran();s.bosses[s.bosses.length-1]=1;
    if(mode==='map'){
      s.currency.chaos=3;act(s,'map-buy');act(s,'map-start',{id:s.maps[0].id});
    }else act(s,'expedition',{action:'start',route:'safe'});
    const run=structuredClone(s.activeMap||s.expedition.run);
    assert.equal(perform(s,'hunt',{id:first.id}).ok,false);
    assert.deepEqual(s.activeMap||s.expedition.run,run);assert.equal(s.zoneId,s.bosses.length-1);assert.equal(s.hunt.target,null);
  }
});

test('每二十敌替换首领（2026-12-27 首领节奏定版），属性增强；取消不改当前遭遇，读档后只发一次印记',()=>{
  const s=veteran();act(s,'hunt',first);s.running=true;
  for(let tick=0;tick<400&&!s.enemy?.isBoss;tick++)advanceGame(s,.25);
  assert.equal(s.kills,19);assert.deepEqual(s.hunt.seals,{});
  const boss=monsterStats(ZONES[first.zone],true);
  assert.equal(s.enemy.name,first.boss);assert.equal(s.enemy.huntId,first.id);
  assert.equal(s.enemy.maxHp,Math.round(boss.maxHp*1.5));assert.equal(s.enemy.damage,boss.damage*1.15);
  act(s,'hunt',first);const restored=reload(s);
  assert.equal(restored.hunt.target,null);assert.equal(restored.enemy.name,first.boss);
  advanceGame(restored,90);
  assert.ok(restored.bossKills>=2);assert.deepEqual(restored.hunt.seals,{[first.id]:1});
});

test('固定种子离线与在线实战一致，每次胜利给印记且能额外掉落同款传奇',()=>{
  const start=veteran();act(start,'hunt',first);
  // 过滤器 Hide 普通掉落，为追猎传奇留出空间，避免满包印记补偿。
  act(start,'lootFilter',{action:'import',text:'Hide\n    Rarity <= Rare'});start.running=true;
  const s=reload(start),offline=reload(start);advanceGame(s,3600);const report=claimOffline(offline,3600);
  assert.equal(report.kills,s.kills);assert.ok(s.bossKills>40);
  assert.ok(s.inventory.length<s.inventoryLimit,'追猎传奇需要足够的行囊空间');
  assert.equal(s.bossKills,Math.floor(s.kills/20));assert.equal(s.hunt.seals[first.id],s.bossKills);
  assert.deepEqual(offline.hunt,s.hunt);assert.deepEqual(offline.inventory,s.inventory);
  const drops=reload(offline).inventory.filter(item=>item.uniqueId===first.uniqueId);
  assert.ok(drops.length>0);for(const item of drops)checkItem(item,first);
});

test('独立抽取的 2% 边界与满包补偿，不抵扣必得印记',()=>{
  const s=veteran(),items=[];
  const roll=n=>huntReward(s,first,n,generateItem,ZONES[first.zone].level,(_,item)=>items.push(item));
  roll(.02);assert.equal(items.length,0);roll(.019999);assert.equal(items.length,1);checkItem(items[0],first);
  assert.equal(s.hunt.seals[first.id],2);
  s.inventoryLimit=s.inventory.length;roll(0);
  assert.equal(items.length,1);assert.equal(s.hunt.seals[first.id],43);
});

test('各目标单独计数，39 枚和满包不扣，40 枚换一件且可读档',()=>{
  for(const h of HUNTS){
    const s=veteran(),other=h===first?second:first;
    s.hunt.seals={[h.id]:39,[other.id]:40};
    const claim=()=>perform(s,'hunt-claim',{id:h.id}).ok;
    assert.equal(claim(),false);assert.equal(s.hunt.seals[h.id],39);
    s.hunt.seals[h.id]++;const limit=s.inventoryLimit;s.inventoryLimit=s.inventory.length;
    assert.equal(claim(),false);assert.equal(s.hunt.seals[h.id],40);
    s.inventoryLimit=limit;assert.ok(claim());assert.equal(claim(),false);
    const restored=reload(s);assert.equal(restored.hunt.seals[h.id],0);assert.equal(restored.hunt.seals[other.id],40);
    checkItem(restored.inventory.at(-1),h);
  }
});

test('旧档补空追猎记录，拒绝负数、分数、未知印记与未解锁目标',()=>{
  const s=createGame('ranger',42);delete s.hunt;
  assert.deepEqual(reload(s).hunt,{target:null,seals:{}});
  for(const seals of [{[first.id]:-1},{[first.id]:.5},{unknown:1}]){
    s.hunt={target:null,seals};assert.throws(()=>reload(s));
  }
  s.hunt={target:first.id,seals:{}};assert.throws(()=>reload(s));
});
