import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,generateItem,perform,serializeGame,deserializeGame} from '../src/core/engine.mjs';
import {awakeningCandidates} from '../src/items/currency-crafting.mjs';
import {affixesHaveGroupConflict} from '../src/items/affix-groups.mjs';
import {makePobMod,pobMod,validatePobMod} from '../src/items/pob-mods.mjs';
import {applyBase,ITEM_BASES} from '../src/items/item-bases.mjs';
import {affixes} from '../src/items/source-mods.mjs';

function fixture(slot='helmet',donorSlot=slot){
  const s=createGame('witch',6721);s.level=100;s.gold=1e7;s.currency.awakener=2;s.inventory=[];
  function influenced(part,level,currency){
    const item=generateItem(s,level,'rare',part);
    if(item.prefixes.length===3)item.prefixes.pop();
    s.inventory.push(item);s.currency[currency]=1;
    const result=perform(s,'craft',{id:item.id,currency});assert.ok(result.ok,result.message);
    return item;
  }
  const spare=influenced(slot,90,'redeemer'),donor=influenced(donorSlot,85,'hunter'),target=influenced(slot,95,'crusader');
  return {s,spare,donor,target,p:{id:target.id,currency:'awakener',donorId:donor.id}};
}

function reject(s,p,label){
  const before=structuredClone(s);
  assert.equal(perform(s,'craft',p).ok,false,label);
  assert.deepEqual(s,before,label);
}

for(const [slot,source] of [['helmet','helmet'],['ring1','ring2'],['ring2','ring1']]){
  test(`awakener ${source} → ${slot}: only the selected donor disappears, including after reload`,()=>{
    const {s,spare,donor,target,p}=fixture(slot,source),before=structuredClone(s);
    assert.deepEqual(awakeningCandidates(s,target),[spare,donor]);
    const result=perform(s,'craft',p);assert.ok(result.ok,result.message);
    assert.deepEqual(s.inventory,[before.inventory[0],target]);
    for(const key of ['id','slot','level','baseId','baseName','base','implicits','rarity'])assert.deepEqual(target[key],before.inventory[2][key],key);
    assert.deepEqual(target.influences,['crusader','hunter']);
    const resultMods=affixes(target);
    for(const original of before.inventory.slice(1).flatMap(affixes).filter(a=>a.influence)){
      assert.deepEqual(resultMods.find(a=>a.id===original.id),original);
    }
    assert.equal(affixesHaveGroupConflict(resultMods),false);
    for(const side of ['prefixes','suffixes'])for(const affix of target[side])assert.ok(validatePobMod(target,side,affix));
    assert.deepEqual(s.currency,{...before.currency,awakener:1});
    const saved=deserializeGame(serializeGame(s));
    assert.deepEqual(saved.inventory,s.inventory);assert.deepEqual(saved.currency,s.currency);
    reject(saved,{...p,id:spare.id},'consumed donor');
  });
}

test('awakener never falls back to another eligible donor for omitted, stale or self IDs',()=>{
  const {s,p}=fixture();
  reject(s,{currency:p.currency,id:p.id},'no donor');
  reject(s,{currency:p.currency,donorId:p.donorId},'no target');
  for(const donorId of ['',null,'stale',p.id])reject(s,{...p,donorId},String(donorId));
});

test('a different slot is not interchangeable and both items must be single-influence rares',()=>{
  const {s,target,spare,p}=fixture('helmet','boots');
  assert.deepEqual(awakeningCandidates(s,target),[spare]);
  reject(s,p,'wrong slot');
  for(const patch of [{rarity:'magic'},{influences:[]},{influences:['crusader','warlord']}]){
    const f=fixture();Object.assign(f.target,patch);
    assert.deepEqual(awakeningCandidates(f.s,f.target),[]);
    reject(f.s,f.p,JSON.stringify(patch));
  }
});

test('unsafe or incompatible donors are hidden and refused without changing gear, currency or RNG',()=>{
  for(const [label,change] of Object.entries({
    protected:i=>i.protected=true,insured:i=>i.insured=true,mirrored:i=>i.mirrored=true,corrupted:i=>i.corrupted=true,
    prefix:i=>i.prefixes[0].fractured=true,suffix:i=>i.suffixes[0].fractured=true,
    magic:i=>i.rarity='magic',same:i=>i.influences=['crusader'],none:i=>i.influences=[],dual:i=>i.influences.push('warlord'),
    equipped:(i,s)=>{s.inventory.splice(s.inventory.indexOf(i),1);s.equipment[i.slot]=i;}
  })){
    const {s,target,donor,spare,p}=fixture();
    change(donor,s);
    assert.deepEqual(awakeningCandidates(s,target),[spare],label);
    reject(s,p,label);
  }
});

const gloveMods={
  shaper:'IncreasedCastSpeedUber1',
  elder:'IncreasedAttackSpeedUber1',
  hunter:'ChanceToIntimidateOnHitInfluence1',
  crusader:'ConvertPhysicalToFireInfluence1',
  redeemer:'AddedPhysicalDamageCritRecentlyInfluence1',
  warlord:'AvoidStunInfluence3',
};

