import test from 'node:test';
import assert from 'node:assert/strict';
import {SLOTS} from '../src/core/data.mjs';
import {CORRUPT_MODS,corruptionLines,corruptionPool,validateCorruption} from '../src/items/corruption.mjs';
import {gearStats} from '../src/items/equipment-stats.mjs';
import {createGame,generateItem,perform,serializeGame,deserializeGame,getStats} from '../src/core/engine.mjs';

const reload=s=>deserializeGame(serializeGame(s));
const corrupt=(s,id)=>perform(s,'double-corrupt',{id,confirm:true});
function fixture(){
  const s=createGame('scion',78291);s.level=100;s.currency.vaal=3;
  const item=generateItem(s,100,'rare','ring1');s.inventory=[item];
  return {s,item};
}
function reject(s,p,label){
  const before=structuredClone(s);
  assert.equal(perform(s,'double-corrupt',p).ok,false,label);
  assert.deepEqual(s,before,label);
}

test('double corruption needs literal confirmation, a live inventory ID and three vaals; refusal leaves even RNG untouched',()=>{
  const {s,item}=fixture(),id=item.id;
  reject(s,{id},'missing confirmation');
  for(const confirm of [false,1,'true',null])reject(s,{id,confirm},String(confirm));
  reject(s,{confirm:true},'no ID');reject(s,{id:'missing',confirm:true},'stale ID');
  s.currency.vaal=2;reject(s,{id,confirm:true},'short one orb');
  s.currency.vaal=3;assert.ok(perform(s,'equip',{id}).ok);
  reject(s,{id,confirm:true},'worn');
});

test('unsafe items and lower rarities cannot be sacrificed',()=>{
  for(const patch of [{rarity:'normal'},{rarity:'magic'},{protected:true},{insured:true},{mirrored:true},{corrupted:true}]){
    const {s,item}=fixture();Object.assign(item,patch);
    reject(s,{id:item.id,confirm:true},JSON.stringify(patch));
  }
  for(const side of ['prefixes','suffixes']){
    const {s,item}=fixture();item[side][0].fractured=true;
    reject(s,{id:item.id,confirm:true},side);
  }
});

test('seeded sacrifices: 25% permanent loss, 25% corruption alone, 50% two distinct implicit groups',t=>{
  const {s,item:spare}=fixture(),untouched=structuredClone(spare);
  const ids=new Set(CORRUPT_MODS.map(m=>m.id));assert.equal(ids.size,CORRUPT_MODS.length);
  const n=4000,counts=[0,0,0],checked=new Set();
  for(let i=0;i<n;i++){
    const rarity=i%2?'unique':'rare',slot=SLOTS[Math.floor(i/2)%SLOTS.length].id;
    const item=generateItem(s,100,rarity,slot),before=structuredClone(item);
    s.inventory=[item,spare];s.currency.vaal=3;
    const currency={...s.currency,vaal:0},gold=s.gold;
    const result=corrupt(s,item.id);assert.ok(result.ok,result.message);
    assert.deepEqual(s.currency,currency);assert.equal(s.gold,gold);
    assert.deepEqual(s.inventory.at(-1),untouched);
    const after=s.inventory.find(a=>a.id===item.id);
    assert.equal(s.inventory.length,after?2:1);
    const branch=!after?0:after.corruptionMods===undefined?1:2;
    counts[branch]++;
    if(after){
      assert.equal(after.corrupted,true);
      for(const key of ['base','baseName','level','slot','rarity','implicit','implicits','prefixes','suffixes','quality','name'])
        assert.deepEqual(after[key],before[key],key);
      if(branch===2){
        const mods=after.corruptionMods;
        assert.ok(Array.isArray(mods));assert.equal(mods.length,2);
        for(const {id} of mods)assert.ok(ids.has(id));
        const eligible=corruptionPool(after).filter(def=>mods.some(mod=>mod.id===def.id));
        assert.equal(new Set(eligible.map(def=>def.group)).size,2);
        validateCorruption(after);
      }
    }
    const key=`${rarity}:${branch}`;
    if(!checked.has(key)){
      const saved=reload(s);assert.deepEqual(saved.inventory,s.inventory);assert.equal(saved.currency.vaal,0);
      saved.currency.vaal=3;reject(saved,{id:item.id,confirm:true},key);checked.add(key);
    }
  }
  t.diagnostic(`destroyed / corrupted / double: ${counts.join(' / ')}`);
  assert.equal(checked.size,6);
  for(const [i,p] of [.25,.25,.5].entries())assert.ok(Math.abs(counts[i]/n-p)<.035,counts.join('/'));
});

test('equipped ring implicits replace the base once, including multi-stat rolls, across reload',()=>{
  const {s,item}=fixture();item.corrupted=true;
  assert.ok(perform(s,'equip',{id:item.id}).ok);
  const pool=corruptionPool(item);
  assert.ok(item.implicits.length);
  for(const mod of pool){
    const pair=[mod,pool.find(def=>def.group!==mod.group)];
    item.corruptionMods=pair.map(def=>({id:def.id,values:def.ranges.map(range=>range.max)}));
    const ref=structuredClone(s),ring=ref.equipment.ring1;delete ring.corruptionMods;
    ring.implicits=corruptionLines(item).filter(line=>line.stat);
    const saved=reload(s);assert.deepEqual(saved.equipment.ring1,item);
    assert.deepEqual(gearStats(saved.equipment.ring1),gearStats(ring),mod.id);
    assert.deepEqual(getStats(saved),getStats(ref),mod.id);
  }
});

test('load rejects forged, duplicate, oversized or uncorrupted pairs, but accepts ordinary corruption',()=>{
  const {s,item}=fixture();item.corrupted=true;
  assert.deepEqual(reload(s).inventory,[item]);
  const a={id:'V2AddedColdDamageCorrupted1',values:[4,7]};
  const b={id:'V2AddedFireDamageCorrupted1',values:[5,8]};
  const sameGroup={id:'V2AddedColdDamageCorrupted2',values:[8,14]};
  // A regular vaal orb can grant one implicit, unlike double corruption.
  item.corruptionMods=[a];assert.deepEqual(reload(s).inventory,[item]);
  for(const value of [null,a,[],[a,a],[a,b,a],[a,'unknown'],[a,{id:b,value:999999}],[a,sameGroup],
    [{...a,values:[4]}],[{...a,values:[3.5,7]}],[{...a,values:[4,11]}],[{...a,stat:'maxHp'}],
    [{id:'MovementVelocityCorrupted',values:[3]}],[{id:'V2LocalIncreasedAttackSpeedWandCorrupted_',values:[3]}]]){
    item.corruptionMods=value;assert.throws(()=>reload(s),JSON.stringify(value));
  }
  item.corruptionMods=[a,b];assert.deepEqual(reload(s).inventory,[item]);
  delete item.corrupted;assert.throws(()=>reload(s));
});
