import test from 'node:test';
import assert from 'node:assert/strict';
import {SLOTS} from '../src/core/data.mjs';
import {ITEM_BASES,applyBase} from '../src/items/item-bases.mjs';
import {craftPreflight,createGame,deserializeGame,generateItem,perform,serializeGame} from '../src/core/engine.mjs';
import {makePobMod,pobModsForItem,pobSpecialModsForItem,validatePobMod} from '../src/items/pob-mods.mjs';
import {affixes,influenceOptions} from '../src/items/source-mods.mjs';
import {gearStats} from '../src/items/equipment-stats.mjs';
import {random} from '../src/core/systems.mjs';

const stones=['crusader','redeemer','hunter','warlord'];
const reload=s=>deserializeGame(serializeGame(s));
function game(){
  const s=createGame('scion',581097);s.level=100;
  for(const id of [...stones,'divine'])s.currency[id]=1000;
  return s;
}
function rare(s,level,slot,weaponType){
  const item=generateItem(s,level,'normal',slot,weaponType);
  item.rarity='rare';s.inventory=[item];
  return item;
}
function craft(s,item,currency){
  const count=s.currency[currency];
  const result=perform(s,'craft',{id:item.id,currency});
  assert.equal(result.ok,true,`${currency}: ${result.message}`);
  assert.equal(s.currency[currency],count-1);
}
function reject(s,item,currency){
  s.inventory=[item];const before=structuredClone(s);
  assert.equal(perform(s,'craft',{id:item.id,currency}).ok,false);
  assert.deepEqual(s,before,currency);
}
function add(s,item,stone){
  const before=structuredClone(item),pool=influenceOptions(item,stone);
  let position=random({seed:s.seed})*pool.reduce((sum,d)=>sum+d.weight,0);
  const expected=pool.find(d=>(position-=d.weight)<0);
  craft(s,item,stone);
  assert.deepEqual(item.influences,[stone]);
  const mods=affixes(item).filter(a=>a.influence);assert.equal(mods.length,1,stone);
  const [a]=mods;
  assert.equal(a.id,expected.id);assert.equal(a.influence,stone);
  assert.ok(validatePobMod(item,expected.side,a));
  for(const side of ['prefixes','suffixes']){
    if(side===expected.side)before[side].push(a);
    assert.deepEqual(item[side],before[side]);assert.ok(item[side].length<=3);
  }
  return a;
}

test('the four influence tags grant their own weighted pools at item level 68 and above',()=>{
  // 3.19 whole-batch weights (2026-12-31) pool sizes.
  const counts={crusader:232,redeemer:199,hunter:206,warlord:234};
  for(const stone of stones){
    const seen=new Set();
    for(const base of ITEM_BASES){
      const item={baseId:base.id,level:100,influences:[stone]};
      for(const d of pobModsForItem(item).filter(d=>d.influence)){
        assert.equal(d.influence,stone);assert.ok(d.weight>0&&d.level>=68&&d.level<=85);
        seen.add(d.id);
      }
    }
    assert.equal(seen.size,counts[stone],stone);
  }
});

test('influence stones obey the source slot, level, side and weight on the generated base',()=>{
  const s=game();
  for(const stone of stones)for(const {id} of SLOTS)for(const level of [1,67,68,75,85,100]){
    const item=rare(s,level,id);
    const eligible=pobModsForItem({...item,influences:[stone]}).some(d=>d.influence===stone);
    assert.equal(!craftPreflight(s,item,stone),eligible);
    if(eligible)add(s,item,stone);
    else reject(s,item,stone);
  }
});

test('same-group life gain is excluded across sides while unrelated Hunter rolls remain available',()=>{
  const s=game(),item=rare(s,100,'ring1');
  assert.ok(influenceOptions(item,'hunter').some(d=>d.group==='LifeGainPerTarget'&&d.side==='prefixes'));
  item.suffixes=[makePobMod(item,'LifeGainPerTarget1',()=>0)];
  const choices=influenceOptions(item,'hunter');
  assert.ok(choices.length&&choices.every(d=>d.group!=='LifeGainPerTarget'));
  add(s,item,'hunter');
  assert.deepEqual(reload(s).inventory,[item]);
});

test('full, non-rare, fractured and already influenced targets reject the stone without spending',()=>{
  const s=game();
  for(const stone of stones){
    for(const rarity of ['normal','magic','unique'])reject(s,generateItem(s,100,rarity,'body'),stone);
    const item=rare(s,100,'body');add(s,item,stone);
    assert.equal(affixes(item).length,1);reject(s,item,stone);
    const full=rare(s,100,'ring1');
    full.prefixes=['IncreasedLife7','IncreasedMana1','AddedColdDamage1'].map(id=>makePobMod(full,id,()=>0));
    full.suffixes=['FireResist1','Strength1','ColdResist1'].map(id=>makePobMod(full,id,()=>0));
    reject(s,full,stone);
    full.suffixes.pop();full.prefixes[0].fractured=true;reject(s,full,stone);
  }
});

