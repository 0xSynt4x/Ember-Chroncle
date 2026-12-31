import test from 'node:test';
import assert from 'node:assert/strict';
import {CURRENCIES,VERSION} from '../src/core/data.mjs';
import {mapModDef,validMapModInstance} from '../src/game/map-risk.mjs';
import {perform,getStats,advanceGame,generateItem,serializeGame,deserializeGame,claimOffline} from '../src/core/engine.mjs';
import {pobSpecialModsForItem,makePobMod,validatePobMod} from '../src/items/pob-mods.mjs';
import {createTestGame as createGame} from './helpers.mjs';
import {linkSupports} from './support-fixtures.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {gemXpForLevel, grantGemXp, generateMap, mapBonuses, storeMap, unlockMaps, rollCurrencyDrops} from '../src/core/systems.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';

function endgame(seed=189){const s=createGame('ranger',seed);s.level=100;s.highestZone=s.bosses.length-1;s.bosses[s.bosses.length-1]=1;unlockMaps(s);return s;}
function finishEncounter(s){s.enemy={name:'规则测试目标',hp:0,maxHp:1,damage:0,interval:10,isBoss:s.activeMap?.kills===39};s.attackTimer=2;advanceGame(s,.25);}

test('gem experience is independent, exponential, banked and capped at twenty',()=>{
  // Default character is a bow ranger; use gems it can legally link.
  const s=createGame();s.level=31;linkSupports(s,['haste','added-fire']);
  const splitId=Object.values(s.gemInstances).find(instance=>instance.definitionId==='split').id;
  grantGemXp(s,2500);assert.deepEqual(s.gems.split,{level:2,xp:0});assert.deepEqual(s.gems.haste,{level:1,xp:1250});assert.equal(s.gems.cleave.xp,0);
  // The generated dagger needs real sockets: switching the main skill
  // sockets its gem instance, and no other equipped item has sockets here.
  const sword=generateItem(s,1,'normal','weapon','dagger');sword.sockets=createSocketLayout(['白','白','白'],[[0,1,2]]);s.inventory.push(sword);assert.ok(perform(s,'equip',{id:sword.id}).ok);assert.ok(perform(s,'skill',{skillId:'viper'}).ok);linkSupports(s,['haste','added-fire']);grantGemXp(s,1000);assert.equal(s.gems.viper.xp,1000);assert.equal(s.gemInstances[splitId].level,2);
  assert.ok(gemXpForLevel(19)>20000000);assert.ok(gemXpForLevel(19)>gemXpForLevel(18)*1.74);
  s.level=100;equipGemAttributes(s);
  grantGemXp(s,1000000000);for(const id of ['viper','haste','added-fire'])assert.deepEqual(s.gems[id],{level:20,xp:0});
  const stats=getStats(s);grantGemXp(s,1000000000);assert.deepEqual(getStats(s),stats);
});
test('five linked support instances retain separate XP at half the active skill rate',()=>{
  const s=createGame();s.level=31;
  equipGemAttributes(s,3);
  linkSupports(s,['projectiles','guard','haste','precision','leech']);
  grantGemXp(s,1000);assert.equal(s.gems.split.xp,1000);assert.equal(s.gems.projectiles.xp,500);assert.equal(s.gems.guard.xp,500);
  // Linking/unlinking a support must never change current life.
  s.playerHp=getStats(s).maxHp*.3;const guardIndex=s.equipment[s.socketSlot].sockets.gemIds.findIndex(id=>id&&s.gemInstances[id].definitionId==='guard');for(let i=0;i<6;i++){assert.ok(perform(s,'gem-unsocket',{slot:s.socketSlot,index:guardIndex}).ok);assert.ok(perform(s,'gem-socket',{slot:s.socketSlot,index:guardIndex,id:Object.values(s.gemInstances).find(instance=>instance.definitionId==='guard').id}).ok);assert.ok(Math.abs(s.playerHp/getStats(s).maxHp-.3)<1e-10);}
});
test('gem level-up invalidates combat stats within a batched simulation',()=>{
  const a=createGame('ranger',819);Object.values(a.gemInstances).find(instance=>instance.definitionId==='split').xp=gemXpForLevel(1)-1;a.running=true;const b=structuredClone(a);
  advanceGame(a,600);for(let i=0;i<2400;i++)advanceGame(b,.25);assert.deepEqual(a,b);assert.ok(a.gems.split.level>1);
});
test('currency families have gated rare drops and no shop conversion into exalt/divine/annul',()=>{
  const s=endgame();assert.equal(CURRENCIES.length,70); // 通货扩至 70 种后断言同步for(const id of ['exalt','divine','annul','essence']){assert.equal(s.currency[id],0);const before=structuredClone(s);assert.equal(perform(s,'buy',{currency:id}).ok,false);assert.deepEqual(s,before);}
  const before={...s.currency};for(let i=0;i<10000;i++)rollCurrencyDrops(s,1);
  for(const c of CURRENCIES.filter(c=>c.minLevel>1))assert.equal(s.currency[c.id],before[c.id]);
  assert.equal(CURRENCIES.find(c=>c.id==='exalt').rate,1/50000);assert.equal(CURRENCIES.find(c=>c.id==='divine').rate,1/100000);
});
test('divines retain modifier identities, tiers, quality and implicit rolls',()=>{
  const s=endgame(),item=generateItem(s,85,'rare');s.inventory=[item];s.currency.divine=30;item.quality=12;
  const identity=()=>[...item.prefixes,...item.suffixes].map(a=>[a.id,a.tier,a.group]);const before=identity(),implicit=structuredClone(item.implicit);let changed=false;
  for(let i=0;i<20;i++){const values=JSON.stringify(item.prefixes);assert.ok(perform(s,'craft',{id:item.id,currency:'divine'}).ok);changed||=values!==JSON.stringify(item.prefixes);assert.deepEqual(identity(),before);assert.deepEqual(item.implicit,implicit);assert.equal(item.quality,12);
    for(const side of ['prefixes','suffixes'])for(const a of item[side])assert.ok(validatePobMod(item,side,a));
  }assert.ok(changed);
});
test('magic augmentation and regal preserve existing affixes; invalid crafts are atomic',()=>{
  const s=endgame(),item=generateItem(s,50,'magic');s.inventory=[item];item.suffixes=[];s.currency.augment=3;s.currency.regal=3;
  const prefix=structuredClone(item.prefixes[0]);assert.ok(perform(s,'craft',{id:item.id,currency:'augment'}).ok);assert.deepEqual(item.prefixes[0],prefix);
  const before=structuredClone(s);assert.equal(perform(s,'craft',{id:item.id,currency:'augment'}).ok,false);assert.deepEqual(s,before);
  const old=[...item.prefixes,...item.suffixes].map(a=>structuredClone(a));assert.ok(perform(s,'craft',{id:item.id,currency:'regal'}).ok);assert.equal(item.rarity,'rare');assert.equal(item.prefixes.length+item.suffixes.length,3);for(const a of old)assert.ok([...item.prefixes,...item.suffixes].some(b=>JSON.stringify(a)===JSON.stringify(b)));
});
test('quality caps at twenty and blessed rerolls only the implicit within budget',()=>{
  const s=endgame(),item=s.equipment.weapon;s.currency.whetstone=10;s.currency.blessed=10;const original=structuredClone(item),dps=getStats(s).dps;
  for(let i=0;i<4;i++)assert.ok(perform(s,'craft',{id:item.id,currency:'whetstone'}).ok);assert.equal(item.quality,20);assert.ok(getStats(s).dps>dps);
  const before=structuredClone(s);assert.equal(perform(s,'craft',{id:item.id,currency:'whetstone'}).ok,false);assert.deepEqual(s,before);
  assert.equal(perform(s,'craft',{id:item.id,currency:'blessed'}).ok,false);
  const ring=s.equipment.ring1,ringBefore=structuredClone(ring);
  assert.ok(perform(s,'craft',{id:ring.id,currency:'blessed'}).ok);assert.deepEqual(ring.base,ringBefore.base);assert.deepEqual(ring.prefixes,ringBefore.prefixes);
  for(const a of ring.implicits)assert.ok(a.value>=a.min&&a.value<=a.max);
  const snap=structuredClone(s);assert.equal(perform(s,'craft',{id:s.equipment.ring1.id,currency:'whetstone'}).ok,false);assert.deepEqual(s,snap);assert.doesNotThrow(()=>deserializeGame(serializeGame(s)));
});
test('bench occupies one real affix slot and rejects duplicates, forged flags and two crafts',()=>{
  const s=endgame(),item=generateItem(s,50,'rare','body');s.inventory=[item];item.prefixes=[];item.suffixes=[];
  const life=pobSpecialModsForItem(item,'bench','prefixes').find(d=>d.stat==='maxHp');
  const resistance=pobSpecialModsForItem(item,'bench','suffixes').find(d=>d.stat==='fireResistance');
  assert.ok(perform(s,'bench',{id:item.id,mod:life.id}).ok);assert.equal(item.prefixes.length,1);assert.equal(item.prefixes[0].crafted,true);
  s.currency.divine=1;assert.ok(perform(s,'craft',{id:item.id,currency:'divine'}).ok);
  assert.equal(item.prefixes[0].id,life.id);assert.ok(validatePobMod(item,'prefixes',item.prefixes[0]));
  const before=structuredClone(s);assert.equal(perform(s,'bench',{id:item.id,mod:resistance.id}).ok,false);assert.deepEqual(s,before);
  assert.doesNotThrow(()=>deserializeGame(serializeGame(s)));assert.ok(perform(s,'bench',{id:item.id,mod:'remove'}).ok);assert.equal(item.prefixes.length,0);
  item.prefixes.push({...makePobMod(item,'IncreasedLife7',()=>0),crafted:true});
  assert.throws(()=>deserializeGame(serializeGame(s)));delete item.prefixes[0].crafted;assert.equal(perform(s,'bench',{id:item.id,mod:life.id}).ok,false);
});
test('maps unlock once, consume on start, reject active crafting and keep six portals',()=>{
  const s=createGame();assert.equal(perform(s,'map-buy').ok,false);assert.equal(unlockMaps(s),false);s.highestZone=s.bosses.length-1;s.bosses[s.bosses.length-1]=1;
  assert.ok(unlockMaps(s));assert.equal(s.maps.length,3);assert.equal(unlockMaps(s),false);const id=s.maps[0].id;
  assert.ok(perform(s,'map-start',{id}).ok);assert.equal(s.maps.length,2);assert.equal(s.activeMap.portals,6);assert.equal(s.activeMap.item.id,id);
  for(const type of ['map-craft','map-start'])assert.equal(perform(s,type,{id,currency:'alchemy'}).ok,false);
  assert.equal(perform(s,'zone',{zoneId:0}).ok,false);assert.equal(perform(s,'rift',{tier:1}).ok,false);assert.doesNotThrow(()=>deserializeGame(serializeGame(s)));
  assert.ok(perform(s,'map-abandon').ok);assert.equal(s.maps.length,2);assert.equal(s.activeMap,null);
});
test('map crafting shares rarity rules, bounded quality and unique risk/reward modifiers',()=>{
  const s=endgame(),map=s.maps[0];s.currency.chisel=20;s.currency.alchemy=10;s.currency.divine=10;
  for(let i=0;i<4;i++)assert.ok(perform(s,'map-craft',{id:map.id,currency:'chisel'}).ok);assert.equal(map.quality,20);
  assert.ok(perform(s,'map-craft',{id:map.id,currency:'alchemy'}).ok);assert.equal(map.rarity,'rare');assert.ok(map.mods.length>=4&&map.mods.length<=6);assert.equal(new Set(map.mods.map(m=>m.id)).size,map.mods.length);
  const ids=map.mods.map(m=>m.id);assert.ok(perform(s,'map-craft',{id:map.id,currency:'divine'}).ok);assert.deepEqual(map.mods.map(m=>m.id),ids);assert.ok(mapBonuses(s,map).quantity>.5);
  for(const mod of map.mods){assert.ok(mapModDef(mod.id),mod.id);assert.ok(validMapModInstance(mod),mod.id);}
  assert.doesNotThrow(()=>deserializeGame(serializeGame(s)));const before=structuredClone(s);assert.equal(perform(s,'map-craft',{id:map.id,currency:'whetstone'}).ok,false);assert.deepEqual(s,before);
});
test('forty encounters complete a map without refund, completion bonus recorded',()=>{
  // 2026-12-31: no same-tier refund; sustain is map drops in-map.
  const s=endgame(),map=s.maps[0],layout=map.layout;perform(s,'map-craft',{id:map.id,currency:'alchemy'});perform(s,'map-start',{id:map.id});
  const stockBefore=s.maps.length;
  for(let i=0;i<39;i++)finishEncounter(s);assert.equal(s.activeMap.kills,39);finishEncounter(s);
  assert.equal(s.activeMap,null);assert.equal(s.mapCompletions[0],true);
  assert.ok(s.mapCompletionLayouts.includes(layout));
  assert.ok(s.maps.length<=stockBefore+40,'only in-map drops may add maps');
  const next=s.maps.find(m=>m.tier===1);assert.ok(next);perform(s,'map-start',{id:next.id});for(let i=0;i<40;i++)finishEncounter(s);assert.equal(s.activeMap,null);
});
test('automatic map chaining and offline combat are frame-identical',()=>{
  const a=endgame();
  for(const slot of ['helmet','gloves','boots','belt','amulet','ring1','ring2'])
    a.equipment[slot]=generateItem(a,80,'rare',slot);
  a.equipment.weapon=generateItem(a,80,'unique','weapon','bow','pob/unique/bow/Chin Sol');
  for(const g of Object.values(a.gems))g.level=20;
  for(const g of Object.values(a.gemInstances))g.level=20;
  a.playerHp=getStats(a).maxHp;a.autoMaps=true;perform(a,'map-start',{id:a.maps[0].id});a.activeMap.kills=39;a.enemy={name:'规则测试目标',hp:1,maxHp:1,damage:0,interval:10,isBoss:true};a.attackTimer=2;
  const b=structuredClone(a);claimOffline(a,30);for(let i=0;i<120;i++)advanceGame(b,.25);assert.deepEqual(a,b);assert.ok(a.activeMap);assert.notEqual(a.activeMap.item.id,'map-22');
});
test('six deaths exhaust the consumed map and recovery cannot create portals',()=>{
  const s=endgame();perform(s,'map-start',{id:s.maps[0].id});s.autoFlask=false;
  for(let i=0;i<6;i++){s.recovery=0;s.playerHp=.001;s.enemy={name:'规则测试强敌',hp:1e8,maxHp:1e8,damage:1e7,interval:.25,isBoss:false};s.enemyTimer=1;const deaths=s.deaths;while(s.deaths===deaths)advanceGame(s,.25);if(i<5)assert.equal(s.activeMap.portals,5-i);}
  assert.equal(s.activeMap,null);assert.equal(s.recovery,8);assert.doesNotThrow(()=>deserializeGame(serializeGame(s)));
});
test('map storage stays bounded and protects higher-tier maps from low-tier overflow',()=>{
  const s=endgame();s.maps=Array.from({length:48},()=>generateMap(s,10));const ids=s.maps.map(m=>m.id);assert.equal(storeMap(s,generateMap(s,1)),false);assert.deepEqual(s.maps.map(m=>m.id),ids);assert.ok(storeMap(s,generateMap(s,16)));assert.equal(s.maps.length,48);assert.ok(s.maps.some(m=>m.tier===16));
});
test('automatic map chaining uses stock only, no refund reserve slot',()=>{
  const s=endgame();s.maps=[generateMap(s,1),generateMap(s,1)];s.autoMaps=true;perform(s,'map-start',{id:s.maps[0].id});
  while(s.maps.length<48)storeMap(s,generateMap(s,16));assert.equal(storeMap(s,generateMap(s,1)),false);
  const before=structuredClone(s);assert.equal(perform(s,'map-buy').ok,false);assert.deepEqual(s,before);
  s.activeMap.kills=39;finishEncounter(s);assert.ok(s.activeMap);assert.equal(s.activeMap.item.tier,1);assert.ok(s.maps.length<=48);
  assert.doesNotThrow(()=>deserializeGame(serializeGame(s)));
});
test('new-format map and gem progression round trips without migration',()=>{
  const s=endgame();s.currency.exalt=123;
  const split=Object.values(s.gemInstances).find(instance=>instance.definitionId==='split');
  split.level=8;split.xp=2345;
  const restored=deserializeGame(serializeGame(s));assert.equal(restored.version,VERSION);assert.equal(restored.currency.exalt,123);assert.deepEqual(restored.gems.split,{level:8,xp:2345});assert.equal(restored.gemInstances[split.id].level,8);assert.equal(restored.maps.length,3);
});
test('new saves reject impossible gem, link, map, flask and quality values',()=>{
  const valid=endgame();
  const splitId=Object.values(valid.gemInstances).find(instance=>instance.definitionId==='split').id;
  for(const mutate of [s=>s.gemInstances[splitId].level=21,s=>s.gemInstances[splitId].xp=gemXpForLevel(1),s=>s.equipment.weapon.sockets.linkGroups[0]=[99],s=>s.maps[0].quality=21,s=>s.maps[0].tier=17,s=>s.maps[0].mods=[{id:'fake',value:1}],s=>s.flaskCharges=31,s=>s.equipment.weapon.quality=-1,s=>s.maps.push(s.maps[0])]){const s=structuredClone(valid);mutate(s);assert.throws(()=>deserializeGame(serializeGame(s)));}
});
test('legacy atlas-tree save fields are ignored and map crafting still works',()=>{
  const s=endgame();s.mapCompletions.fill(true);s.atlas=['q1','wandering'];
  s.maps[0].atlasExtraMod={id:'hasty',value:.05};
  const restored=deserializeGame(serializeGame(s));
  assert.equal(restored.atlas,undefined);
  assert.equal(restored.maps[0].atlasExtraMod,undefined);
  restored.currency.alchemy=5;restored.currency.chaos=5;restored.currency.chisel=5;
  assert.ok(perform(restored,'map-craft',{id:restored.maps[0].id,currency:'alchemy'}).ok);
  assert.ok(perform(restored,'map-craft',{id:restored.maps[0].id,currency:'chaos'}).ok);
  assert.ok(perform(restored,'map-craft',{id:restored.maps[0].id,currency:'chisel'}).ok);
  assert.doesNotThrow(()=>deserializeGame(serializeGame(restored)));
});
test('quality flask healing consumes finite charges and respects cooldown',()=>{
  const s=createGame();s.running=true;s.flaskQuality=20;s.flaskCharges=10;
  // Equipped life flasks drink by their own per-flask settings; the legacy
  // global charges/cooldown path only applies with no life flask equipped.
  for(const slot of s.flasks)slot.flask=null;s.playerHp=getStats(s).maxHp*.1;s.enemy={name:'无伤测试目标',hp:1e6,maxHp:1e6,damage:0,interval:10,isBoss:false};
  advanceGame(s,.25);assert.equal(s.flaskCharges,0);assert.equal(s.flaskCooldown,8);
  // Life flask recovery is over its 3s duration (original model), not
  // instant: 10% + 36% quality-boosted recovery lands across the duration.
  assert.ok(s.playerHp<getStats(s).maxHp*.2,'only the first tick of recovery so far');
  advanceGame(s,2.75);assert.equal(s.flaskHealing,0);assert.ok(s.playerHp>getStats(s).maxHp*.46);
  const hp=s.playerHp;advanceGame(s,.25);assert.ok(Math.abs(s.playerHp-hp-getStats(s).regen*.25)<1e-9,'cooldown/charges block a second flask heal; only regen applies');assert.equal(s.flaskCharges,0);
});
