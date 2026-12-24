import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,claimOffline,createGame,generateItem,perform,serializeGame,deserializeGame,craftPreflight} from '../src/core/engine.mjs';
import {SLOTS} from '../src/core/data.mjs';
import {pobMod,pobModsForItem,pobSpecialModsForItem,validatePobMod,makePobMod} from '../src/items/pob-mods.mjs';
import {affixesHaveGroupConflict} from '../src/items/affix-groups.mjs';
import {affixes,rareSourceOptions} from '../src/items/source-mods.mjs';
import {awakeningCandidates} from '../src/items/currency-crafting.mjs';

function checkRare(item){
  const all=affixes(item);
  assert.ok(all.length>=4&&all.length<=6&&item.prefixes.length<=3&&item.suffixes.length<=3);
  assert.equal(affixesHaveGroupConflict(all,a=>pobMod(a.id)),false);
  for(const side of ['prefixes','suffixes'])for(const a of item[side]){
    assert.ok(validatePobMod(item,side,a));
    if(a.influence)assert.ok(item.influences.includes(a.influence));
  }
}

test('awakening guarantees both factions, chaos keeps the tags and rerolls from the weighted pool',()=>{
  const s=createGame('witch',931);s.level=100;s.gold=1e7;
  const use=(item,currency,donorId)=>{
    s.currency[currency]=1;
    const r=perform(s,'craft',{id:item.id,currency,donorId});assert.ok(r.ok,r.message);
  };
  const [ring,donor]=s.inventory=['ring1','ring2'].map(slot=>generateItem(s,85,'rare',slot));
  for(const [item,id] of [[ring,'hunter'],[donor,'redeemer']]){
    item.prefixes.length=2;item.suffixes.length=2;use(item,id);
  }
  assert.deepEqual(awakeningCandidates(s,ring),[donor]);
  use(ring,'awakener',donor.id);
  assert.deepEqual(s.inventory,[ring]);
  assert.deepEqual(new Set(affixes(ring).map(a=>a.influence).filter(Boolean)),new Set(['hunter','redeemer']));
  checkRare(ring);
  const counts=new Set();
  for(let i=0;i<100;i++){
    use(ring,'chaos');
    assert.deepEqual(ring.influences,['hunter','redeemer']);
    counts.add(affixes(ring).filter(a=>a.influence).length);
    checkRare(ring);
    assert.deepEqual(deserializeGame(serializeGame(s)).inventory,[ring]);
  }
  assert.ok(counts.has(0)&&counts.size>1);
  assert.ok(perform(s,'equip',{id:ring.id}).ok);s.running=true;
  const online=deserializeGame(serializeGame(s)),offline=deserializeGame(serializeGame(s));
  advanceGame(online,3600);claimOffline(offline,3600);
  assert.ok(online.kills>0);
  for(const k of ['kills','seed','equipment','inventory','gold','playerHp'])assert.deepEqual(offline[k],online[k],k);
});

test('essence reserves its source group while both rare rerolls preserve the base influence',()=>{
  const s=createGame('scion',824891);s.level=100;s.gold=1e9;
  const use=(item,currency)=>{
    s.currency[currency]=10000;
    const result=perform(s,'craft',{id:item.id,currency});assert.ok(result.ok,result.message);
  };
  for(const influence of ['crusader','redeemer','hunter','warlord'])for(const {id:slot} of SLOTS){
    const item=generateItem(s,100,'normal',slot);item.rarity='rare';s.inventory=[item];
    assert.ok(pobModsForItem({...item,influences:[influence]}).some(d=>d.influence===influence));
    use(item,influence);
    assert.deepEqual(rareSourceOptions(item),[[]]);
    s.currency.essence=10000;
    for(let attempt=0;attempt<100;attempt++){
      const currency=attempt%2?'essence':'chaos';
      use(item,currency);
      assert.deepEqual(item.influences,[influence]);
      assert.equal(affixes(item).filter(a=>a.artisan==='essence').length,attempt%2);
      checkRare(item);
    }
    assert.deepEqual(deserializeGame(serializeGame(s)).inventory,[item]);
  }
});

test('awakening rejects same-faction and ineligible donors before consuming either item or RNG',()=>{
  const s=createGame('scion',824892);s.level=100;s.gold=1e9;
  const [target,donor]=['hunter','redeemer'].map(influence=>{
    const item=generateItem(s,100,'normal','boots');item.rarity='rare';s.inventory.push(item);
    s.currency[influence]=1;
    assert.ok(perform(s,'craft',{id:item.id,currency:influence}).ok);
    return item;
  });
  s.currency.awakener=1;
  assert.deepEqual(awakeningCandidates(s,target),[donor]);
  for(const patch of [{influences:['hunter']},{protected:true},{insured:true},{corrupted:true},{mirrored:true},{slot:'body'}]){
    const state=structuredClone(s);
    const item=state.inventory.find(i=>i.id===target.id);
    Object.assign(state.inventory.find(i=>i.id===donor.id),patch);
    const before=structuredClone(state);
    assert.deepEqual(awakeningCandidates(state,item),[]);
    assert.ok(craftPreflight(state,item,'awakener',false,donor.id));
    const result=perform(state,'craft',{id:item.id,currency:'awakener',donorId:donor.id});
    assert.equal(result.ok,false);
    assert.deepEqual(state,before);
  }
});

test('reserved source selection blocks an essence sharing a fractured ordinary group',()=>{
  const s=createGame('scion',919);
  const item=generateItem(s,100,'normal','body');item.rarity='rare';
  item.prefixes=[{...makePobMod(item,'IncreasedLife7',()=>0),fractured:true}];
  const pool=pobSpecialModsForItem(item,'essence');
  const conflict=pool.find(d=>d.group==='IncreasedLife');
  const allowed=pool.find(d=>d.group!=='IncreasedLife');
  assert.ok(conflict&&allowed);
  assert.deepEqual(rareSourceOptions(item,conflict),[]);
  assert.deepEqual(rareSourceOptions(item,allowed),[[allowed]]);
});