test('every reachable influence id round-trips on a compatible base at its unlock level',()=>{
  const s=game(),seen=new Set();
  for(const base of ITEM_BASES){
    const options=pobModsForItem({baseId:base.id,level:100,influences:stones});
    for(const d of options){
      if(!d.influence||seen.has(d.id))continue;
      seen.add(d.id);
      const item=rare(s,d.level,base.slot==='ring'?'ring1':base.slot,base.weaponType);
      applyBase(item,base);item.influences=[d.influence];
      item[d.side]=[makePobMod(item,d.id,()=>.999999)];
      assert.deepEqual(reload(s).inventory,[item]);
      assert.equal(makePobMod({...item,level:d.level-1},d.id),null);
    }
  }
  assert.equal(seen.size,871); // 3.19 whole-batch weights
});

test('missing, forged and mismatched influence markers fail loading',()=>{
  const s=game();
  for(const stone of stones){
    const item=rare(s,100,'ring1');add(s,item,stone);
    const other=stones.find(id=>id!==stone);
    for(const forge of [a=>delete a.influence,a=>a.influence=other,a=>a.influence='fake',
      (a,item)=>item.influences=[],(a,item)=>item.influences=[other],a=>a.id='IncreasedLife1']){
      const bad=structuredClone(s),target=bad.inventory[0];
      forge(affixes(target)[0],target);assert.throws(()=>reload(bad),`${stone}: ${forge}`);
    }
  }
});

test('divine preserves faction and source rank while weapon damage and penetration follow independent local values',()=>{
  const s=game();
  for(const [stone,element] of [['crusader','Lightning'],['redeemer','Cold'],['hunter','Chaos'],['warlord','Fire']]){
    const item=rare(s,100,'weapon','axe');
    applyBase(item,ITEM_BASES.find(b=>b.english==='Rusted Hatchet'));
    item.influences=[stone];
    const id=`LocalAdded${element}DamageAndPenetrationInfluence5`;
    item.prefixes=[makePobMod(item,id,()=>0)];
    const rolls=new Set();
    for(let i=0;i<8;i++){
      craft(s,item,'divine');
      const [a]=item.prefixes;assert.equal(a.id,id);assert.equal(a.tier,1);assert.equal(a.influence,stone);
      const stats=gearStats(reload(s).inventory[0]);
      const [low,high,penetration]=a.values;rolls.add(a.values.join(','));
      assert.equal(stats.weapon[`attack${element}Min`],low);
      assert.equal(stats.weapon[`attack${element}Max`],high);
      assert.equal(stats.weapon[`attack${element}Penetration`],penetration/100);
      assert.equal(stats.global[`attack${element}Penetration`],undefined);
    }
    assert.ok(rolls.size>1);
  }
});

test('addsTags spawn tags exclude a second two-handed support grant',()=>{
  const base=ITEM_BASES.find(b=>b.type==='Two Handed Sword');
  const item={baseId:base.id,level:100,influences:['shaper'],prefixes:[],suffixes:[]};
  assert.ok(pobModsForItem(item,'prefixes').some(d=>d.id==='SupportedByCastOnCritUber1'));
  // A Maim-support affix carries addsTags grants_2h_support; generation
  // weights are first-match, so every grants_2h_support-weighted support
  // prefix drops out of the pool while unrelated prefixes remain.
  item.suffixes=[{id:'ChanceToMaimUber1'}];
  const pool=pobModsForItem(item,'prefixes');
  assert.ok(!pool.some(d=>d.weights?.some(([tag])=>tag==='grants_2h_support')));
  assert.ok(pool.length>0);
});

test('3.20+ explicit/veiled leaks stay out of the 3.19 pool',()=>{
  const staff=ITEM_BASES.find(b=>b.type==='Staff');
  const item={baseId:staff.id,level:100,influences:[],prefixes:[],suffixes:[]};
  const pool=pobModsForItem(item);
  // 3.26 staff mana regen rolls on the ordinary rows again.
  assert.ok(pool.some(d=>d.id==='ManaRegeneration6'));
  assert.ok(!pool.some(d=>d.id.startsWith('ManaRegenerationTwoHand')));
  // 3.29 +4 spell-gem staff tier and staff block suffixes are gone.
  assert.ok(!pool.some(d=>/SpellGemsLevelTwoHand3/.test(d.id)));
  assert.ok(!pool.some(d=>d.id.startsWith('StaffAttackBlock')));
  assert.ok(!pool.some(d=>d.id.startsWith('StaffSpellBlock')));
  // 3.24 Convocation grant never rolls.
  assert.ok(!pool.some(d=>d.id==='MinionGrantsConvocation1'));
  // 3.21 belt veiled flask-charge mod unveils again; 3.29 ring
  // mana-cost-efficiency veiled mod is replaced by the old row.
  const belt=ITEM_BASES.find(b=>b.type==='Belt');
  const beltVeiled=pobSpecialModsForItem(
    {baseId:belt.id,level:100,influences:[],prefixes:[],suffixes:[]},'veiled');
  assert.ok(beltVeiled.some(d=>d.id==='veiled:JunMasterVeiledChanceToNotConsumeFlaskCharges'));
  const ring=ITEM_BASES.find(b=>b.type==='Ring');
  const ringVeiled=pobSpecialModsForItem(
    {baseId:ring.id,level:100,influences:[],prefixes:[],suffixes:[]},'veiled');
  assert.ok(ringVeiled.some(d=>d.id==='veiled:JunMasterVeiledManaAndManaCostPercent'));
  assert.ok(!ringVeiled.some(d=>/ManaCostEfficiency/.test(d.id)));
});
