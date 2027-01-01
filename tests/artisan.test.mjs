import test from 'node:test';
import assert from 'node:assert/strict';
import {SLOTS} from '../src/core/data.mjs';
import {ITEM_BASES,applyBase} from '../src/items/item-bases.mjs';
import {advanceGame,claimOffline,craftPreflight,createGame,deserializeGame,generateItem,perform,serializeGame} from '../src/core/engine.mjs';
import {affixesHaveGroupConflict} from '../src/items/affix-groups.mjs';
import {pobMod,pobSpecialModsForItem,makePobMod,validatePobMod} from '../src/items/pob-mods.mjs';
import {usedAffixGroups} from '../src/items/source-mods.mjs';
import {gearStats} from '../src/items/equipment-stats.mjs';
import {unlockBenchRecipe} from '../src/items/crafting-bench.mjs';

const kinds=['essence','veiled'];
const all=item=>[...item.prefixes,...item.suffixes];
const reload=s=>deserializeGame(serializeGame(s));
function game(seed=834651){
  const s=createGame('scion',seed);s.level=100;
  for(const id of ['veiled-chaos','veiled-exalt','fracture','divine','alteration','chaos','regal','exalt','scour'])s.currency[id]=1000;
  return s;
}
function rare(s,slot='body',level=100){
  const item=generateItem(s,level,'rare',slot);s.inventory=[item];
  assert.ok(all(item).every(a=>pobMod(a.id).source==='explicit'&&!Object.hasOwn(a,'artisan')));
  return item;
}
function craft(s,item,currency){
  const count=s.currency[currency],result=perform(s,'craft',{id:item.id,currency});
  assert.equal(result.ok,true,`${currency}: ${result.message}`);
  assert.equal(s.currency[currency],count-1);
}
function reject(s,item,currency){
  const before=structuredClone(s);
  assert.equal(perform(s,'craft',{id:item.id,currency}).ok,false,currency);
  assert.deepEqual(s,before,currency);
}
function roll(s,item,currency){
  const before=structuredClone(all(item));craft(s,item,currency);
  const after=all(item),mods=after.filter(a=>a.artisan==='veiled');
  assert.equal(item.rarity,'rare');assert.equal(mods.length,1,currency);
  assert.ok(item.prefixes.length<=3&&item.suffixes.length<=3);
  assert.equal(affixesHaveGroupConflict(after,a=>pobMod(a.id)),false);
  assert.deepEqual(after.filter(a=>a.fractured),before.filter(a=>a.fractured));
  const [a]=mods;
  const used=usedAffixGroups(after.filter(mod=>mod!==a));
  const d=pobSpecialModsForItem(item,'veiled',undefined,used).find(d=>d.id===a.id);
  assert.equal(d?.artisan,'veiled');
  assert.ok(item[d.side].includes(a)&&item.level>=d.level,d.id);
  assert.equal(a.group,d.group);assert.equal(a.stat,d.stat);
  assert.ok(validatePobMod(item,d.side,a));
  if(currency==='veiled-exalt'){
    // Removes a random modifier, then adds the veiled one: same count,
    // exactly one previous modifier gone, the rest untouched.
    assert.equal(after.length,before.length);
    const kept=after.filter(m=>m!==a);
    assert.equal(kept.length,before.length-1);
    for(const mod of kept)assert.deepEqual(mod,before.find(m=>m.id===mod.id));
    assert.ok(Number.isInteger(a.unveilSeed));
  }else assert.ok(after.length>=4&&after.length<=6);
  return a;
}

test('essences and veiled mods use PoB groups with both sides available across all slots',()=>{
  for(const kind of kinds){
    const seen=new Map(),slots=new Set();
    for(const base of ITEM_BASES){
      const item={baseId:base.id,level:100};
      for(const d of pobSpecialModsForItem(item,kind)){
        assert.equal(d.artisan,kind);
        assert.ok(d.weight>0&&d.group&&d.group!==kind);
        if(kind==='essence')assert.equal(d.group,pobMod(d.sourceId).group);
        slots.add(base.slot+':'+d.side);
        seen.set(d.id,d.group);
      }
    }
    assert.equal(seen.size,kind==='essence'?624:172); // Includes restored 3.19 veiled forms.
    assert.equal(new Set(seen.values()).size,kind==='essence'?130:133);
    assert.equal(slots.size,18);
  }
});

