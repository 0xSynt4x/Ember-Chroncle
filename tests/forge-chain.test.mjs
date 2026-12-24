import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,claimOffline,craftingFee,createGame,deserializeGame,generateItem,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {applyBase,basesFor} from '../src/items/item-bases.mjs';
import {pobMod,validatePobMod} from '../src/items/pob-mods.mjs';
import {random} from '../src/core/systems.mjs';

const mods=i=>[...i.prefixes,...i.suffixes];
const baseOf=({id,baseId,baseName,base,implicit,implicits,level,quality})=>
  structuredClone({id,baseId,baseName,base,implicit,implicits,level,quality});
function act(s,action,p){
  const result=perform(s,action,p);assert.ok(result.ok,`${action} ${JSON.stringify(p)}: ${result.message}`);
}
function reject(s,action,p){
  const before=structuredClone(s);
  assert.equal(perform(s,action,p).ok,false);assert.deepEqual(s,before);
}
function craft(s,item,currency){
  const gold=s.gold-craftingFee(item,currency),wallet={...s.currency};wallet[currency]--;
  act(s,'craft',{id:item.id,currency});assert.equal(s.gold,gold);assert.deepEqual(s.currency,wallet);
}

for(const side of ['prefixes','suffixes'])test(`blessed base through fractured ${side}, targeted reforges, catalysis, divine and one-hour replay`,()=>{
  const seed=2;
  const s=createGame('scion',seed);s.level=100;s.gold=1e6;
  Object.assign(s.currency,{blessed:1,alchemy:1,fracture:2,chaos:8,essence:1,divine:1,scour:1,regal:1});
  const item=generateItem(s,100,'normal','ring1'),{id}=item;s.inventory=[item];
  applyBase(item,basesFor('ring1').find(b=>b.english==='Coral Ring'));
  s.seed=seed;
  const original=baseOf(item);craft(s,item,'blessed');
  const base=baseOf(item);assert.equal(base.baseId,original.baseId);
  assert.equal(base.implicit.stat,'maxHp');assert.notEqual(base.implicit.value,original.implicit.value);
  assert.deepEqual(base.implicits,[base.implicit]);
  craft(s,item,'alchemy');assert.equal(item.rarity,'rare');
  const prior={prefixes:structuredClone(item.prefixes),suffixes:structuredClone(item.suffixes)};
  // Pick a roll in the requested side, leaving the life group available for reforge.
  const candidates=mods(item);
  const index=candidates.findIndex(a=>item[side].includes(a)&&a.group!=='IncreasedLife');
  assert.ok(index>=0);
  for(s.seed=1;Math.floor(random({seed:s.seed})*candidates.length)!==index;s.seed++)assert.ok(s.seed<100000);
  craft(s,item,'fracture');
  const fractured=mods(item).find(a=>a.fractured);assert.ok(fractured);
  const fracturedSide=item.prefixes.includes(fractured)?'prefixes':'suffixes';
  const fixed=structuredClone(fractured);
  assert.deepEqual(item[fracturedSide],prior[fracturedSide].map(a=>a.id===fixed.id?{...a,fractured:true}:a));
  assert.deepEqual(fixed,{...prior[fracturedSide].find(a=>a.id===fixed.id),fractured:true});
  function check(i){
    assert.deepEqual(baseOf(i),base);assert.deepEqual(mods(i).filter(a=>a.fractured),[fixed]);
    for(const a of mods(i))assert.ok(validatePobMod(i,pobMod(a.id).side,a));
    assert.ok(i[side].some(a=>a.fractured));assert.equal(new Set(mods(i).map(a=>a.group)).size,mods(i).length);
  }
  check(item);reject(s,'craft',{id,currency:'fracture'});
  for(const [keep,reroll,tag,tags] of [
    ['suffixes','prefixes','life',['life']],
    ['prefixes','suffixes','defense',['defences','resistance','block']]
  ]){
    const kept=structuredClone(item[keep]),gold=s.gold,chaos=s.currency.chaos;
    act(s,'reforge',{id,keep,tag});check(item);assert.deepEqual(item[keep],kept);
    assert.ok(item[reroll].some(a=>!a.fractured&&tags.some(t=>pobMod(a.id).tags.includes(t))));
    assert.equal(s.gold,gold-2000);assert.equal(s.currency.chaos,chaos-4);
  }
  reject(s,'reforge',{id,keep:'prefixes',tag:'defense'});
  act(s,'catalyze',{id,tag:'life'});assert.deepEqual(item.catalyst,{tag:'life',quality:5});
  const hp=getStats(s).maxHp;act(s,'equip',{id,slot:'ring1'});assert.ok(getStats(s).maxHp>hp);
  const loaded=deserializeGame(serializeGame(s)),ring=loaded.equipment.ring1;
  assert.deepEqual(ring,item);assert.deepEqual(getStats(loaded),getStats(s));
  const before=structuredClone(mods(item)),identity=arr=>arr.map(({value,values,...rest})=>rest);
  craft(s,item,'divine');craft(loaded,ring,'divine');check(ring);
  assert.deepEqual(ring,item);assert.equal(loaded.seed,s.seed);assert.deepEqual(ring.catalyst,{tag:'life',quality:5});
  assert.deepEqual(identity(mods(ring)),identity(before));assert.notDeepEqual(mods(ring),before);

  loaded.running=true;const save=serializeGame(loaded),online=deserializeGame(save),offline=deserializeGame(save);
  assert.deepEqual(online.equipment.ring1,ring);assert.deepEqual(getStats(online),getStats(loaded));
  for(let frame=0;frame<14400;frame++)advanceGame(online,.25);
  claimOffline(offline,3600);assert.ok(online.kills>loaded.kills);assert.deepEqual(offline,online);
  assert.deepEqual(offline.equipment.ring1,ring);

  craft(s,item,'scour');check(item);assert.equal(item.rarity,'magic');assert.deepEqual(mods(item),[fixed]);
  assert.equal(item.catalyst,undefined);assert.deepEqual(deserializeGame(serializeGame(s)).equipment.ring1,item);
  craft(s,item,'regal');check(item);assert.equal(item.rarity,'rare');assert.equal(mods(item).length,2);
});
