import test from 'node:test';
import assert from 'node:assert/strict';
import {SLOTS} from '../src/core/data.mjs';
import {makePobMod,pobSpecialModsForItem,pobModText,transferPobRoll,validatePobMod} from '../src/items/pob-mods.mjs';
import {advanceGame,claimOffline,craftPreflight,createGame,deserializeGame,generateItem,perform,serializeGame} from '../src/core/engine.mjs';
import {unveilOffer} from '../src/items/unveil.mjs';
import {unveilView} from '../src/ui/unveil-view.mjs';
import {usedAffixGroups} from '../src/items/source-mods.mjs';

const reload=s=>deserializeGame(serializeGame(s));
const all=item=>[...item.prefixes,...item.suffixes];
const veil=item=>all(item).find(a=>a.artisan==='veiled');

function fixture(slot='body',level=100,seed=834651,requireAlternative=false){
  const s=createGame('scion',seed);s.level=100;s.gold=1e8;s.currency.veiled=1;
  for(let attempt=0;attempt<500;attempt++){
    const item=generateItem(s,level,'rare',slot);s.inventory=[item];
    if(craftPreflight(s,item,'veiled'))continue;
    const result=perform(s,'craft',{id:item.id,currency:'veiled'});
    assert.ok(result.ok,result.message);assert.ok(veil(item)&&!veil(item).unveiled);
    if(!requireAlternative||unveilOffer(s,item).choices.length>1){assert.equal(s.currency.veiled,0);return {s,item};}
    s.currency.veiled=1;
  }
  assert.fail(`could not create an eligible veil on ${slot} at ${level}`);
}

function reject(s,payload){
  const before=structuredClone(s);
  assert.equal(perform(s,'unveil',payload).ok,false,JSON.stringify(payload));
  assert.deepEqual(s,before);
}

test('offers are pure, stable through reload and restricted by slot, level, side and tier',()=>{
  const sides=new Set();let seed=101;
  for(const {id} of SLOTS)for(const level of [60,68,85,100]){
    const {s,item}=fixture(id,level,seed++),before=structuredClone(s);
    const offer=unveilOffer(s,item),{reason,current,choices}=offer;
    assert.ok(!reason,reason);assert.deepEqual(current,veil(item));
    const side=item.prefixes.includes(veil(item))?'prefixes':'suffixes';sides.add(side);
    assert.ok(choices.length>=1&&choices.length<=3);
    assert.equal(new Set(choices.map(a=>a.id)).size,choices.length);
    assert.deepEqual(choices[0],current);
    const used=usedAffixGroups(all(item).filter(a=>a!==current));
    const defs=pobSpecialModsForItem(item,'veiled',side,used);
    const view=unveilView(s,item,String);
    for(const a of choices){
      const d=defs.find(d=>d.id===a.id);
      assert.ok(d&&d.weight>0&&d.level<=level&&d.side===side,a.id);
      assert.equal(a.tier,current.tier);assert.equal(a.stat,d.stat);
      assert.ok(validatePobMod(item,side,a));
      assert.ok(view.includes(pobModText(a)));
    }
    assert.deepEqual(unveilOffer(s,item),offer);assert.deepEqual(s,before);
    const loaded=reload(s);assert.deepEqual(unveilOffer(loaded,loaded.inventory[0]),offer);
  }
  assert.equal(sides.size,2);
});

test('veiled rolls require item level 60 on each equipment slot',()=>{
  const s=createGame('scion',5732);s.level=100;s.gold=1e8;s.currency.veiled=1;
  for(const {id} of SLOTS)for(const level of [1,28,48,59]){
    const item=generateItem(s,level,'rare',id);s.inventory=[item];
    const before=structuredClone(s);
    assert.deepEqual(pobSpecialModsForItem(item,'veiled'),[]);
    assert.ok(craftPreflight(s,item,'veiled'));
    assert.equal(perform(s,'craft',{id:item.id,currency:'veiled'}).ok,false);
    assert.deepEqual(s,before);
  }
});

test('switching compound rolls preserves independent positions and skips fixed values',()=>{
  const {item}=fixture('ring1');
  const rolls=[0,.999999,.5,0];
  const source=makePobMod(item,'veiled:JunMasterVeiledAddedFireAndColdDamage',()=>rolls.shift());
  assert.deepEqual(source.values,[14,22,15,20]);
  const transfer=transferPobRoll(item,'veiled:JunMasterVeiledAddedColdAndLightningDamage',source);
  assert.deepEqual(transfer.values,source.values);
  assert.ok(validatePobMod(item,'prefixes',transfer));
  const fixed=makePobMod(item,'veiled:JunMasterVeiledBaseManaAndLifeRegen__',()=>.999999);
  assert.deepEqual(fixed.values,[33.3,60]);
  const dual=transferPobRoll(item,'veiled:JunMasterVeiledIncreasedManaAndRegen',fixed);
  assert.deepEqual(dual.values,[55,5.3]);
  assert.ok(validatePobMod(item,'prefixes',dual));
});