test('veiled chaos rerolls and veiled exalt additions preserve fractures across slots and unlock levels',()=>{
  const s=game(),levels=[1,5,20,40,59,60,68,85,100];
  for(const currency of ['veiled-chaos','veiled-exalt'])for(const {id} of SLOTS)for(const level of levels){
    const item=rare(s,id,level);craft(s,item,'fracture');assert.ok(all(item).some(a=>a.fractured));
    if(currency==='veiled-exalt'){item.prefixes=item.prefixes.slice(0,2);item.suffixes=item.suffixes.slice(0,2);}
    if(craftPreflight(s,item,currency))reject(s,item,currency);
    else roll(s,item,currency);
    if(currency==='veiled-chaos'){
      if(craftPreflight(s,item,currency))reject(s,item,currency);
      else roll(s,item,currency);
    }
  }
});

test('every reachable artisan id preserves its source, tier and ranges through divine and reload',()=>{
  const s=game(),seen=new Set();
  for(const base of ITEM_BASES){
    const slot=base.slot==='ring'?'ring1':base.slot;
    for(const kind of kinds)for(const d of pobSpecialModsForItem({baseId:base.id,level:100},kind)){
      if(seen.has(d.id))continue;
      seen.add(d.id);
      const item=generateItem(s,100,'normal',slot,base.weaponType);
      applyBase(item,base);item.rarity='rare';s.inventory=[item];
      const original=makePobMod(item,d.id,()=>0);
      item[d.side]=[original];
      const {values,value,...identity}=original;
      craft(s,item,'divine');
      const rerolled=item[d.side][0];
      const {values:nextValues,value:nextValue,...after}=rerolled;
      assert.deepEqual(after,identity);
      assert.ok(validatePobMod(item,d.side,rerolled));
      assert.deepEqual(reload(s).inventory,[item]);
    }
  }
  assert.equal(seen.size,796); // 624 essence + 172 reachable veiled forms.
});

test('veiled chaos respects a fractured life group and veiled dual damage contributes all four rolls',()=>{
  const s=game(),body=rare(s);
  body.prefixes=[{...makePobMod(body,'IncreasedLife7',()=>0),fractured:true}];
  const life=pobSpecialModsForItem(body,'essence').find(d=>d.group==='IncreasedLife');
  assert.ok(life);
  for(let i=0;i<20;i++)assert.notEqual(roll(s,body,'veiled-chaos').group,'IncreasedLife');
  const ring=rare(s,'ring1');ring.prefixes=[];ring.suffixes=[];
  const baseline=gearStats(ring).global;
  const mod=makePobMod(ring,'veiled:JunMasterVeiledAddedFireAndColdDamage',()=>0);
  ring.prefixes=[mod];
  // Unknown until unveiled: no contribution yet.
  assert.deepEqual(gearStats(ring).global,baseline);
  mod.unveiled=true;craft(s,ring,'divine');
  const actual=gearStats(reload(s).inventory[0]).global;
  for(const [i,key] of ['fireMin','fireMax','coldMin','coldMax'].entries()){
    assert.equal(actual[key]-(baseline[key]||0),mod.values[i]);
  }
});

