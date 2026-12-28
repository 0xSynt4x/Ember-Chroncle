import test from 'node:test';
import assert from 'node:assert/strict';
import {SLOTS} from '../src/core/data.mjs';
import {makePobMod,pobSpecialModsForItem,pobModText,transferPobRoll,validatePobMod} from '../src/items/pob-mods.mjs';
import {advanceGame,claimOffline,craftPreflight,createGame,deserializeGame,generateItem,perform,serializeGame} from '../src/core/engine.mjs';
import {unveilOffer,benchGroupForVeiledGroup,benchGroupForVeiledMod,isBenchRecipeUnlocked,isVeiledBenchGroup,recordBenchUnlock} from '../src/items/unveil.mjs';
import {pobMod,pobModGroups,pobModStats} from '../src/items/pob-mods.mjs';
import {gearStats} from '../src/items/equipment-stats.mjs';
import {ITEM_BASES} from '../src/items/item-bases.mjs';
import {unveilView} from '../src/ui/unveil-view.mjs';
import {usedAffixGroups} from '../src/items/source-mods.mjs';

const reload=s=>deserializeGame(serializeGame(s));
const all=item=>[...item.prefixes,...item.suffixes];
const veil=item=>all(item).find(a=>a.artisan==='veiled');

function fixture(slot='body',level=100,seed=834651,requireAlternative=false){
  const s=createGame('scion',seed);s.level=100;s.currency['veiled-exalt']=1;
  for(let attempt=0;attempt<500;attempt++){
    const item=generateItem(s,level,'rare',slot);s.inventory=[item];
    item.prefixes=item.prefixes.slice(0,2);item.suffixes=item.suffixes.slice(0,2);
    if(craftPreflight(s,item,'veiled-exalt'))continue;
    const result=perform(s,'craft',{id:item.id,currency:'veiled-exalt'});
    assert.ok(result.ok,result.message);assert.ok(veil(item)&&!veil(item).unveiled);
    if(!requireAlternative||unveilOffer(s,item).choices.length>1){assert.equal(s.currency['veiled-exalt'],0);return {s,item};}
    s.currency['veiled-exalt']=1;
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
    assert.equal(new Set(choices.map(a=>a.group)).size,choices.length);
    assert.ok(Number.isInteger(veil(item).unveilSeed));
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
  const s=createGame('scion',5732);s.level=100;s.currency['veiled-exalt']=1;
  for(const {id} of SLOTS)for(const level of [1,28,48,59]){
    const item=generateItem(s,level,'rare',id);s.inventory=[item];
    const before=structuredClone(s);
    assert.deepEqual(pobSpecialModsForItem(item,'veiled'),[]);
    assert.ok(craftPreflight(s,item,'veiled-exalt'));
    assert.equal(perform(s,'craft',{id:item.id,currency:'veiled-exalt'}).ok,false);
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

test('unveiling is free, exactly once even after reload, and unlocks the bench recipe',()=>{
  const s=reload(fixture().s),[item]=s.inventory;
  const {choices,current}=unveilOffer(s,item),chosen=choices[0];
  const side=item.prefixes.includes(current)?'prefixes':'suffixes';
  const expected=structuredClone(item);
  expected[side][item[side].indexOf(current)]={...chosen,unveiled:true};
  const payload={id:item.id,mod:chosen.id};
  assert.deepEqual(s.benchUnlocks,[]);
  const result=perform(s,'unveil',payload);assert.ok(result.ok,result.message);
  assert.deepEqual(s.inventory,[expected]);
  const group=benchGroupForVeiledMod(chosen);
  assert.equal(result.unlockedGroup,group);
  assert.ok(s.benchUnlocks.length>0);
  assert.ok(s.benchUnlocks.every(id=>pobMod(id)?.source==='bench'&&pobMod(id).group===group));
  assert.ok(isVeiledBenchGroup(group));
  assert.ok(isBenchRecipeUnlocked(s,pobMod(s.benchUnlocks[0])));
  reject(s,payload);
  const loaded=reload(s);assert.deepEqual(loaded.inventory,[expected]);
  assert.deepEqual(loaded.benchUnlocks,s.benchUnlocks);
  assert.ok(unveilOffer(loaded,loaded.inventory[0]).reason);reject(loaded,payload);
});

test('choosing another candidate applies only the selected roll',()=>{
  const {s,item}=fixture('body',100,834651,true),{choices,current}=unveilOffer(s,item);
  const next=choices[1];assert.ok(next);
  const payload={id:item.id,mod:next.id};
  const expected=structuredClone(item),currency=structuredClone(s.currency);
  const side=item.prefixes.includes(current)?'prefixes':'suffixes';
  expected[side][item[side].indexOf(current)]={...next,unveiled:true};
  const result=perform(s,'unveil',payload);assert.ok(result.ok,result.message);
  assert.deepEqual(s.currency,currency);
  assert.deepEqual(s.inventory,[expected]);
  const loaded=reload(s);expected.pos=loaded.inventory[0].pos;assert.deepEqual(loaded.inventory,[expected]);
  for(const a of choices)reject(loaded,{id:item.id,mod:a.id});
});

test('missing, malformed, unknown and off-list choices fail without mutating state',()=>{
  const {s,item}=fixture(),id=item.id,mod=unveilOffer(s,item).choices[0].id;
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

test('fractured veil, mirror and corruption block unveiling',()=>{
  for(const flag of ['fractured','mirrored','corrupted']){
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

test('save validation rejects forged unveil seeds and unlock records',()=>{
  const {s,item}=fixture();
  for(const seed of [-1,1.5,0x100000000,'7']){
    const bad=structuredClone(s);veil(bad.inventory[0]).unveilSeed=seed;
    assert.throws(()=>reload(bad),String(seed));
  }
  const bad=structuredClone(s);
  all(bad.inventory[0]).find(a=>!a.artisan).unveilSeed=7;
  assert.throws(()=>reload(bad));
  for(const unlocks of ['IncreasedLife',[7],['A','A'],['']]){
    const forged=structuredClone(s);forged.benchUnlocks=unlocks;
    assert.throws(()=>reload(forged),JSON.stringify(unlocks));
  }
  assert.deepEqual(reload(s).benchUnlocks,[]);
});

test('equipped unveiling persists through divine and an hour of online and offline combat',()=>{
  const {s,item}=fixture('ring1',100,834651,true);assert.ok(perform(s,'equip',{id:item.id}).ok);
  const next=unveilOffer(s,item).choices[1];assert.ok(perform(s,'unveil',{id:item.id,mod:next.id}).ok);
  s.currency.divine=1;assert.ok(perform(s,'craft',{id:item.id,currency:'divine'}).ok);
  assert.equal(veil(item).unveiled,true);assert.equal(veil(item).id,next.id);
  s.running=true;const a=reload(s),b=reload(s);advanceGame(a,3600);claimOffline(b,3600);
  assert.ok(a.kills>0);for(const key of ['kills','seed','playerHp','inventory','equipment'])assert.deepEqual(a[key],b[key],key);
});

test('an unrevealed veiled modifier contributes nothing until unveiled',()=>{
  const s=createGame('scion',777);s.level=100;
  const ring=generateItem(s,100,'rare','ring1');s.inventory=[ring];
  ring.prefixes=[];ring.suffixes=[];
  const baseline=gearStats(ring).global;
  const mod=makePobMod(ring,'veiled:JunMasterVeiledAddedFireAndColdDamage',()=>.5);
  mod.unveilSeed=12345;ring.prefixes=[mod];
  assert.deepEqual(pobModStats(mod),{local:{},global:{}});
  assert.deepEqual(gearStats(ring).global,baseline);
  const view=unveilView(s,ring,String);
  assert.ok(view.includes('隐匿前缀'));
  // The stored mod is unknown to the player: its text must not leak
  // outside the three offered candidates.
  const offered=unveilOffer(s,ring).choices.map(a=>pobModText(a));
  assert.ok(offered.every(text=>view.includes(text)));
  mod.unveiled=true;delete mod.unveilSeed;
  const revealed=gearStats(ring).global;
  for(const [i,key] of ['fireMin','fireMax','coldMin','coldMax'].entries())
    assert.equal(revealed[key]-(baseline[key]||0),mod.values[i]);
});

test('candidates are drawn by spawn weight, not uniformly or by item id',()=>{
  const s=createGame('scion',778);s.level=100;
  const item=generateItem(s,100,'rare','body');s.inventory=[item];
  item.suffixes=[];
  const veilMod=pobSpecialModsForItem(item,'veiled','prefixes')[0];
  item.prefixes=[makePobMod(item,veilMod.id,()=>.5)];
  const pool=pobSpecialModsForItem(item,'veiled','prefixes');
  const counts=new Map(pool.map(d=>[d.id,0]));
  const trials=3000;
  for(let seed=0;seed<trials;seed++){
    veil(item).unveilSeed=seed;
    const [first]=unveilOffer(s,item).choices;
    counts.set(first.id,counts.get(first.id)+1);
  }
  const totalWeight=pool.reduce((sum,d)=>sum+d.weight,0);
  for(const d of pool){
    const expected=trials*d.weight/totalWeight;
    assert.ok(counts.get(d.id)>expected*.55&&counts.get(d.id)<expected*1.6,
      `${d.id} weight ${d.weight}: got ${counts.get(d.id)}, expected ~${Math.round(expected)}`);
  }
  // Same affix seed on a different equipment id offers the same choices.
  veil(item).unveilSeed=99;
  const choices=unveilOffer(s,item).choices.map(a=>a.id);
  item.id='item-completely-different';
  assert.deepEqual(unveilOffer(s,item).choices.map(a=>a.id),choices);
});

test('a crafted modifier blocks its group from the unveil offer',()=>{
  let s,item,choices,current,blocked,bench;
  for(let seed=834651;seed<834651+50&&!bench;seed++){
    ({s,item}=fixture('body',100,seed,true));
    ({choices,current}=unveilOffer(s,item));
    blocked=choices[0].group;
    bench=pobSpecialModsForItem(item,'bench')
      .find(d=>d.group===blocked&&item[d.side].length<3);
  }
  assert.ok(bench,`bench counterpart for ${blocked}`);
  item[bench.side].push(makePobMod(item,bench.id,()=>.5));
  const next=unveilOffer(s,item);
  assert.ok(!next.reason,next.reason);
  assert.ok(next.choices.every(a=>a.group!==blocked));
  assert.ok(next.choices.length>=1);
  assert.equal(veil(item),current);
});

test('every reachable veiled group maps to an existing bench recipe group',()=>{
  const benchGroups=new Set(pobModGroups('bench'));
  // Legacy/flask/signature rows in ModVeiled.lua are unreachable on gear;
  // only groups that can actually be unveiled need a bench counterpart.
  const reachable=new Set();
  for(const base of ITEM_BASES)
    for(const d of pobSpecialModsForItem({baseId:base.id,level:100},'veiled'))
      reachable.add(d.group);
  assert.ok(reachable.size>50);
  for(const group of reachable){
    const benchGroup=benchGroupForVeiledGroup(group);
    assert.ok(benchGroups.has(benchGroup),`${group} -> ${benchGroup}`);
    assert.ok(isVeiledBenchGroup(benchGroup),benchGroup);
  }
  const s={benchUnlocks:[]};
  assert.equal(recordBenchUnlock(s,{group:'MinimumPowerChargesAndOnKillChance'}),
    'MinimumPowerCharges');
  assert.equal(recordBenchUnlock(s,{group:'MinimumPowerChargesAndOnKillChance'}),null);
  assert.ok(s.benchUnlocks.length>0&&s.benchUnlocks.every(id=>pobMod(id)?.group==='MinimumPowerCharges'));
});