function gloves(left,right,level=100){
  const s=createGame('witch',42);
  s.level=100;
  s.gold=1e7;
  s.currency.awakener=1;
  const pair=[left,right].map(([influence,...ids],index)=>{
    const item=generateItem(s,index?100:level,'normal','gloves');
    applyBase(item,ITEM_BASES.find(b=>b.english==='Iron Gauntlets'),()=>.5);
    item.rarity='rare';
    item.influences=[influence];
    for(const id of ids){
      const mod=makePobMod(item,id,()=>index ? .999999 : 0);
      assert.equal(mod?.influence,influence,id);
      item[pobMod(id).side].push(mod);
    }
    return item;
  });
  s.inventory=pair;
  const [target,donor]=pair;
  return {s,target,donor,p:{id:target.id,currency:'awakener',donorId:donor.id}};
}

test('六势力全部 30 种目标与祭品组合保留原词缀与全部掷值，合并后仍可读档',()=>{
  for(const left of Object.entries(gloveMods))for(const right of Object.entries(gloveMods)){
    if(left[0]===right[0])continue;
    const {s,target,donor,p}=gloves(left,right);
    for(const id of ['shaper','elder'])assert.ok(!Object.hasOwn(s.currency,id));
    const original=structuredClone(s.inventory.flatMap(affixes));
    const before=structuredClone(s);
    assert.deepEqual(awakeningCandidates(s,target),[donor]);
    assert.deepEqual(s,before);
    const result=perform(s,'craft',p);
    assert.ok(result.ok,result.message);
    assert.deepEqual(target.influences,[left[0],right[0]]);
    for(const mod of original)assert.deepEqual(affixes(target).find(a=>a.id===mod.id),mod);
    assert.ok(affixes(target).length>=4&&target.prefixes.length<=3&&target.suffixes.length<=3);
    assert.deepEqual(deserializeGame(serializeGame(s)).inventory,[target]);
  }
});

test('两件升华手套觉醒保留双方 Maven 隐含组和掷值，污秽降阶时清除升华标记',()=>{
  const {s,target,p}=gloves(['crusader','ConvertPhysicalToFireInfluenceMaven'],['hunter','AilmentDurationInfluenceMaven']);
  const original=structuredClone(s.inventory.flatMap(affixes));
  assert.ok(original.every(a=>a.elevated));
  assert.ok(perform(s,'craft',p).ok);
  const result=affixes(target).filter(a=>a.elevated);
  assert.equal(result.length,2);
  for(const mod of original)assert.deepEqual(result.find(a=>a.id===mod.id),mod);
  assert.deepEqual(deserializeGame(serializeGame(s)).inventory,[target]);
  for(const [seed,expected] of [[20000,'ConvertPhysicalToFireMaven'],[15000,'ConvertPhysicalToFire']]){
    const trial=structuredClone(s);
    trial.currency['tainted-teardrop']=1;
    trial.inventory[0].corrupted=true;
    trial.seed=seed;
    assert.ok(perform(trial,'craft',{id:target.id,currency:'tainted-teardrop'}).ok);
    const mod=trial.inventory[0].prefixes[0];
    assert.equal(mod.group,expected);
    assert.equal(mod.tier,1);
    assert.equal(mod.elevated,seed===20000 ? true : undefined);
    assert.deepEqual(deserializeGame(serializeGame(trial)).inventory,trial.inventory);
  }
});

test('仅有势力标签、同组互斥和目标物等不足的祭品均不能觉醒，拒绝时资源和随机数不变',()=>{
  for(const {s,target,p} of [
    gloves(['shaper'],['elder',gloveMods.elder]),
    gloves(['shaper',gloveMods.shaper],['elder']),
    gloves(['shaper','FireDamageOverTimeMultiplierUber1___'],['hunter','FireDamageOverTimeMultiplierInfluence1_']),
    gloves(['shaper',gloveMods.shaper],['hunter',gloveMods.hunter],84),
  ]){
    assert.deepEqual(awakeningCandidates(s,target),[]);
    reject(s,p,'incompatible original rolls');
  }
});

test('多条势力词缀只在可共存的原组合中抽取，存档后重试得到相同结果',()=>{
  const chosen=new Set();
  for(const seed of [1,15000]){
    const {s,target,p}=gloves(['shaper','FireDamageOverTimeMultiplierUber1___'],
      ['hunter','FireDamageOverTimeMultiplierInfluence1_',gloveMods.hunter,'ChanceToImpaleInfluence1']);
    s.seed=seed;
    const saved=deserializeGame(serializeGame(s));
    assert.ok(perform(s,'craft',p).ok);
    assert.ok(perform(saved,'craft',p).ok);
    assert.deepEqual(saved.inventory,s.inventory);
    assert.equal(saved.seed,s.seed);
    assert.ok(affixes(target).some(a=>a.id==='FireDamageOverTimeMultiplierUber1___'));
    assert.ok(!affixes(target).some(a=>a.id==='FireDamageOverTimeMultiplierInfluence1_'));
    chosen.add(target.prefixes[0].id);
  }
  assert.deepEqual(chosen,new Set([gloveMods.hunter,'ChanceToImpaleInfluence1']));
});
