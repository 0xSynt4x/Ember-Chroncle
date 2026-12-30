import test from 'node:test';
import assert from 'node:assert/strict';
import {SLOTS,ZONES} from '../src/core/data.mjs';
import {advanceGame,claimOffline,createGame,deserializeGame,generateItem,perform,serializeGame} from '../src/core/engine.mjs';
import {affixesHaveGroupConflict} from '../src/items/affix-groups.mjs';
import {pobMod,pobModsForItem,validatePobMod} from '../src/items/pob-mods.mjs';
import {affixes} from '../src/items/source-mods.mjs';

const reload=s=>deserializeGame(serializeGame(s));
function campaign(zoneId=0){
  const s=createGame('scion',581097);
  s.level=100;
  s.zoneId=s.highestZone=zoneId;
  s.running=true;
  s.autoAdvance=false;
  return s;
}

function checkExplicit(item){
  const all=affixes(item);
  if(item.rarity==='rare')assert.ok(all.length>=4&&all.length<=6);
  assert.equal(affixesHaveGroupConflict(all,a=>pobMod(a.id)),false);
  const pool=pobModsForItem(item);
  for(const side of ['prefixes','suffixes']){
    assert.ok(item[side].length<=(item.rarity==='magic'?1:3));
    for(const affix of item[side]){
      const def=pool.find(d=>d.id===affix.id);
      assert.ok(def&&def.source==='explicit'&&def.weight>0,affix.id);
      assert.equal(def.side,side);
      assert.equal(def.tier,affix.tier);
      assert.equal(def.group,affix.group);
      assert.ok(def.level<=item.level);
      assert.equal(Object.hasOwn(affix,'zone'),false);
      assert.equal(affix.influence,undefined);
      assert.ok(validatePobMod(item,side,affix));
    }
  }
}

test('an hour of campaign drops matches offline progression and reloads with ordinary PoB groups',()=>{
  const start=campaign();
  assert.ok(perform(start,'lootFilter',{action:'import',text:'Hide\n    Rarity <= Magic'}).ok);
  const online=reload(start),offline=reload(start);
  advanceGame(online,3600);
  claimOffline(offline,3600);
  assert.ok(online.kills>0);
  assert.ok(online.inventory.some(item=>item.rarity==='rare'));
  for(const key of ['inventory','seed','kills','lootStats','gold','currency']){
    assert.deepEqual(offline[key],online[key],key);
  }
  assert.deepEqual(reload(offline).inventory,online.inventory);
  for(const item of online.inventory.filter(i=>i.rarity==='rare'))checkExplicit(item);
});

test('each campaign boss drops ordinary rare affixes within the area item-level range',()=>{
  for(const zone of ZONES){
    const s=campaign(zone.id);
    // Fast-forward to a third boss kill and use the engine's loot and inventory path.
    for(let attempt=0;attempt<400&&!s.inventory.some(i=>i.rarity==='rare');attempt++){
      s.zoneKills[zone.id]=attempt*20+19; // 剧情每20场首领
      s.bossKills=attempt*3+2;
      advanceGame(s,.25);
      assert.ok(s.enemy?.isBoss,zone.name);
      s.enemy.hp=0;
      advanceGame(s,.25);
    }
    const rare=s.inventory.find(i=>i.rarity==='rare');
    assert.ok(rare?.drop,zone.name);
    assert.ok(rare.level>=zone.level&&rare.level<=zone.level+3,zone.name);
    checkExplicit(rare);
    assert.deepEqual(reload(s).inventory,s.inventory,zone.name);
  }
});

test('the same seed, slot and item level produce identical rolls and RNG progress across zones',()=>{
  function sequence(zoneId){
    const s=campaign(zoneId);
    const items=[];
    for(const {id} of SLOTS)for(const level of [1,60,85,100]){
      const item=generateItem(s,level,'rare',id);
      checkExplicit(item);
      items.push(item);
    }
    return {items,seed:s.seed};
  }
  const reference=sequence(0);
  for(const zone of ZONES.slice(1))assert.deepEqual(sequence(zone.id),reference,zone.name);
});

test('a forged zone, source id, side, group or roll fails on load',()=>{
  const original=campaign();
  original.inventory=[generateItem(original,100,'rare','ring1')];
  assert.deepEqual(reload(original).inventory,original.inventory);
  for(const forge of [
    a=>a.zone=0,a=>a.zone=11,a=>a.id='region-rootbound',a=>a.group='region',
    a=>a.values[0]=1e9,a=>a.stat='invented',a=>a.tier++,
    (a,item)=>{item.prefixes=[];item.suffixes=[a];},
  ]){
    const s=structuredClone(original),[item]=s.inventory;
    forge(item.prefixes[0],item);
    assert.throws(()=>reload(s),/词缀/,String(forge));
  }
});

test('divine rerolls preserve every source identity after moving to a different area',()=>{
  const s=campaign();
  
  s.currency.divine=SLOTS.length;
  s.inventory=SLOTS.map(({id})=>generateItem(s,100,'rare',id));
  const identity=item=>affixes(item).map(({value,values,...rest})=>rest);
  s.zoneId=s.highestZone=ZONES.at(-1).id;
  let changed=false;
  for(const item of s.inventory){
    const before=structuredClone(item);
    const result=perform(s,'craft',{id:item.id,currency:'divine'});
    assert.ok(result.ok,result.message);
    assert.deepEqual(identity(item),identity(before));
    checkExplicit(item);
    changed ||= affixes(item).some((a,i)=>a.values.some((value,j)=>value!==affixes(before)[i].values[j]));
  }
  assert.ok(changed);
  assert.equal(s.currency.divine,0);
  assert.deepEqual(reload(s).inventory,s.inventory);
});
