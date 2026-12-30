import test from 'node:test';
import assert from 'node:assert/strict';
import {ITEM_BASES,ITEM_BASE_SOURCE,applyBase,rollImplicits,validateBase} from '../src/items/item-bases.mjs';
import {createGame,generateItem,getStats,perform,advanceGame,claimOffline,serializeGame,deserializeGame,random} from '../src/core/engine.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {gearStats} from '../src/items/equipment-stats.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';

const def=name=>ITEM_BASES.find(b=>b.english===name);
const finite=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max;
function item(s,name,slot){const b=def(name),i=generateItem(s,30,'normal',slot||b.slot,b.weaponType);return applyBase(i,b,()=>.5);}

test('every selected PoE1 base retains source properties and exact implicit bounds',()=>{
  const s=createGame('scion',12);
  assert.equal(ITEM_BASES.length,ITEM_BASE_SOURCE.baseCount);
  for(const b of ITEM_BASES)for(const rng of [()=>0,()=>.999999]){
    const i=generateItem(s,100,'normal',b.slot==='ring'?'ring1':b.slot,b.weaponType);
    applyBase(i,b,rng);assert.doesNotThrow(()=>validateBase(i,finite),b.english);
    const plain=structuredClone(i);i.level=1;assert.deepEqual(i.implicits,plain.implicits,'implicit values never scale with item level');
    if(!b.implicits.length)assert.equal(i.implicit,null);
  }
  assert.deepEqual(rollImplicits(def('Coral Ring'),()=>0).map(a=>[a.stat,a.value,a.min,a.max]),[['maxHp',20,20,30]]);
  assert.deepEqual(rollImplicits(def('Iron Ring')).map(a=>[a.stat,a.value]),[['attackMin',1],['attackMax',4]]);
  assert.equal(rollImplicits(def('Moonstone Ring'))[0].stat,'castSpeed');
  const invalid=item(s,'Coral Ring','ring1');invalid.implicit.value=25.5;
  assert.throws(()=>validateBase(invalid,finite),/原作范围/,'flat implicit rolls use integer source steps');
  const invalidRatio=item(s,'Moonstone Ring','ring1');invalidRatio.implicit.value=.085;
  assert.throws(()=>validateBase(invalidRatio,finite),/原作范围/,'percentage implicit rolls use whole percentage points');
});

test('jewellery bases grant their own attributes and identical effects in either ring slot',()=>{
  const s=createGame('scion',8);s.level=40;const before=getStats(s),coral=item(s,'Coral Ring','ring1');s.inventory.push(coral);
  perform(s,'equip',{id:coral.id,slot:'ring1'});const left=getStats(s);
  assert.ok(left.maxHp>before.maxHp);perform(s,'unequip',{id:coral.id});perform(s,'equip',{id:coral.id,slot:'ring2'});
  assert.deepEqual(getStats(s),left);
  const amber=item(s,'Amber Amulet');s.inventory.push(amber);perform(s,'equip',{id:amber.id});
  assert.equal(getStats(s).strength-left.strength,25);assert.ok(getStats(s).maxHp>left.maxHp);
  const onyx=item(s,'Onyx Amulet');s.inventory.push(onyx);perform(s,'equip',{id:onyx.id});
  const stats=getStats(s);
  for(const key of ['strength','dexterity','intelligence'])assert.equal(stats[key]-left[key],13,key);
  assert.ok(stats.accuracy>left.accuracy);assert.ok(stats.maxMana>left.maxMana);
});

test('weapon and defence bases affect real speed, damage, block and recharging shield',()=>{
  const s=createGame('scion',7);s.level=40;equipGemAttributes(s,4);
  // Generated weapons have no sockets; without them skill switching fails.
  const socketed=name=>{const i=item(s,name);i.sockets=createSocketLayout(['白','白'],[[0,1]]);return i;};
  s.equipment.weapon=socketed('Driftwood Wand');assert.ok(perform(s,'skill',{skillId:'fireball'}).ok);
  const before=getStats(s),moon=item(s,'Moonstone Ring','ring1');s.inventory.push(moon);perform(s,'equip',{id:moon.id});
  assert.ok(getStats(s).interval<before.interval);assert.ok(getStats(s).dps>before.dps);
  s.equipment.body=item(s,'Simple Robe');s.running=true;s.enemy={name:'不攻击的目标',hp:1e8,maxHp:1e8,damage:0,interval:10,isBoss:false};
  s.attackTimer=-10;advanceGame(s,1);assert.ok(s.barrier>0);assert.ok(getStats(s).barrierMax>0);
  s.equipment.offhand=item(s,'Splintered Tower Shield');assert.equal(getStats(s).block,.24);
  s.equipment.weapon=socketed('Gnarled Branch');assert.ok(perform(s,'skill',{skillId:'fireball'}).ok);assert.equal(getStats(s).spellBlock,.2);
  const low=socketed('Driftwood Wand'),fire=socketed("Goat's Horn");s.equipment.weapon=low;const lowStats=getStats(s);s.equipment.weapon=fire;
  assert.ok(perform(s,'skill',{skillId:'fireball'}).ok);
  assert.equal(getStats(s).gemLayout.mainActive,true);
  assert.ok(getStats(s).fireMin>0);assert.ok(getStats(s).damage>0);assert.notDeepEqual(getStats(s),lowStats);
});