test('existing veil and missing stones reject atomically; specials charge no fee',()=>{
  const s=game();
  const veil=rare(s);veil.prefixes=veil.prefixes.slice(0,2);veil.suffixes=veil.suffixes.slice(0,2);
  roll(s,veil,'veiled-exalt');reject(s,veil,'veiled-exalt');
  // A crafted modifier does not block a veiled exalt; it may be removed.
  const bench=rare(s);bench.prefixes.length=bench.suffixes.length=2;
  const mod=pobSpecialModsForItem(bench,'bench',undefined,usedAffixGroups(all(bench))).find(d=>d.mapped);
  for(const id of Object.keys(s.currency))s.currency[id]=1000;
  unlockBenchRecipe(s,mod.id);
  assert.ok(perform(s,'bench',{id:bench.id,mod:mod.id}).ok);roll(s,bench,'veiled-exalt');
  for(const currency of ['veiled-chaos','veiled-exalt']){
    const item=rare(s);item.prefixes=item.prefixes.slice(0,2);item.suffixes=item.suffixes.slice(0,2);
    item.corrupted=true;reject(s,item,currency);item.corrupted=false;
    s.currency[currency]=0;reject(s,item,currency);s.currency[currency]=1;
    craft(s,item,currency);assert.equal('gold' in s,false);
  }
});

test('missing, swapped, invented and misplaced artisan markers invalidate a save',()=>{
  const s=game(),item=rare(s),mod=roll(s,item,'veiled-chaos');assert.deepEqual(reload(s).inventory,[item]);
  for(const forge of [a=>delete a.artisan,a=>a.artisan='essence',a=>a.artisan='fake',
    (a,list)=>list.find(m=>m!==a).artisan='veiled',a=>a.group='fake',a=>a.value=1e9]){
    const bad=structuredClone(s),list=all(bad.inventory[0]);forge(list.find(a=>a.id===mod.id),list);
    assert.throws(()=>reload(bad),`${forge}`);
  }
});

test('veiled balances round-trip and invalid values fail save validation',()=>{
  const s=game();
  assert.deepEqual(reload(s).currency,s.currency);
  for(const value of [-1,1.5,1e10]){
    s.currency['veiled-chaos']=value;
    assert.throws(()=>reload(s));
  }
});

test('both veiled effects and currency drops agree for an hour of campaign combat',()=>{
  const s=game();s.zoneId=s.highestZone=6;s.autoAdvance=false;s.running=true;
  for(const [kind,slot,name] of [['veiled-chaos','helmet','Iron Hat'],['veiled-exalt','body','Plate Vest']]){
    const item=generateItem(s,100,'normal',slot);
    applyBase(item,ITEM_BASES.find(base=>base.english===name));
    item.rarity='rare';item.prefixes=[makePobMod(item,'IncreasedLife1',()=>0)];s.inventory=[item];
    craft(s,item,kind);
    const result=perform(s,'equip',{id:item.id});assert.ok(result.ok,result.message);
  }
  const online=reload(s),offline=reload(s);advanceGame(online,3600);claimOffline(offline,3600);
  assert.ok(online.kills>0);for(const key of ['kills','seed','currency','equipment','inventory','playerHp'])assert.deepEqual(offline[key],online[key],key);
});

test('veiled exalt works on a full item and never removes fractured or locked mods',()=>{
  const s=game();
  // Full 3+3 item: remove one, add veiled, still 3+3 with one veiled.
  let item;
  for(let i=0;i<200&&!item;i++){
    const candidate=rare(s);
    if(candidate.prefixes.length===3&&candidate.suffixes.length===3)item=candidate;
  }
  assert.ok(item,'full rare fixture');
  const before=structuredClone(all(item));
  craft(s,item,'veiled-exalt');
  assert.equal(all(item).length,6);
  assert.equal(all(item).filter(a=>a.artisan==='veiled').length,1);
  assert.equal(all(item).filter(a=>a.artisan!=='veiled')
    .every(a=>before.some(b=>b.id===a.id)),true);
  // Only one removable modifier: it is the one removed.
  const guarded=rare(s);guarded.prefixes=guarded.prefixes.slice(0,2);guarded.suffixes=guarded.suffixes.slice(0,2);
  const removable=all(guarded)[0];
  for(const a of all(guarded))if(a!==removable)a.fractured=true;
  craft(s,guarded,'veiled-exalt');
  assert.ok(!all(guarded).includes(removable));
  assert.equal(all(guarded).filter(a=>a.fractured).length,3);
  assert.equal(all(guarded).filter(a=>a.artisan==='veiled').length,1);
});

