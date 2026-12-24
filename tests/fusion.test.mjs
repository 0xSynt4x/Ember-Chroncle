import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,generateItem,perform,serializeGame,deserializeGame} from '../src/core/engine.mjs';
import {fusionOffer} from '../src/items/fusion.mjs';
import {fusionView} from '../src/ui/fusion-view.mjs';
import {makePobMod,pobModText,validatePobMod} from '../src/items/pob-mods.mjs';
import {applyBase,ITEM_BASES} from '../src/items/item-bases.mjs';

const reload=s=>deserializeGame(serializeGame(s));
function roll(item,id){
  const affix=makePobMod(item,id,()=>.999999);
  assert.ok(affix,`${id} is legal on ${item.baseName} at ${item.level}`);
  return affix;
}
function fixture(level=100){
  const s=createGame('scion',64521);s.level=100;s.gold=1e8;s.currency.chaos=10000;
  const item=generateItem(s,level,'rare','ring1'),donor=generateItem(s,100,'rare','ring2');
  item.prefixes=[roll(item,'IncreasedMana1')];item.suffixes=[roll(item,'FireResist1'),roll(item,'Strength1')];
  donor.prefixes=[roll(donor,'AddedFireDamage9')];donor.suffixes=[roll(donor,'IncreasedAttackSpeed1')];s.inventory=[donor,item];
  return {s,item,donor,p:{id:item.id,donorId:donor.id,mod:donor.prefixes[0].id}};
}
function reject(s,p,label){
  const before=structuredClone(s);
  assert.equal(perform(s,'fuse',p).ok,false,label);assert.deepEqual(s,before,label);
}

test('either side transfers one exact same-level roll between rings, spends the quote once and survives reload',()=>{
  for(const side of ['prefixes','suffixes']){
    const {s,item,donor,p}=fixture(),before=structuredClone(s);
    const {reason,choices,fee,cost}=fusionOffer(s,item,donor);
    assert.deepEqual(s,before);assert.ok(!reason,reason);assert.ok(fee>0&&cost>0);
    const source=structuredClone(donor[side][0]);p.mod=source.id;
    const choice=choices.find(a=>a.id===source.id);
    assert.deepEqual(choice,source);
    assert.notEqual(choice.values,donor[side][0].values);
    assert.ok(fusionView(s,item,String).includes(pobModText(source)));
    s.gold=fee;s.currency.chaos=cost;
    const result=perform(s,'fuse',p);assert.ok(result.ok,result.message);
    assert.equal(s.gold,0);assert.deepEqual(s.currency,{...before.currency,chaos:0});
    assert.deepEqual(s.inventory,[item]);
    for(const k of ['prefixes','suffixes']){
      const expected=before.inventory[1][k];if(k===side)expected.push(source);
      assert.deepEqual(item[k],expected);
    }
    const saved=reload(s);assert.deepEqual(saved.inventory,[item]);assert.equal(saved.gold,0);assert.equal(saved.currency.chaos,0);
    saved.gold=fee;saved.currency.chaos=cost;reject(saved,p,'spent donor');
  }
});

test('level 20 rings reject level 24 life and inherit the exact previewed level 18 T5 roll',()=>{
  const {s,item,donor,p}=fixture(20);
  donor.prefixes=[roll(donor,'IncreasedLife4')];p.mod=donor.prefixes[0].id;
  assert.equal(fusionOffer(s,item,donor).choices.some(a=>a.id===p.mod),false);
  reject(s,p,'unavailable life tier');
  donor.prefixes=[roll(donor,'IncreasedLife3')];p.mod=donor.prefixes[0].id;
  const choice=fusionOffer(s,item,donor).choices.find(a=>a.id===p.mod);
  assert.deepEqual(choice,donor.prefixes[0]);assert.equal(choice.tier,5);
  const result=perform(s,'fuse',p);assert.ok(result.ok,result.message);
  assert.equal(item.prefixes.find(a=>a.id===p.mod).value,choice.value);
  assert.deepEqual(reload(s).inventory,[item]);
});

