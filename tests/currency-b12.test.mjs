import test from 'node:test';
import assert from 'node:assert/strict';
import {CURRENCIES} from '../src/core/data.mjs';
import {SHARD_ORBS} from '../src/data/currency-data.mjs';
import {createGame,generateItem,perform,serializeGame,deserializeGame,craftPreflight} from '../src/core/engine.mjs';
import {pobModsForItem,makePobMod,pobElevationFor} from '../src/items/pob-mods.mjs';
import {grantVendorGains} from '../src/items/vendor.mjs';
import {rollCurrencyDrops} from '../src/core/systems.mjs';
import {createTestGame} from './helpers.mjs';

const all=item=>[...item.prefixes,...item.suffixes];
function game(seed=4242){
  const s=createTestGame('ranger',seed);s.level=100;
  for(const c of CURRENCIES)s.currency[c.id]=100;
  return s;
}
const reload=s=>deserializeGame(serializeGame(s));

test('binding orb makes a normal item rare with four linked sockets, jewellery without sockets',()=>{
  const s=game();
  const body=generateItem(s,85,'normal','body');s.inventory=[body];
  assert.ok(perform(s,'craft',{id:body.id,currency:'binding'}).ok);
  assert.equal(body.rarity,'rare');assert.ok(all(body).length>=4);
  assert.equal(body.sockets.colors.length,4);
  assert.deepEqual(body.sockets.linkGroups,[[0,1,2,3]]);
  assert.equal(s.currency.binding,99);reload(s);
  const ring=generateItem(s,85,'normal','ring1');s.inventory=[ring];
  assert.ok(perform(s,'craft',{id:ring.id,currency:'binding'}).ok);
  assert.equal(ring.rarity,'rare');assert.equal(ring.sockets,undefined);
  const before=structuredClone(s);
  assert.equal(perform(s,'craft',{id:ring.id,currency:'binding'}).ok,false);
  assert.deepEqual(s,before);
});

test('shaper and elder exalts grant their influence like the other four',()=>{
  const s=game();
  for(const influence of ['shaper','elder']){
    const item=generateItem(s,85,'rare','body');
    item.prefixes=item.prefixes.slice(0,2);item.suffixes=item.suffixes.slice(0,2);
    s.inventory=[item];
    const result=perform(s,'craft',{id:item.id,currency:influence});
    assert.ok(result.ok,result.message);
    assert.deepEqual(item.influences,[influence]);
    assert.ok(all(item).some(a=>a.influence===influence));
    reload(s);
  }
});

function dominanceFixture(s){
  const item=generateItem(s,100,'normal','body');
  item.rarity='rare';item.influences=['crusader','hunter'];
  item.prefixes=[];item.suffixes=[];
  const pool=pobModsForItem(item);
  const up=pool.find(d=>d.influence&&d.tier===1&&pobElevationFor(item,d.id));
  const other=pool.find(d=>d.influence&&d.id!==up.id&&d.group!==up.group&&d.side!==up.side);
  assert.ok(up&&other);
  item[up.side].push(makePobMod(item,up.id,()=>.5));
  item[other.side].push(makePobMod(item,other.id,()=>.5));
  s.inventory=[item];
  return item;
}
test('orb of dominance elevates one influence mod and removes another',()=>{
  const s=game();const item=dominanceFixture(s);
  const result=perform(s,'craft',{id:item.id,currency:'dominance'});
  assert.ok(result.ok,result.message);
  assert.equal(all(item).length,1);
  assert.equal(all(item)[0].elevated,true);
  assert.equal(s.currency.dominance,99);
  assert.deepEqual(reload(s).inventory,[item]);
  // No second influence mod left to remove: rejects atomically.
  const before=structuredClone(s);
  assert.equal(perform(s,'craft',{id:item.id,currency:'dominance'}).ok,false);
  assert.deepEqual(s,before);
  // A single non-T1 influence mod is not enough either.
  const plain=generateItem(s,85,'rare','body');
  plain.prefixes=plain.prefixes.slice(0,2);plain.suffixes=plain.suffixes.slice(0,2);
  s.inventory=[plain];
  assert.ok(perform(s,'craft',{id:plain.id,currency:'crusader'}).ok);
  assert.ok(craftPreflight(s,plain,'dominance'));
});

