import test from 'node:test';
import assert from 'node:assert/strict';
import {ITEM_BASES,applyBase} from '../src/items/item-bases.mjs';
import {createGame,deserializeGame,flaskFraction,generateItem,getStats,serializeGame} from '../src/core/engine.mjs';
import {makePobMod,pobMod,pobModsForItem,rollPobMod,validatePobMod} from '../src/items/pob-mods.mjs';
import {prepareSupportSockets} from './support-fixtures.mjs';

const reload=s=>deserializeGame(serializeGame(s));
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
const base=name=>ITEM_BASES.find(b=>b.english===name);

test('weighted ordinary modifiers roll at the source unlock level with their true base-specific rank',()=>{
  const seen=new Set();
  for(const name of ['Iron Ring','Plate Vest','Rusted Hatchet']){
    const item={baseId:base(name).id,level:100};
    for(const d of pobModsForItem(item)){
      const unlocked={...item,level:d.level};
      const pool=pobModsForItem(unlocked,d.side);
      const index=pool.findIndex(mod=>mod.id===d.id);
      const sum=list=>list.reduce((total,mod)=>total+mod.weight,0);
      const position=(sum(pool.slice(0,index))+d.weight/2)/sum(pool);
      const affix=rollPobMod(unlocked,d.side,()=>position);
      assert.equal(affix.id,d.id);assert.equal(affix.tier,d.tier);
      assert.ok(validatePobMod(unlocked,d.side,affix));
      seen.add(d.id);
    }
  }
  assert.ok(seen.size>250);
});

test('character level 100 cannot unlock a source tier one item level early',()=>{
  const s=createGame('scion',27182);s.level=100;
  const item=generateItem(s,100,'normal','ring1');
  applyBase(item,base('Iron Ring'));item.rarity='magic';s.inventory=[item];
  for(const d of pobModsForItem(item).filter(d=>d.level>1)){
    item.level=d.level;
    item[d.side]=[makePobMod(item,d.id,()=>0)];
    assert.deepEqual(reload(s).inventory,[item]);
    item.level--;
    assert.equal(makePobMod(item,d.id,()=>0),null);
    assert.throws(()=>reload(s),/词缀|物等/,d.id);
    item[d.side]=[];
  }
});

function compare(name,id,influence,skillId='heavy'){
  const def=base(name),d=pobMod(id);
  const s=createGame(def.weaponType==='wand'?'witch':'warrior',9081);s.level=100;s.skillId=skillId;
  const item=generateItem(s,100,'normal',def.slot,def.weaponType);
  applyBase(item,def);item.rarity='rare';item.influences=influence?[influence]:[];
  s.equipment[item.slot]=item;
  if(skillId==='summon')prepareSupportSockets(s,0);
  const before=getStats(s),affix=makePobMod(item,id,()=>.999999);
  assert.ok(affix,id);item[d.side].push(affix);
  const after=getStats(s);
  near(after[d.stat]-before[d.stat],affix.value);
  assert.deepEqual(getStats(reload(s)),after);
  return {s,before,after,value:affix.value};
}

test('mana recovery and flask healing use their actual PoB rolls',()=>{
  const mana=compare('Iron Hat','AddedManaRegenerationInfluence1','redeemer');
  near(mana.after.manaRegen-mana.before.manaRegen,mana.value*(1+mana.before.manaRegenPct));
  const {s,before,after,value}=compare('Rustic Sash','BeltIncreasedFlaskEffect1_');
  near(flaskFraction(s,after)/flaskFraction(s,before),1+value/(1+s.flaskEffect+before.flaskEffectPct));
});

test('a minion bench craft only increases summon DPS',()=>{
  const summon=compare('Driftwood Wand','bench:258',undefined,'summon');
  const strike=compare('Rusted Hatchet','bench:258');
  assert.ok(summon.after.dps>summon.before.dps);
  assert.equal(strike.after.dps,strike.before.dps);
});

for(const [id,influence,element,gain] of [
  ['PhysicalAddedAsExtraFireWeaponInfluence1','warlord','fire',true],
  ['ConvertPhysicalToColdInfluenceWeapon1','crusader','cold',false],
]){
  test(`${id} ${gain?'adds to':'converts'} physical damage and survives reload`,()=>{
    const {before,after}=compare('Rusted Hatchet',id,influence);
    assert.ok(after.hitPaths.some(p=>p.path.join('/')===`physical/${element}`&&!!p.gain===gain&&p.amount>0));
    assert.ok(after.damageParts[element]>before.damageParts[element]);
    if(gain)assert.equal(after.damageParts.physical,before.damageParts.physical);
    else assert.ok(after.damageParts.physical<before.damageParts.physical);
  });
}