test('full sides and special sources cannot be forced while another choice remains',()=>{
  for(const mode of ['full','bench','veiled','essence','influence']){
    const {s,item,donor,p}=fixture();
    if(mode==='full')item.prefixes.push(roll(item,'IncreasedLife7'),roll(item,'AddedColdDamage9'));
    else {
      if(mode==='influence')donor.influences=item.influences=['hunter'];
      p.mod={bench:'bench:1',veiled:'veiled:JunMasterVeiledAddedFireAndColdDamage',
        essence:'essence:1:1:IncreasedEnergyShield1',influence:'LifeGainPerTargetInfluence1'}[mode];
      donor.prefixes=[roll(donor,p.mod)];
    }
    assert.deepEqual(reload(s).inventory,s.inventory,mode);
    assert.deepEqual(fusionOffer(s,item,donor).choices.map(a=>a.id),[donor.suffixes[0].id],mode);
    reject(s,p,mode);
  }
});

test('a Hunter life-on-hit prefix blocks a normal suffix in the same source group',()=>{
  const {s,item,donor,p}=fixture();item.influences=['hunter'];
  item.prefixes.push(roll(item,'LifeGainPerTargetInfluence1'));
  donor.suffixes=[roll(donor,'LifeGainPerTarget1')];p.mod=donor.suffixes[0].id;
  assert.equal(item.prefixes.at(-1).group,donor.suffixes[0].group);
  assert.deepEqual(reload(s).inventory,s.inventory);
  assert.deepEqual(fusionOffer(s,item,donor).choices,[donor.prefixes[0]]);
  reject(s,p,'cross-side group');
});

test('a transferred attack speed roll keeps its numbers and is ranked on the destination base',()=>{
  const {s}=fixture();
  const item=generateItem(s,100,'rare','weapon','bow'),donor=generateItem(s,100,'rare','weapon','axe');
  applyBase(item,ITEM_BASES.find(b=>b.english==='Crude Bow'));
  applyBase(donor,ITEM_BASES.find(b=>b.english==='Rusted Hatchet'));
  item.prefixes=[];item.suffixes=[];donor.prefixes=[];
  const source=roll(donor,'LocalIncreasedAttackSpeed1');donor.suffixes=[source];s.inventory=[item,donor];
  assert.equal(source.tier,8);
  const [choice]=fusionOffer(s,item,donor).choices;
  assert.deepEqual(choice,{...source,tier:5});assert.ok(validatePobMod(item,'suffixes',choice));
  assert.ok(perform(s,'fuse',{id:item.id,donorId:donor.id,mod:source.id}).ok);
  assert.deepEqual(reload(s).inventory[0].suffixes,[choice]);
});

test('stale selection, unsafe gear and missing resources reject atomically including RNG',()=>{
  for(const target of ['item','donor'])for(const patch of [{insured:true},{corrupted:true},{mirrored:true},{rarity:'magic'}]){
    const f=fixture();Object.assign(f[target],patch);reject(f.s,f.p,target+JSON.stringify(patch));
  }
  for(const [label,change] of Object.entries({
    protected:({donor})=>donor.protected=true,
    fractured:({donor})=>donor.suffixes[0].fractured=true,
    invalidRoll:({donor})=>donor.prefixes[0].values[1]=9999,
    slot:({donor})=>donor.slot='belt',
    equipped:({s,donor})=>{s.inventory.shift();s.equipment[donor.slot]=donor;},
    self:({p})=>p.donorId=p.id,
    missing:({p})=>p.id='missing',
    invalid:({p})=>p.mod='unknown',
    gold:({s,item,donor})=>s.gold=fusionOffer(s,item,donor).fee-1,
    chaos:({s,item,donor})=>s.currency.chaos=fusionOffer(s,item,donor).cost-1
  })){
    const f=fixture();change(f);reject(f.s,f.p,label);
  }
});