test('unmodified rare gear has no current veil and cannot reveal a handcrafted request',()=>{
  const {s,item}=fixture(),plain=generateItem(s,100,'rare','body');s.inventory.push(plain);
  const offer=unveilOffer(s,plain);assert.ok(offer.reason);assert.equal(offer.current,undefined);
  reject(s,{id:plain.id,mod:veil(item).id});
});

test('an unrevealed PoB veil can be kept for free, exactly once even after reload',()=>{
  const s=reload(fixture().s),[item]=s.inventory;s.gold=0;
  const expected=structuredClone(item);veil(expected).unveiled=true;
  const payload={id:item.id,mod:veil(item).id};
  assert.ok(!unveilOffer(s,item).reason);
  const result=perform(s,'unveil',payload);assert.ok(result.ok,result.message);
  assert.equal(s.gold,0);assert.deepEqual(s.inventory,[expected]);
  reject(s,payload);
  const loaded=reload(s);assert.deepEqual(loaded.inventory,[expected]);
  assert.ok(unveilOffer(loaded,loaded.inventory[0]).reason);reject(loaded,payload);
});

test('switching charges the quoted fee once and applies only the selected roll',()=>{
  const {s,item}=fixture('body',100,834651,true),{fee,choices,current}=unveilOffer(s,item);
  const next=choices.find(a=>a.id!==current.id);assert.ok(next);
  assert.ok(Number.isSafeInteger(fee)&&fee>0);
  const payload={id:item.id,mod:next.id},original=current.id;
  s.gold=fee-1;reject(s,payload);
  const expected=structuredClone(item),currency=structuredClone(s.currency);
  const side=item.prefixes.includes(current)?'prefixes':'suffixes';
  expected[side][item[side].indexOf(current)]={...next,unveiled:true};
  s.gold=fee;const result=perform(s,'unveil',payload);assert.ok(result.ok,result.message);
  assert.equal(s.gold,0);assert.deepEqual(s.currency,currency);
  assert.deepEqual(s.inventory,[expected]);
  const loaded=reload(s);assert.deepEqual(loaded.inventory,[expected]);
  loaded.gold=1e8;reject(loaded,{id:item.id,mod:original});
});

test('missing, malformed, unknown and off-list choices fail without mutating state',()=>{
  const {s,item}=fixture(),id=item.id,mod=veil(item).id;
  const defs=pobSpecialModsForItem(item,'veiled');
  const side=item.prefixes.includes(veil(item))?'prefixes':'suffixes';
  const other=defs.find(d=>d.side!==side);
  for(const payload of [{},{id},{mod},{id:'missing',mod},{id,mod:null},{id,mod:[mod]},
    {id,mod:'unknown'},{id,mod:other.id},{id,mod:all(item).find(a=>!a.artisan).id}])reject(s,payload);
  const listed=unveilOffer(s,item).choices;
  const offList=defs.find(d=>d.side===side&&!listed.some(a=>a.id===d.id));
  reject(s,{id,mod:offList.id});
  item.level=59;reject(s,{id,mod});
});

test('fractured veil, insurance, mirror and corruption block both free and paid unveiling',()=>{
  for(const flag of ['fractured','insured','mirrored','corrupted']){
    const {s,item}=fixture(),{choices}=unveilOffer(s,item);
    if(flag==='fractured')veil(item).fractured=true;else item[flag]=true;
    assert.ok(unveilOffer(s,item).reason,flag);
    for(const a of choices)reject(s,{id:item.id,mod:a.id});
  }
});

test('save validation rejects a forged marker on ordinary affixes or a nonboolean marker',()=>{
  const {s,item}=fixture();veil(item).unveiled='true';assert.throws(()=>reload(s));
  delete veil(item).unveiled;all(item).find(a=>!a.artisan).unveiled=true;
  assert.throws(()=>reload(s));
});

test('equipped unveiling persists through divine and an hour of online and offline combat',()=>{
  const {s,item}=fixture('ring1',100,834651,true);assert.ok(perform(s,'equip',{id:item.id}).ok);
  const next=unveilOffer(s,item).choices[1];assert.ok(perform(s,'unveil',{id:item.id,mod:next.id}).ok);
  s.currency.divine=1;assert.ok(perform(s,'craft',{id:item.id,currency:'divine'}).ok);
  assert.equal(veil(item).unveiled,true);assert.equal(veil(item).id,next.id);
  s.running=true;const a=reload(s),b=reload(s);advanceGame(a,3600);claimOffline(b,3600);
  assert.ok(a.kills>0);for(const key of ['kills','seed','gold','playerHp','inventory','equipment'])assert.deepEqual(a[key],b[key],key);
});
