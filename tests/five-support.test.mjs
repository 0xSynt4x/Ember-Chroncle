import test from 'node:test';
import assert from 'node:assert/strict';
import {CURRENCIES,SLOTS} from '../src/core/data.mjs';
import {CURRENCY_GROUPS} from '../src/data/currency-data.mjs';
import {createGame,generateItem,perform,getStats,advanceGame,claimOffline,serializeGame,deserializeGame} from '../src/core/engine.mjs';
import {grantGemXp,supportBonuses,rollCurrencyDrops} from '../src/core/systems.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {linkSupports,compatibleSkillFor} from './support-fixtures.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {socketLayoutWithMainLink} from './socket-fixtures.mjs';

const removed=['binding','chromatic','jeweller','fusing','tainted-chromatic','tainted-jeweller','tainted-fusing'];
const linked=['force','haste','precision','guard','leech'];
function activeGroup(s){
  const group=equippedGemGroups(s).find(candidate=>candidate.active.some(member=>member.instance?.definitionId===s.skillId));
  assert.ok(group,'the selected main skill must be in an equipped gem group');
  return group;
}
function linkedSupportIds(s){
  return activeGroup(s).supports.flatMap(member=>member.instance?[member.instance.definitionId]:[]);
}
function linkedGem(s,definitionId){
  const member=activeGroup(s).members.find(candidate=>candidate.instance?.definitionId===definitionId);
  assert.ok(member,`${definitionId} must be socketed in the active group`);
  return member.instance;
}
function build(){const s=createGame('scion',719);s.level=100;s.skillId=compatibleSkillFor(linked,'cleave');equipGemAttributes(s);linkSupports(s,linked);assert.deepEqual(getStats(s).gemLayout.active,linked);return s;}

test('one main skill accepts five distinct supports, rejects a sixth atomically and can unlink/relink',()=>{
  const s=build();assert.deepEqual(linkedSupportIds(s),linked);
  const extra=createGemInstance(s,'melee-physical');
  const before=structuredClone(s);assert.equal(perform(s,'gem-socket',{slot:s.socketSlot,index:6,id:extra.id}).ok,false);assert.deepEqual(s,before);
  const sockets=s.equipment[s.socketSlot].sockets;
  const guardIndex=sockets.gemIds.findIndex(id=>id&&s.gemInstances[id].definitionId==='guard');
  const guardId=sockets.gemIds[guardIndex];
  assert.ok(perform(s,'gem-unsocket',{slot:s.socketSlot,index:guardIndex}).ok);assert.equal(linkedSupportIds(s).length,4);
  assert.ok(perform(s,'gem-socket',{slot:s.socketSlot,index:guardIndex,id:extra.id}).ok);assert.equal(linkedSupportIds(s).length,5);
  assert.ok(perform(s,'gem-unsocket',{slot:s.socketSlot,index:guardIndex}).ok);assert.equal(linkedSupportIds(s).length,4);
  assert.ok(perform(s,'gem-socket',{slot:s.socketSlot,index:guardIndex,id:guardId}).ok);assert.equal(linkedSupportIds(s).length,5);
  const restored=deserializeGame(serializeGame(s));assert.deepEqual(linkedSupportIds(restored),linkedSupportIds(s));
  const forged=structuredClone(s);
  const support=Object.values(forged.gemInstances).find(instance=>instance.definitionId==='force');
  support.quality=21;
  assert.throws(()=>deserializeGame(serializeGame(forged)),/宝石实例或孔位引用无效/);
});

test('all five support effects and XP participate, and five-link combat is identical online/offline',()=>{
  const s=build(),effects=supportBonuses(s);
  assert.ok(effects.ruthless>0&&effects.crit>0&&effects.attackSpeed>1&&effects.lifeOnHit>0&&effects.fullLifeMore>1);
  grantGemXp(s,1000);assert.equal(linkedGem(s,s.skillId).xp,1000);
  for(const id of linked)assert.equal(linkedGem(s,id).xp,500,id);
  s.running=true;s.playerHp=getStats(s).maxHp;
  const online=structuredClone(s);claimOffline(s,480);for(let n=0;n<1920;n++)advanceGame(online,.25);
  assert.deepEqual(s,online);assert.ok(s.kills>0);assert.doesNotThrow(()=>deserializeGame(serializeGame(s)));
});

test('socket currencies are in the 70-currency forge catalogue and craft for real',()=>{
  // 2026-12-28 定版: forge page mirrors the PoE currency tab (70 slots);
  // jeweller/fusing/chromatic and their tainted variants are back.
  assert.equal(CURRENCIES.length,70);assert.ok(CURRENCY_GROUPS.includes('插槽'));
  const s=createGame('scion',918);s.level=100;
  for(const id of removed){
    assert.ok(CURRENCIES.some(c=>c.id===id),id);
    assert.ok(id in s.currency,id);
    s.currency[id]=5;
    const item=generateItem(s,85,'rare','body');
    if(id.startsWith('tainted'))item.corrupted=true;
    if(id==='binding')item.rarity='normal';
    s.inventory.push(item);
    const result=perform(s,'craft',{id:item.id,currency:id,confirm:true});
    assert.ok(result.ok,`${id}: ${result.message}`);
    assert.ok(item.sockets?.colors.length>0,id);
  }
});

test('new equipment rolls real sockets on socketable slots, and equipped gems derive combat from real sockets',()=>{
  const s=createGame('scion',517);s.level=100;s.currency.vaal=100;
  const before=getStats(s),forged=structuredClone(s);
  Object.assign(forged.equipment.weapon,{sockets:socketLayoutWithMainLink(['白','白','白'])});
  assert.equal(getStats(forged).dps,0,'an empty main socket does not keep the character skill active');
  assert.notEqual(getStats(forged).dps,before.dps);
  for(const slot of SLOTS){
    const item=generateItem(s,85,'rare',slot.id);s.inventory.push(item);
    if(['belt','amulet','ring1','ring2'].includes(slot.id)||(slot.id==='offhand'&&!item.sockets)){
      assert.ok(!('sockets' in item),slot.id+' has no sockets in PoE'); // jewellery, and quivers when offhand rolls one
    }else{
      assert.ok(item.sockets.colors.length>0,slot.id+' rolls sockets');
      assert.ok(item.sockets.gemIds.every(id=>id===null),slot.id+' starts empty');
    }
    assert.ok(perform(s,'craft',{id:item.id,currency:'vaal',confirm:true}).ok);
    for(const key of ['links','colors'])assert.ok(!(key in item),slot.id+'/'+key);
  }
  assert.doesNotThrow(()=>deserializeGame(serializeGame(s)));
  const old=structuredClone(s);old.version=5;assert.throws(()=>deserializeGame(serializeGame(old)),/版本/);
});
