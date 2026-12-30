import test from 'node:test';
import assert from 'node:assert/strict';
import {SLOTS} from '../src/core/data.mjs';
import {createGame,generateItem,getStats,perform,lootReplacementTarget,bulkSalvagePlan,claimOffline,advanceGame,deserializeGame,serializeGame} from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {socketLayoutWithMainLink} from './socket-fixtures.mjs';

test('overflow replacement selects only weaker, unprotected generated items in the same slot',()=>{
  const s=createGame('ranger',101),slot='helmet';
  const make=(level=1)=>generateItem(s,level,'normal',slot);
  const protectedItem=make();protectedItem.drop=true;protectedItem.protected=true;
  const crafted=make();crafted.drop=true;crafted.prefixes=[{crafted:true}];
  const legacy=make();legacy.drop=false;
  const otherSlot=generateItem(s,1,'normal','gloves');otherSlot.drop=true;
  const weakest=make();weakest.drop=true;
  const incoming=make(2);
  assert.equal(lootReplacementTarget([protectedItem,crafted,legacy,otherSlot,weakest],incoming),4);
  assert.equal(lootReplacementTarget([weakest],make()),-1,'equal-potential drops do not evict each other');
});

test('protection toggles on bag and equipped items and blocks direct salvage atomically',()=>{
  const s=createGame('ranger',103),item=generateItem(s,10,'rare','helmet');s.inventory=[item];
  assert.equal(perform(s,'protect',{id:item.id}).ok,true);assert.equal(item.protected,true);
  const plan=bulkSalvagePlan(s);assert.deepEqual(plan,{ids:[],count:0,protected:1,equipped:0,socketed:0,gains:{},recipes:[],gainsText:''});
  const before=structuredClone(s);
  assert.equal(perform(s,'salvage',{id:item.id}).ok,false);assert.deepEqual(s,before);
  const bulkBefore=structuredClone(s);assert.equal(perform(s,'salvage-bulk',{ids:[item.id]}).ok,false);assert.deepEqual(s,bulkBefore);
  const equipped=s.equipment.weapon;assert.equal(perform(s,'protect',{id:equipped.id}).ok,true);assert.equal(equipped.protected,true);
  assert.equal(perform(s,'protect',{id:item.id}).ok,true);assert.equal(item.protected,false);
  assert.equal(perform(s,'salvage',{id:item.id}).ok,true);
});

test('bulk preview by rarity includes crafted/unique, filters protected/equipped; confirmation revalidates atomically',()=>{
  const s=createGame('ranger',107);
  const eligibleA=generateItem(s,8,'normal','helmet');
  const eligibleB=generateItem(s,12,'rare','body');
  const protectedItem=generateItem(s,10,'magic','gloves');protectedItem.protected=true;
  const crafted=generateItem(s,10,'rare','boots');crafted.drop=false;
  const unique=generateItem(s,20,'unique','ring1');
  s.inventory=[eligibleA,eligibleB,protectedItem,crafted,unique];
  const plan=bulkSalvagePlan(s,{rarity:'all',slot:'all',ids:[...s.inventory.map(i=>i.id),s.equipment.weapon.id]});
  assert.deepEqual(plan.ids,[eligibleA.id,eligibleB.id,crafted.id,unique.id]);assert.equal(plan.count,4);
  assert.equal('gold' in plan,false);
  assert.equal(plan.protected,1);assert.equal(plan.equipped,1);

  assert.equal(perform(s,'protect',{id:eligibleA.id}).ok,true);
  const before=structuredClone(s),currency={...s.currency};
  const rejected=perform(s,'salvage-bulk',{ids:plan.ids});
  assert.equal(rejected.ok,false);assert.match(rejected.message,/已锁定/);assert.deepEqual(s,before,'a stale snapshot must not partially consume the remaining eligible item');

  perform(s,'protect',{id:eligibleA.id});
  const ok=perform(s,'salvage-bulk',{ids:plan.ids});assert.equal(ok.ok,true);
  assert.ok(s.currency['alteration-shard']>currency['alteration-shard'],'bulk vendor sale pays shards');assert.equal(s.inventory.some(i=>plan.ids.includes(i.id)),false);
  assert.equal(s.inventory.includes(protectedItem),true);assert.equal(s.inventory.includes(crafted),false);assert.equal(s.inventory.includes(unique),false);
});

test('offline loot report counts final retained drop IDs and matches online state exactly',()=>{
  const offline=createGame('duelist',109);offline.level=100;
  for(const {id} of SLOTS)offline.equipment[id]=generateItem(offline,100,'rare',id,id==='weapon'?'sword':undefined);
  // Cyclone is a discarded movement gem (2026-12-25 scope) and the legacy
  // skillId field no longer drives combat; socket Cleave for real.
  equipGemAttributes(offline);
  offline.equipment.weapon.sockets=socketLayoutWithMainLink(['白']);
  offline.skillId='cleave';
  const cleave=createGemInstance(offline,'cleave',{level:20});
  assert.ok(perform(offline,'gem-socket',{slot:'weapon',index:0,id:cleave.id}).ok);
  offline.playerHp=getStats(offline).maxHp;offline.autoFlask=false;offline.running=true;
  // 本用例测报告计数口径（满包溢出全出售）；T2 溢出保护另有专项，
  // 关掉它免得 T2 传奇记 protected 后 salvaged<drops 语义漂移。
  offline.filterProtect=false;
  for(let n=0;n<offline.inventoryLimit;n++){ // bag limit 192 (8 pages): fill it so drops overflow
    const slot=SLOTS[n%SLOTS.length].id,item=generateItem(offline,1,'normal',slot);item.drop=true;item.protected=true;offline.inventory.push(item);
  }
  const online=structuredClone(offline),beforeDrops=offline.lootStats.drops;
  const report=claimOffline(offline,120);
  for(let frame=0;frame<480;frame++)advanceGame(online,.25);
  assert.deepEqual(offline,online);
  assert.equal(report.items,0);assert.ok(report.drops>0);assert.equal(report.drops,offline.lootStats.drops-beforeDrops);
  assert.equal(report.retained,0,'retained counts new drops still in the bag, not every temporary insertion');
  assert.equal(report.salvaged,report.drops);assert.equal(report.replacements,0);assert.ok(report.protected>=report.drops);

  const paused=createGame('ranger',113),snapshot=structuredClone(paused),none=claimOffline(paused,120);
  assert.deepEqual(paused,snapshot);assert.equal(none.drops,0);assert.equal(none.retained,0);assert.equal(none.items,0);assert.equal(none.seconds,0);
});

test('optional loot counters and item protection markers are validated without save migration',()=>{
  const original=createGame('ranger',127),legacy=structuredClone(original);delete legacy.lootStats;
  const restored=deserializeGame(serializeGame(legacy));assert.equal(Object.hasOwn(restored,'lootStats'),false);
  const badProtection=structuredClone(original);badProtection.equipment.weapon.protected='yes';
  assert.throws(()=>deserializeGame(serializeGame(badProtection)),/保护标记/);
  const badStats=structuredClone(original);badStats.lootStats.protected=1.5;
  assert.throws(()=>deserializeGame(serializeGame(badStats)),/掉落统计/);
});
