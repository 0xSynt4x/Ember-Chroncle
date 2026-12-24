import test from 'node:test';
import assert from 'node:assert/strict';
import {SLOTS} from '../src/core/data.mjs';
import {createGame,generateItem,getStats,serializeGame,deserializeGame} from '../src/core/engine.mjs';
import {applyBase,basesFor} from '../src/items/item-bases.mjs';
import {affixesHaveGroupConflict} from '../src/items/affix-groups.mjs';
import {pobMod,pobModsForItem,pobModText,makePobMod,validatePobMod} from '../src/items/pob-mods.mjs';

const reload=s=>deserializeGame(serializeGame(s));
const forSlot=slot=>new Set(basesFor(slot).flatMap(base=>pobModsForItem({baseId:base.id,level:100}).map(d=>d.id)));

test('explicit affixes diversify real stats while both ring slots share the same source pool',()=>{
  const slots=SLOTS.map(({id})=>[id,forSlot(id)]);
  const ids=new Set(slots.flatMap(([,mods])=>[...mods]));
  const defs=Array.from(ids,pobMod);
  assert.equal(ids.size,1155);
  assert.equal(defs.filter(d=>d.side==='prefixes').length,692);
  assert.ok(new Set(defs.map(d=>d.stat)).size>=70);
  assert.deepEqual(forSlot('ring1'),forSlot('ring2'));
  assert.equal(new Set(slots.map(([,mods])=>[...mods].sort().join(','))).size,9);
  for(const [a,b] of [['IncreasedLife0','IncreasedLife7'],['FireResist1','FireResist8']]){
    assert.equal(pobMod(a).group,pobMod(b).group);
  }
  for(const [a,b] of [['IncreasedAttackSpeed1','IncreasedCastSpeed1'],['IncreasedLife7','LocalBaseArmourAndLife4'],['FireResist8','AllResistances5']]){
    assert.notEqual(pobMod(a).group,pobMod(b).group);
  }
});

test('source ranks are contiguous on each base and remain stable below the highest unlock',()=>{
  for(const {id} of SLOTS)for(const base of basesFor(id)){
    const item={baseId:base.id,level:100};
    const series=new Map();
    for(const d of pobModsForItem(item)){
      if(!series.has(d.series))series.set(d.series,[]);
      series.get(d.series).push(d);
      for(const range of d.ranges)assert.ok(range.min<=range.max&&range.step>0,d.id);
    }
    for(const tiers of series.values()){
      tiers.sort((a,b)=>a.tier-b.tier);
      for(const [i,d] of tiers.entries()){
        assert.equal(d.tier,i+1,d.id);
        if(i)assert.ok(d.level<=tiers[i-1].level,d.id);
      }
    }
    for(const d of pobModsForItem({...item,level:40})){
      assert.equal(series.get(d.series)[d.tier-1].id,d.id);
      assert.ok(d.level<=40,d.id);
    }
  }
});

test('actual drops use positive-weight entries and unique source groups across 100 levels and both rarities',()=>{
  const s=createGame('scion',7321);s.level=100;s.inventory=[];
  const seen=new Set();
  for(const {id:slot} of SLOTS){
    for(let n=0;n<300;n++){
      const item=generateItem(s,1+n%100,n%3?'rare':'magic',slot);
      const mods=[...item.prefixes,...item.suffixes];
      assert.equal(affixesHaveGroupConflict(mods,a=>pobMod(a.id)),false);
      const pool=pobModsForItem(item);
      for(const side of ['prefixes','suffixes'])for(const a of item[side]){
        assert.ok(pool.some(d=>d.id===a.id&&d.tier===a.tier&&d.weight>0));
        assert.ok(validatePobMod(item,side,a));
        assert.ok(pobModText(a).length);
        seen.add(a.id);
      }
      if(n%50===0)s.inventory.push(item);
    }
  }
  assert.ok(seen.size>500);
  assert.deepEqual(reload(s).inventory,s.inventory);
});

test('local and global gear affect combat, duplicate groups and illegal base tags invalidate saves',()=>{
  const s=createGame('witch',502);s.level=100;
  function equip(slot,name){
    const item=generateItem(s,100,'normal',slot);
    applyBase(item,basesFor(slot).find(b=>b.english===name));
    item.rarity='rare';s.equipment[slot]=item;
    return item;
  }
  const body=equip('body','Simple Robe'),amulet=equip('amulet','Paua Amulet');
  const boots=equip('boots','Rawhide Boots');
  const before=getStats(s);
  const max=(item,id)=>makePobMod(item,id,()=>.999999);
  body.prefixes=[max(body,'LocalIncreasedEnergyShield11')];
  amulet.prefixes=[max(amulet,'SpellDamage5')];amulet.suffixes=[max(amulet,'IncreasedCastSpeed4')];
  boots.prefixes=[max(boots,'LocalIncreasedEvasionRating7_')];
  const after=getStats(s);
  for(const key of ['dps','barrierMax','evasion'])assert.ok(after[key]>before[key],key);
  assert.ok(after.interval<before.interval);
  assert.deepEqual(getStats(reload(s)),after);
  amulet.prefixes.push(max(amulet,'SpellDamage1'));
  assert.throws(()=>reload(s),/词缀组/);
  amulet.prefixes.pop();
  boots.suffixes=[max(amulet,'CriticalStrikeChance6')];
  assert.throws(()=>reload(s),/词缀/);
  boots.suffixes=[];amulet.prefixes.push(body.prefixes[0]);
  assert.throws(()=>reload(s),/词缀/);
});