test('veiled chaos guarantees one veiled mod, veiled exalt adds one and respects crafted mods',()=>{
  const s=game();
  const item=generateItem(s,85,'rare','body');s.inventory=[item];
  assert.ok(perform(s,'craft',{id:item.id,currency:'veiled-chaos'}).ok);
  assert.equal(all(item).filter(a=>a.artisan==='veiled').length,1);
  reload(s);
  const other=generateItem(s,85,'rare','body');
  other.prefixes=other.prefixes.slice(0,2);other.suffixes=other.suffixes.slice(0,2);
  s.inventory=[other];
  const count=all(other).length;
  assert.ok(perform(s,'craft',{id:other.id,currency:'veiled-exalt'}).ok);
  assert.equal(all(other).length,count+1);
  assert.equal(all(other).filter(a=>a.artisan==='veiled').length,1);
  const before=structuredClone(s);
  assert.equal(perform(s,'craft',{id:other.id,currency:'veiled-exalt'}).ok,false);
  assert.deepEqual(s,before);
});

test('tainted socket orbs reroll corrupted gear and reject clean gear',()=>{
  const s=game();
  const item=generateItem(s,85,'rare','body');s.inventory=[item];
  for(const id of ['tainted-jeweller','tainted-fusing','tainted-chromatic']){
    const before=structuredClone(s);
    assert.equal(perform(s,'craft',{id:item.id,currency:id}).ok,false,id);
    assert.deepEqual(s,before,id);
  }
  item.corrupted=true;
  for(const id of ['tainted-jeweller','tainted-fusing','tainted-chromatic']){
    const result=perform(s,'craft',{id:item.id,currency:id});
    assert.ok(result.ok,`${id}: ${result.message}`);
    assert.ok(item.sockets.colors.length>=1&&item.sockets.colors.length<=6);
    assert.deepEqual(item.sockets.linkGroups.flat().sort((a,b)=>a-b),
      item.sockets.colors.map((_,i)=>i));
    reload(s);
  }
  // Corrupted uniques can be re-socketed too.
  let unique;
  for(let i=0;i<50&&!unique;i++){
    const candidate=generateItem(s,85,'unique','body');
    if(candidate.sockets?.colors.length)unique=candidate;
  }
  assert.ok(unique,'need a socketed unique body');
  unique.corrupted=true;s.inventory=[unique];
  const result=perform(s,'craft',{id:unique.id,currency:'tainted-chromatic'});
  assert.ok(result.ok,result.message);reload(s);
});

test('new shards merge 20 to 1 through vendor grants and drops',()=>{
  const s=game();
  for(const [shard,orb] of Object.entries(SHARD_ORBS)){
    s.currency[shard]=19;s.currency[orb]=0;
    grantVendorGains(s,{[shard]:1});
    assert.equal(s.currency[shard],0,shard);
    assert.equal(s.currency[orb],1,orb);
  }
  // A shard drop that crosses 20 merges immediately instead of piling up.
  s.currency['chaos-shard']=20;s.currency.chaos=0;
  rollCurrencyDrops(s,100);
  assert.ok(s.currency['chaos-shard']<20);
  assert.ok(s.currency.chaos>=1);
  for(const id of ['chaos-shard','regal-shard','annul-shard','exalt-shard','fracture-shard','mirror-shard']){
    const c=CURRENCIES.find(x=>x.id===id);
    assert.ok(c.rate>0&&c.group==='碎片'&&c.targets.length===0,id);
  }
});

test('deferred families keep no fake currency entry',()=>{
  const ids=new Set(CURRENCIES.map(c=>c.id));
  for(const id of ['jewel','essence','veiled','tempering','tailoring','instilling','enkindling',
    'tainted-catalyst','fossil','catalyst','oil','scarab','divination-card','tattoo','omen'])
    assert.equal(ids.has(id),false,id);
  assert.equal(new Set(CURRENCIES.map(c=>c.id)).size,CURRENCIES.length);
  for(const c of CURRENCIES)assert.ok(c.description.length>4&&c.name,c.id);
});
