import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,claimOffline,createGame,generateItem,getStats,perform} from '../src/core/engine.mjs';
import {gemXpForLevel,grantGemXp} from '../src/core/systems.mjs';
import {gemRequirementReason} from '../src/skills/gem-levels.mjs';
import {ITEM_BASES,applyBase} from '../src/items/item-bases.mjs';
import {makePobMod} from '../src/items/pob-mods.mjs';

function setViperProgress(s,level,xp=0){
  const instance=Object.values(s.gemInstances).find(gem=>gem.definitionId==='viper');
  assert.ok(instance,'viper gem instance is required');
  instance.level=level;
  instance.xp=xp;
  s.gems.viper={level,xp};
}

function dexterityRing(s){
  const base=ITEM_BASES.find(item=>item.english==='Iron Ring');
  const item=generateItem(s,11,'normal','ring1');
  applyBase(item,base);
  item.rarity='rare';
  item.prefixes=[];
  item.suffixes=[makePobMod(item,'Dexterity2',()=>.99999)];
  assert.ok(item.suffixes[0]);
  s.inventory.push(item);
  return item;
}

test('shadow idle combat holds the attribute-gated gem upgrade and keeps killing',()=>{
  const s=createGame('shadow',42);
  // Preset to just below the dexterity-gated level: a fresh character no
  // longer earns enough gem XP in the starting zone to reach the gate by
  // idling (experience multiplier decays as it outlevels the zone), so the
  // old four-hour grind asserted pacing numbers instead of the hold itself.
  s.level=16;s.zoneId=19;s.highestZone=19;
  setViperProgress(s,4,gemXpForLevel(4)-2);
  assert.ok(perform(s,'toggle').ok);
  advanceGame(s,900);

  const heldGem=s.gems.viper;
  const stats=getStats(s);
  assert.equal(heldGem.level,4);
  assert.equal(heldGem.xp,gemXpForLevel(heldGem.level)-1);
  assert.equal(gemRequirementReason(s,'viper',stats,heldGem.level+1),'敏捷 31，当前 23');
  assert.ok(stats.gemLayout.mainActive);
  assert.ok(s.kills>20,`expected idle kills to continue, got ${s.kills}`);
});

test('equipping attribute gear allows a held gem to level and stay active',()=>{
  const s=createGame('shadow',43);
  s.level=16;
  setViperProgress(s,4,gemXpForLevel(4)-1);
  grantGemXp(s,1,getStats(s));
  assert.equal(s.gems.viper.level,4);
  assert.equal(s.gems.viper.xp,gemXpForLevel(4)-1);
  const ring=dexterityRing(s);
  assert.ok(perform(s,'equip',{id:ring.id,slot:'ring1'}).ok);
  assert.ok(getStats(s).dexterity>=31);
  grantGemXp(s,1,getStats(s));
  assert.equal(s.gems.viper.level,5);
  assert.ok(getStats(s).gemLayout.mainActive);
});

test('manual attribute gear removal still pauses an over-requirement gem online and offline',()=>{
  const online=createGame('shadow',44);
  online.level=16;
  setViperProgress(online,5);
  const ring=dexterityRing(online);
  assert.ok(perform(online,'equip',{id:ring.id,slot:'ring1'}).ok);
  const slotIds=[ring.id];
  assert.ok(getStats(online).gemLayout.mainActive);
  const offline=structuredClone(online);
  assert.ok(perform(online,'toggle').ok);
  assert.ok(perform(offline,'toggle').ok);
  for(const id of slotIds){
    assert.ok(perform(online,'unequip',{id}).ok);
    assert.ok(perform(offline,'unequip',{id}).ok);
  }
  assert.equal(getStats(online).gemLayout.mainActive,false);
  assert.equal(getStats(online).gemLayout.mainReason,'敏捷 31，当前 23');
  advanceGame(online,60);
  claimOffline(offline,60);
  for(const key of ['level','xp','kills','seed','playerHp','enemy','gems','gemInstances'])
    assert.deepEqual(offline[key],online[key],key);
  assert.deepEqual(getStats(offline).gemLayout.mainActive,getStats(online).gemLayout.mainActive);
});