test('new PoB ordinary bases apply supported implicits through real character gear stats',()=>{
  const s=createGame('scion',11);s.level=100;
  const cases=[
    ['Sorrow Mask','maxChaosResistance',.02],
    ['Sorrow Mask','physicalReduction',-.15],
    ['Preserving Gauntlets','block',.03],
    ['Leyline Gloves','manaPct',-.3],
    ['Basemetal Treads','stunThresholdPct',-.2],
    ['Tinker Gloves','trapCooldownRecovery',-.3],
    ['Duskwalk Slippers','movementSpeed',-.1],
  ];
  for(const [english,stat,expected] of cases){
    const base=def(english);
    const gear=generateItem(s,100,'normal',base.slot,base.weaponType);
    applyBase(gear,base,()=>0);
    const fromGear=gearStats(gear,s,false).global[stat]||0;
    const baseMovement=stat==='movementSpeed'?(gear.base.movementSpeed||0):0;
    assert.equal(fromGear-baseMovement,expected,english+' '+stat);
  }
  for(const english of ['Preserving Gauntlets','Guarding Gauntlets','Thwarting Gauntlets']){
    const base=def(english);
    const low=rollImplicits(base,()=>0).find(mod=>mod.stat==='block');
    const high=rollImplicits(base,()=>.999999).find(mod=>mod.stat==='block');
    assert.ok(low&&high,english);
    assert.equal(low.value,low.min,english);
    assert.equal(high.value,high.max,english);
  }
});

test('auto sell is filter-only for real new drops and keeps uniques on Show',()=>{
  const baseline=createGame('ranger',327);baseline.level=100;baseline.running=true;
  const protectedItem=item(baseline,'Coral Ring','ring1');baseline.inventory=[protectedItem];
  const filters=[null,'Hide\n    Rarity Normal','Hide\n    Rarity <= Magic','Hide\n    Rarity <= Rare'];
  const states=filters.map(text=>{const s=structuredClone(baseline);
    if(text)assert.ok(perform(s,'lootFilter',{action:'import',text}).ok);return s;});
  let uniqueDrops=0,normalDrops=0,magicDrops=0,rareDrops=0;
  let uniqueSeed=1;
  for(;;uniqueSeed++){const rng={seed:uniqueSeed};if(random(rng)<.04){random(rng);if(random(rng)<.0005)break;}}
  for(let n=0;n<=1200;n++){
    if(n===1200)for(const s of states)s.seed=uniqueSeed;
    for(const s of states){s.inventory.splice(1);s.enemy={name:'过滤器出售测试',hp:0,maxHp:1,damage:0,interval:2,isBoss:n%2===0};advanceGame(s,.25);}
    const drops=states[0].inventory.slice(1);if(!drops.length)continue;
    for(const drop of drops)({unique:()=>uniqueDrops++,normal:()=>normalDrops++,magic:()=>magicDrops++,rare:()=>rareDrops++}[drop.rarity])();
    for(let index=0;index<states.length;index++){
      const retained=drops.filter(drop=>drop.rarity==='unique'||['normal','magic','rare'].indexOf(drop.rarity)>=index);
      assert.deepEqual(states[index].inventory.slice(1).map(i=>i.rarity),retained.map(i=>i.rarity));
      assert.equal(states[index].inventory[0].id,protectedItem.id);
    }
  }
  assert.ok(normalDrops&&magicDrops&&rareDrops&&uniqueDrops,JSON.stringify({normalDrops,magicDrops,rareDrops,uniqueDrops}));
  assert.ok(states[3].lootStats.salvaged>states[0].lootStats.salvaged);
  for(const s of states)assert.doesNotThrow(()=>deserializeGame(serializeGame(s)));
  const before=structuredClone(states[0]);
  assert.equal(perform(states[0],'autoSalvage',{mode:'rare'}).ok,false);
  assert.equal(perform(states[0],'autoSellTier',{tier:3}).ok,false);
  assert.deepEqual(states[0],before);
});

test('filter auto sell persists and online/offline outcomes match',()=>{
  for(const text of [null,'Hide\n    Rarity Normal','Hide\n    Rarity <= Magic','Hide\n    Rarity <= Rare']){
    const s=createGame('shadow',819);
    if(text)perform(s,'lootFilter',{action:'import',text});
    s.running=true;
    const restored=deserializeGame(serializeGame(s));
    assert.equal(restored.lootFilter.enabled,!!text);
    assert.equal('autoSalvage' in restored,false);
    assert.equal('autoSellTier' in restored,false);
    const online=structuredClone(restored);claimOffline(restored,120);
    for(let frame=0;frame<480;frame++)advanceGame(online,.25);
    assert.deepEqual(restored,online);
  }
});

test('current base snapshots retain crafted identity and reject missing base identity without migration',()=>{
  const s=createGame('ranger',12),ring=item(s,'Coral Ring','ring1');s.inventory=[ring];ring.quality=12;ring.corrupted=true;ring.mirrored=true;
  const restored=deserializeGame(serializeGame(s));assert.deepEqual(restored.inventory,s.inventory);
  const second=deserializeGame(serializeGame(restored));assert.deepEqual(second.inventory,restored.inventory);
  const missing=structuredClone(s);delete missing.inventory[0].baseId;assert.throws(()=>deserializeGame(serializeGame(missing)),/基底/);
  const legacy=structuredClone(s);legacy.autoSalvage='rare';legacy.autoSellTier=3;
  const cleaned=deserializeGame(serializeGame(legacy));
  assert.equal('autoSalvage' in cleaned,false);assert.equal('autoSellTier' in cleaned,false);
});
