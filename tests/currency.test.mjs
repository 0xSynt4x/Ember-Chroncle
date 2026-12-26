import test from 'node:test';
import assert from 'node:assert/strict';
import {CURRENCIES} from '../src/core/data.mjs';
import {EXTRA_CURRENCIES} from '../src/data/currency-data.mjs';
import {rollEldritch} from '../src/items/pob-eldritch.mjs';
import {generateItem,perform,serializeGame,deserializeGame,getStats} from '../src/core/engine.mjs';
import {pobModsForItem,makePobMod,pobElevationFor} from '../src/items/pob-mods.mjs';
import {generateFlask} from '../src/items/flasks.mjs';
import {pobUniquesFor} from '../src/items/pob-uniques.mjs';
import {TREE_NODES} from '../src/core/talent-tree.mjs';
import {createTestGame as createGame} from './helpers.mjs';
import {generateMap,rollCurrencyDrops} from '../src/core/systems.mjs';
const finiteShape=value=>typeof value==='number'?Number.isFinite(value):value===null||typeof value!=='object'||Object.values(value).every(finiteShape);

function fixture(id,seed=8193){
  const s=createGame('ranger',seed);s.level=100;s.highestZone=11;s.bosses[11]=1;for(const c of CURRENCIES)s.currency[c.id]=100;
  const slot=id==='awakener'?'ring1':['sacred','tainted-armourer','dominance'].includes(id)||id.includes('ember')||id.includes('ichor')||id.startsWith('eldritch-')||id==='conflict'?'body':'weapon';
  let item=generateItem(s,85,['chance','binding'].includes(id)?'normal':id==='ancient'?'unique':'rare',slot);
  if(id==='tainted-mythic'){
    for(let n=0;n<100&&!pobUniquesFor(item.baseId,item.level).length;n++)item=generateItem(s,85,'rare',slot);
    assert.ok(pobUniquesFor(item.baseId,item.level).length);
  }
  s.inventory=[item];
  if(id.startsWith('tainted-'))item.corrupted=true;
  if(['shaper','elder','crusader','redeemer','hunter','warlord','veiled-exalt'].includes(id)){
    item.prefixes=item.prefixes.slice(0,2);item.suffixes=item.suffixes.slice(0,2);
  }
  if(id==='dominance'){
    item.level=100;item.influences=['crusader','hunter'];item.prefixes=[];item.suffixes=[];
    const pool=pobModsForItem(item);
    const up=pool.find(d=>d.influence&&d.tier===1&&pobElevationFor(item,d.id));
    const other=pool.find(d=>d.influence&&d.id!==up.id&&d.group!==up.group&&d.side!==up.side);
    assert.ok(up&&other,'dominance fixture needs an upgradeable T1 influence mod');
    item[up.side].push(makePobMod(item,up.id,()=>.5));
    item[other.side].push(makePobMod(item,other.id,()=>.5));
  }
  if(id.startsWith('eldritch-')||id==='conflict')item.eldritch={ember:rollEldritch(item,'ember',2,()=>0),ichor:rollEldritch(item,'ichor',1,()=>0)};
  // Ember outranks ichor, so prefixes are the dominant side; eldritch-exalt
  // adds there and legitimately refuses a full side, so leave it room.
  if(id==='eldritch-exalt')item.prefixes=item.prefixes.slice(0,2);
  if(id==='awakener'){
    const donor=generateItem(s,85,'rare','ring2');
    s.inventory.push(donor);
    for(const [gear,currency] of [[item,'crusader'],[donor,'hunter']]){
      gear.prefixes=gear.prefixes.slice(0,2);
      gear.suffixes=gear.suffixes.slice(0,2);
      const result=perform(s,'craft',{id:gear.id,currency});
      assert.ok(result.ok,result.message);
    }
  }
  return {s,item};
}
test('all added currency actions have concrete effects, consume exactly one, and produce valid saves',()=>{
  for(const c of EXTRA_CURRENCIES){
    const {s,item}=fixture(c.id);let type='craft',p={id:item.id,currency:c.id};
    if(c.group==='碎片'){ // shards only merge into whole orbs, never craft
      assert.equal(perform(s,'craft',p).ok,false,c.id);continue;
    }
    if(c.group==='插槽'){ // socket orbs are consumed in the socket panel
      const weapon=s.equipment.weapon;
      const mainGem=weapon.sockets.gemIds[0];
      weapon.sockets={colors:['红'],gemIds:[mainGem],linkGroups:[[0]]};
      const action=c.id==='jeweller'?'add':c.id==='chromatic'?'paint0':'link';
      if(c.id==='fusing')weapon.sockets={colors:['红','绿'],gemIds:[mainGem,null],linkGroups:[[0],[1]]};
      const result=perform(s,'socket',{id:action});
      assert.equal(result.ok,true,`${c.id}: ${result.message}`);
      assert.equal(s.currency[c.id],99,c.id);
      assert.doesNotThrow(()=>deserializeGame(serializeGame(s)),c.id);
      continue;
    }
    if(c.id==='awakener')p.donorId=s.inventory[1].id;
    if(c.targets.includes('map')){const map=generateMap(s,5);s.maps=[map];type='map-craft';p.id=map.id;}
    if(c.targets.includes('flask')){
      const flask=generateFlask(()=>.5,30,'fixture-flask');flask.quality=0;s.flaskBag=[flask];
      type='flask-craft';p.id=flask.id;
    }else if(c.targets.some(t=>['gem','account'].includes(t))){
      type='currency-use';p.id='split';
      if(c.id==='regret'){
        const nodeId=TREE_NODES.find(n=>n.connections.includes(s.allocated[0])).id;
        assert.ok(perform(s,'allocate',{nodeId}).ok);
      }
    }
    const result=perform(s,type,p);assert.equal(result.ok,true,`${c.id}: ${result.message}`);assert.equal(s.currency[c.id],99,c.id);assert.doesNotThrow(()=>deserializeGame(serializeGame(s)),c.id);
    assert.ok(Object.values(getStats(s)).every(finiteShape));
  }
});
test('all added currency rejects the wrong target atomically and there is no currency shop',()=>{
  for(const c of EXTRA_CURRENCIES){const {s,item}=fixture(c.id);const before=structuredClone(s);assert.equal(perform(s,'buy',{currency:c.id}).ok,false);assert.deepEqual(s,before);
    if(!c.targets.includes('map')){const map=generateMap(s,2);s.maps=[map];const snap=structuredClone(s);assert.equal(perform(s,'map-craft',{id:map.id,currency:c.id}).ok,false,c.id);assert.deepEqual(s,snap);}
  }
});
test('fractured identity and value survive chaos/divine/scour and cannot be annulled',()=>{
  const {s,item}=fixture('fracture');perform(s,'craft',{id:item.id,currency:'fracture'});const locked=structuredClone([...item.prefixes,...item.suffixes].find(a=>a.fractured));
  for(let i=0;i<20;i++){assert.ok(perform(s,'craft',{id:item.id,currency:'chaos'}).ok);assert.deepEqual([...item.prefixes,...item.suffixes].find(a=>a.fractured),locked);}
  perform(s,'craft',{id:item.id,currency:'divine'});assert.deepEqual([...item.prefixes,...item.suffixes].find(a=>a.fractured),locked);
  perform(s,'craft',{id:item.id,currency:'scour'});assert.equal(item.rarity,'magic');assert.equal(item.prefixes.length+item.suffixes.length,1);
  const before=structuredClone(s);assert.equal(perform(s,'craft',{id:item.id,currency:'annul'}).ok,false);assert.deepEqual(s,before);assert.doesNotThrow(()=>deserializeGame(serializeGame(s)));
});
test('mirrors duplicate once without sharing mutable references and copy cannot be crafted',()=>{
  const {s,item}=fixture('mirror');perform(s,'craft',{id:item.id,currency:'mirror'});assert.equal(s.inventory.length,2);const copy=s.inventory.find(i=>i.id!==item.id);assert.equal(copy.mirrored,true);assert.deepEqual(copy.prefixes,item.prefixes);assert.notEqual(copy.prefixes,item.prefixes);
  for(const c of CURRENCIES.filter(c=>c.targets.includes('gear'))){const before=structuredClone(s);assert.equal(perform(s,'craft',{id:copy.id,currency:c.id}).ok,false);assert.deepEqual(s,before);}
  while(s.inventory.length<s.inventoryLimit)s.inventory.push(generateItem(s,1));const snap=structuredClone(s);assert.equal(perform(s,'craft',{id:item.id,currency:'mirror'}).ok,false);assert.deepEqual(s,snap);
});
test('corruption is irreversible and only appropriate tainted stones work afterwards',()=>{
  const {s,item}=fixture('vaal');perform(s,'craft',{id:item.id,currency:'vaal'});assert.equal(item.corrupted,true);
  for(const id of ['chaos','divine','exalt','scour','vaal','mirror','blessed','bench']){const before=structuredClone(s);assert.equal(perform(s,id==='bench'?'bench':'craft',{id:item.id,currency:id,mod:'bench-life'}).ok,false,id);assert.deepEqual(s,before);}
  assert.ok(perform(s,'craft',{id:item.id,currency:'tainted-whetstone'}).ok);assert.doesNotThrow(()=>deserializeGame(serializeGame(s)));
});
test('awakener consumes one explicit compatible donor and preserves the target identity',()=>{
  const {s,item}=fixture('awakener'),donor=s.inventory[1],id=item.id,before=structuredClone(s);assert.equal(perform(s,'craft',{id,currency:'awakener',donorId:'missing-donor'}).ok,false);assert.deepEqual(s,before);
  assert.ok(perform(s,'craft',{id,currency:'awakener',donorId:donor.id}).ok);assert.equal(item.id,id);assert.equal(s.inventory.some(i=>i.id===donor.id),false);assert.deepEqual(item.influences,['crusader','hunter']);assert.equal(s.inventory.length,1);assert.doesNotThrow(()=>deserializeGame(serializeGame(s)));
});
test('removed custom crafting (elevate/fusion/reforge/insurance/shop) is rejected without side effects',()=>{
  const {s,item}=fixture('chaos');
  assert.equal(CURRENCIES.some(c=>c.id==='lock'),false);
  assert.ok(CURRENCIES.some(c=>c.id==='dominance'));
  for(const action of ['elevate','fuse','reforge','buy']){
    const before=structuredClone(s);
    assert.equal(perform(s,action,{id:item.id,currency:'chaos',mod:'x',donorId:'y',keep:'prefixes',tag:'life'}).ok,false,action);
    assert.deepEqual(s,before,action);
  }
  assert.equal('insured' in item,false);
});
test('tainted mythic has both real destruction and unique outcomes without duplicating items',()=>{
  let destroyed=0,unique=0;for(let seed=1;seed<=50;seed++){const {s,item}=fixture('tainted-mythic',seed*971);perform(s,'craft',{id:item.id,currency:'tainted-mythic'});if(s.inventory.length===0)destroyed++;else{assert.equal(s.inventory.length,1);assert.equal(s.inventory[0].rarity,'unique');assert.equal(s.inventory[0].corrupted,true);unique++;}assert.equal(s.currency['tainted-mythic'],99);assert.doesNotThrow(()=>deserializeGame(serializeGame(s)));}
  assert.ok(destroyed>10&&unique>10);
});
test('gem quality and single-bottle bauble quality have real, capped effects without repeated-use resource loss',()=>{
  const s=createGame();s.currency.gemcutter=25;s.currency.bauble=25;const dps=getStats(s).dps;
  const flask=generateFlask(()=>.5,30,'bauble-flask');flask.quality=0;s.flaskBag=[flask];
  // Effective quality = gem instance quality (capped at 20 by gemcutter's
  // prism) plus the +10 matching-socket-colour bonus when the starter
  // weapon's first socket rolled green; white/mismatched sockets add 0.
  const colourBonus=s.gemQuality.split;
  assert.ok([0,10].includes(colourBonus));
  for(let i=0;i<20;i++){perform(s,'currency-use',{currency:'gemcutter',id:'split'});perform(s,'flask-craft',{id:flask.id,currency:'bauble'});}
  assert.equal(Object.values(s.gemInstances).find(g=>g.definitionId==='split').quality,20);
  assert.equal(s.gemQuality.split,20+colourBonus);assert.equal(flask.quality,20);assert.equal(s.flaskQuality,0);
  // Split Arrow quality is +0.2 arrows per quality point (PoB quality
  // stat), so 20 quality adds 4 arrows and panel DPS jumps far beyond a
  // generic damage percentage; the exact ratio depends on the colour
  // bonus the starter socket rolled.
  assert.ok(getStats(s).dps/dps>1.4);
  const before=structuredClone(s);assert.equal(perform(s,'currency-use',{currency:'gemcutter',id:'split'}).ok,false);assert.equal(perform(s,'flask-craft',{id:flask.id,currency:'bauble'}).ok,false);assert.equal(perform(s,'currency-use',{currency:'bauble'}).ok,false);assert.deepEqual(s,before);
});
test('mirror direct drops use exact ultra-rare thresholds without a quest gate',()=>{
  const mirror=CURRENCIES.find(c=>c.id==='mirror');assert.equal(mirror.rate,2e-8);assert.ok(mirror.rate<CURRENCIES.find(c=>c.id==='divine').rate/100);
  const s=createGame('ranger',9182);assert.equal(s.bosses[11],0);for(let i=0;i<10000;i++)rollCurrencyDrops(s,100);assert.ok(s.currency.alteration>0);assert.ok(s.currency['lesser-ember']>0);
});
test('old currency save versions are rejected instead of silently migrated',()=>{
  const s=createGame();s.version=3;assert.throws(()=>deserializeGame(serializeGame(s)));
});