test('cannot-be-changed locks are respected by both veiled orbs',()=>{
  const s=game();s.currency.divine=100;
  const lockPrefixes=item=>{
    const mod=pobSpecialModsForItem(item,'bench')
      .find(d=>d.group==='ItemGenerationCannotChangePrefixes');
    assert.ok(mod);unlockBenchRecipe(s,mod.id);
    const result=perform(s,'bench',{id:item.id,mod:mod.id});
    assert.ok(result.ok,result.message);
  };
  // Veiled exalt: prefixes untouched, removal and veiled mod are suffixes.
  const item=rare(s);item.prefixes=item.prefixes.slice(0,2);item.suffixes=item.suffixes.slice(0,1);
  lockPrefixes(item);
  const keptPrefixes=structuredClone(item.prefixes);
  craft(s,item,'veiled-exalt');
  assert.deepEqual(item.prefixes,keptPrefixes);
  assert.equal(item.suffixes.filter(a=>a.artisan==='veiled').length,1);
  // Veiled chaos: prefixes kept verbatim, suffixes reforged with a veil,
  // and the lock craft itself is consumed.
  const chaosItem=rare(s);chaosItem.prefixes=chaosItem.prefixes.slice(0,2);chaosItem.suffixes=chaosItem.suffixes.slice(0,1);
  lockPrefixes(chaosItem);
  const chaosPrefixes=structuredClone(chaosItem.prefixes);
  craft(s,chaosItem,'veiled-chaos');
  assert.deepEqual(chaosItem.prefixes,chaosPrefixes);
  assert.equal(chaosItem.suffixes.filter(a=>a.artisan==='veiled').length,1);
  assert.ok(!all(chaosItem).some(a=>a.group==='ItemGenerationCannotChangePrefixes'));
  assert.ok(chaosItem.suffixes.length>=1&&chaosItem.suffixes.length<=3);
  assert.deepEqual(reload(s).inventory,[chaosItem]);
  // Regression: the lock craft sits on the unprotected side and may be
  // the veiled exalt's random removal; removing it must not unlock the
  // protected side for the same orb's veiled modifier. Sweep seeds on
  // both lock directions so the lock-removal branch is exercised.
  let lockRemoved=0;
  for(let seed=1;seed<=40;seed++){
    for(const locked of ['prefixes','suffixes']){
      const other=locked==='prefixes'?'suffixes':'prefixes';
      const state=game(seed*7919+(locked==='prefixes'?0:1));
      state.currency.divine=100;
      const target=rare(state);
      target[locked]=target[locked].slice(0,2);
      target[other]=target[other].slice(0,1);
      const group=locked==='prefixes'
        ?'ItemGenerationCannotChangePrefixes'
        :'ItemGenerationCannotChangeSuffixes';
      const mod=pobSpecialModsForItem(target,'bench').find(d=>d.group===group);
      assert.ok(mod,group);unlockBenchRecipe(state,mod.id);
      const bench=perform(state,'bench',{id:target.id,mod:mod.id});
      assert.ok(bench.ok,bench.message);
      const kept=structuredClone(target[locked]);
      craft(state,target,'veiled-exalt');
      assert.deepEqual(target[locked],kept,`${group} seed ${seed}`);
      assert.equal(target[other].filter(a=>a.artisan==='veiled').length,1,
        `${group} seed ${seed}`);
      if(!all(target).some(a=>a.group===group))lockRemoved++;
    }
  }
  assert.ok(lockRemoved>0,'lock-removal branch exercised');
});

test('veiled chaos cannot leave two veiled modifiers behind',()=>{
  const s=game();
  const item=rare(s);item.prefixes=item.prefixes.slice(0,2);item.suffixes=item.suffixes.slice(0,2);
  roll(s,item,'veiled-exalt');
  // Unfractured veil is reforged away: exactly one veiled mod remains.
  roll(s,item,'veiled-chaos');
  // Fractured veil would be kept, so a second veiled mod is refused.
  all(item).find(a=>a.artisan==='veiled').fractured=true;
  reject(s,item,'veiled-chaos');
});
