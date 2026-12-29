import test from 'node:test';
import assert from 'node:assert/strict';
import {CURRENCIES,SLOTS} from '../src/core/data.mjs';
import {ITEM_BASES,applyBase,basesFor} from '../src/items/item-bases.mjs';
import {createGame,generateItem,getStats,previewEquipment,perform,serializeGame,deserializeGame,advanceGame,claimOffline} from '../src/core/engine.mjs';
import {makePobMod,pobModsForItem,validatePobMod} from '../src/items/pob-mods.mjs';
import {rollEldritch} from '../src/items/pob-eldritch.mjs';
import {WEAPON_TYPES} from '../src/core/class-rules.mjs';
import {affixesHaveGroupConflict} from '../src/items/affix-groups.mjs';
import {modDefinition} from '../src/items/source-mods.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {modNameZh} from '../src/items/equipment-text.mjs';

const attributes=['strength','dexterity','intelligence','allAttributes'];
const affix=(item,stat,tier=1)=>{
  const selected=pobModsForItem(item,'suffixes').find(d=>d.stat===stat&&d.tier===tier);
  assert.ok(selected,stat+' T'+tier+' on '+item.baseName);
  return makePobMod(item,selected.id,()=>.999999);
};
function fixture(seed=781){
  const s=createGame('scion',seed);s.level=100;
  for(const c of CURRENCIES)s.currency[c.id]=10000;
  return s;
}
function validAffixes(item){
  const all=[...item.prefixes,...item.suffixes],cap=item.rarity==='magic'?1:3;
  assert.ok(item.prefixes.length<=cap&&item.suffixes.length<=cap,`${item.rarity}: ${item.prefixes.length} prefixes / ${item.suffixes.length} suffixes`);
  assert.equal(new Set(all.map(a=>a.group)).size,all.length);
  assert.equal(affixesHaveGroupConflict(all,a=>modDefinition(a.id)||a),false);
  for(const side of ['prefixes','suffixes'])for(const a of item[side]){
    assert.ok(validatePobMod(item,side,a));
    if(attributes.includes(a.stat))assert.ok(Number.isInteger(a.value));
  }
}
function craft(s,item,currency){
  const result=perform(s,'craft',{id:item.id,currency});
  assert.equal(result.ok,true,`${currency}: ${result.message}`);
  validAffixes(item);
  return result;
}

test('attribute suffixes have four independent source groups and integer ranges on jewellery',()=>{
  for(const [slot,strength,all] of [['ring1',[51,55],[13,16]],['amulet',[51,55],[33,35]]]){
    const item=generateItem(fixture(),100,'rare',slot);
    const defs=pobModsForItem(item,'suffixes').filter(d=>attributes.includes(d.stat));
    assert.equal(new Set(defs.map(d=>d.group)).size,4);
    for(const d of defs){
      const [{min,max,step}]=d.ranges;
      assert.ok(min>=1&&max>=min&&step===1,d.id);
    }
    for(const [stat,bounds] of [['strength',strength],['allAttributes',all]]){
      const [{min,max}]=defs.find(d=>d.stat===stat&&d.tier===1).ranges;
      assert.deepEqual([min,max],bounds);
    }
  }
});

test('actual magic and rare generation respects attribute slots, weapon types and groups',()=>{
  const s=fixture(77318);
  for(const {id:slot} of SLOTS){
    const weaponTypes=slot==='weapon'?Object.keys(WEAPON_TYPES):[undefined],found=new Set();
    for(const weaponType of weaponTypes)for(let i=0;i<240;i++){
      const item=generateItem(s,100,i%2?'rare':'magic',slot,weaponType);
      validAffixes(item);
      for(const a of item.suffixes)if(attributes.includes(a.stat))found.add(a.stat);
    }
    const expected=attributes.filter(stat=>basesFor(slot).some(b=>
      pobModsForItem({baseId:b.id,level:100},'suffixes').some(d=>d.stat===stat)));
    assert.deepEqual([...found].sort(),expected.sort(),slot);
  }
});

test('boots cannot roll critical chance and resistance suffixes follow their PoE1 item-level tiers',()=>{
  const s=fixture(88412),bootItem=generateItem(s,40,'normal','boots');
  for(const [id,level] of [['FireResist4',36],['ColdResist4',38],['LightningResist4',37]]){
    assert.equal(makePobMod({...bootItem,level:level-1},id),null);
    const mod=makePobMod({...bootItem,level},id,()=>.5);
    assert.equal(mod.tier,5);assert.equal(mod.value,.27);
  }
  const ring=generateItem(s,35,'rare','ring1');
  assert.deepEqual(pobModsForItem(ring).filter(d=>d.stat==='resistance').map(d=>d.tier),[5,4]);
  for(const base of basesFor('boots')){
    const pool=pobModsForItem({baseId:base.id,level:100});
    assert.ok(!pool.some(d=>['critChancePct','critMulti','resistance'].includes(d.stat)));
  }
  for(const slot of ['boots','ring1']){
    const unique=generateItem(s,40,'unique',slot);
    assert.ok(unique.uniqueId);assert.deepEqual([...unique.prefixes,...unique.suffixes],[]);
  }
  const testGame=fixture(14);equipGemAttributes(testGame);testGame.equipment.boots=bootItem;
  bootItem.id='boots-resistance-fixture';
  const before=getStats(testGame);
  bootItem.rarity='rare';bootItem.suffixes=[makePobMod(bootItem,'FireResist4',()=>.5)];
  const after=getStats(testGame);
  assert.ok(Math.abs(after.fireResistance-before.fireResistance-.27)<1e-9);
  assert.equal(after.coldResistance,before.coldResistance);
  assert.equal(after.lightningResistance,before.lightningResistance);
  assert.doesNotThrow(()=>deserializeGame(serializeGame(testGame)));
});

test('attribute suffixes change real equip stats, compound correctly with all attributes and match preview and save reload',()=>{
  for(const stat of attributes){
    const s=fixture(),body=generateItem(s,100,'normal','body');
    applyBase(body,ITEM_BASES.find(b=>b.english==='Simple Robe'),()=>.5);s.equipment.body=body;
    const boots=generateItem(s,100,'normal','boots');
    applyBase(boots,ITEM_BASES.find(b=>b.english==='Rawhide Boots'),()=>.5);s.equipment.boots=boots;
    const item=generateItem(s,100,'rare','ring1');item.prefixes=[];item.suffixes=[];
    s.inventory=[item];assert.ok(perform(s,'equip',{id:item.id,slot:'ring1'}).ok);
    const baseline=getStats(s);assert.ok(perform(s,'unequip',{id:item.id}).ok);
    item.suffixes=[affix(item,stat)];
    if(stat!=='allAttributes')item.suffixes.push(affix(item,'allAttributes'));
    const expected=previewEquipment(s,item,'ring1'),value=item.suffixes[0].value,all=stat==='allAttributes'?value:item.suffixes[1].value;
    assert.ok(perform(s,'equip',{id:item.id,slot:'ring1'}).ok);
    const actual=getStats(s);assert.deepEqual(actual,expected);
    for(const key of attributes.slice(0,3))assert.equal(actual[key]-baseline[key],all+(stat===key?value:0));
    assert.ok(actual.maxHp>baseline.maxHp);assert.ok(actual.dps>baseline.dps);
    assert.ok(actual.accuracy>baseline.accuracy);assert.ok(actual.hitChance>baseline.hitChance);
    assert.ok(actual.evasionRating>baseline.evasionRating);assert.ok(actual.evasion>baseline.evasion);
    assert.ok(actual.maxMana>baseline.maxMana);assert.ok(actual.energyShield>baseline.energyShield);
    const loaded=deserializeGame(serializeGame(s));assert.deepEqual(getStats(loaded),actual);assert.deepEqual(loaded.equipment.ring1.suffixes,item.suffixes);
  }
});

test('divine and tainted tier changes preserve integer attribute rolls and legal bounds',()=>{
  for(const stat of attributes){
    const s=fixture(9182),item=generateItem(s,100,'rare','amulet');s.inventory=[item];
    item.prefixes=[];item.suffixes=[affix(item,stat,3)];
    const identity={...item.suffixes[0]};
    for(let i=0;i<20;i++){
      craft(s,item,'divine');assert.equal(item.suffixes[0].id,identity.id);assert.equal(item.suffixes[0].tier,3);
    }
    item.influences=['crusader'];
    item.prefixes=[makePobMod(item,'IncreasedLife1',()=>0)];
    const before=structuredClone(s);
    assert.equal(perform(s,'craft',{id:item.id,currency:'dominance'}).ok,false);
    assert.deepEqual(s,before);
    item.influences=[];item.prefixes=[];item.suffixes=[{...identity}];item.corrupted=true;
    const tiers=new Set();
    for(let i=0;i<30;i++){
      craft(s,item,'tainted-teardrop');
      assert.equal(item.suffixes[0].group,identity.group);
      tiers.add(item.suffixes[0].tier);
    }
    assert.ok(tiers.size>1);
    assert.doesNotThrow(()=>deserializeGame(serializeGame(s)));
  }
});

test('alchemy, chaos, exalt and eldritch crafting actually draw from the attribute suffix pool',()=>{
  for(const currency of ['alchemy','chaos','exalt','eldritch-chaos','eldritch-exalt']){
    const found=new Set(),s=fixture(5193);
    for(let i=0;i<160;i++){
      const item=generateItem(s,85,currency==='alchemy'?'normal':'rare','body');s.inventory=[item];
      if(currency==='exalt'||currency==='eldritch-exalt')item.suffixes=[];
      if(currency==='exalt')while(item.prefixes.length<3){
        const used=new Set(item.prefixes.map(a=>a.group));
        const def=pobModsForItem(item,'prefixes',used)[0];
        item.prefixes.push(makePobMod(item,def.id,()=>0));
      }
      if(currency.startsWith('eldritch-'))item.eldritch={ember:rollEldritch(item,'ember',1,()=>0),ichor:rollEldritch(item,'ichor',2,()=>0)};
      craft(s,item,currency);
      for(const a of item.suffixes)if(attributes.includes(a.stat))found.add(a.stat);
    }
    assert.deepEqual([...found].sort(),attributes.filter(stat=>stat!=='allAttributes').sort(),currency);
    assert.doesNotThrow(()=>deserializeGame(serializeGame(s)));
  }
});

test('scour then alteration retains one fractured affix and never exceeds magic capacity',()=>{
  for(const side of ['prefixes','suffixes']){
    const s=fixture(7183),item=generateItem(s,85,'rare','body');s.inventory=[item];
    const locked=structuredClone(item[side][0]);locked.fractured=true;item[side][0].fractured=true;
    craft(s,item,'scour');assert.equal(item.rarity,'magic');
    const counts=new Set();
    for(let i=0;i<60;i++){
      craft(s,item,'alteration');
      assert.deepEqual(item[side].find(a=>a.fractured),locked);
      counts.add(item.prefixes.length+item.suffixes.length);
      assert.doesNotThrow(()=>deserializeGame(serializeGame(s)));
    }
    assert.deepEqual([...counts].sort(),[1,2]);
  }
});

test('fractured attributes survive rare rerolls and scouring without decimal drift',()=>{
  for(const stat of attributes){
    const slot='amulet';
    const s=fixture(916),item=generateItem(s,85,'rare',slot);s.inventory=[item];
    item.suffixes=[{...affix(item,stat,3),fractured:true}];
    const locked=structuredClone(item.suffixes[0]);
    for(let i=0;i<20;i++){craft(s,item,'chaos');assert.deepEqual(item.suffixes.find(a=>a.fractured),locked);}
    craft(s,item,'scour');assert.deepEqual(item.suffixes,[locked]);
    craft(s,item,'alteration');assert.deepEqual(item.suffixes.find(a=>a.fractured),locked);
    assert.doesNotThrow(()=>deserializeGame(serializeGame(s)));
  }
});

test('magic names describe only actual affixes and never invent the fallback suffix 流光',()=>{
  const s=fixture(111),item=generateItem(s,85,'magic','body');s.inventory=[item];
  const prefix=structuredClone(item.prefixes[0]),suffix=structuredClone(item.suffixes[0]);
  item.prefixes=[{...prefix,fractured:true}];item.suffixes=[];
  craft(s,item,'scour');assert.equal(item.name,`${modNameZh(prefix.name)}${item.baseName}`);
  item.prefixes=[];item.suffixes=[{...suffix,fractured:true}];item.rarity='rare';
  craft(s,item,'scour');assert.equal(item.name,`${item.baseName} · ${modNameZh(suffix.name)}`);
});

test('save validation rejects fractional, duplicated, misplaced and over-budget attribute suffixes',()=>{
  const s=fixture(),item=generateItem(s,100,'rare','amulet');s.inventory=[item];item.prefixes=[];item.suffixes=[affix(item,'strength')];
  assert.doesNotThrow(()=>deserializeGame(serializeGame(s)));
  for(const mutate of [
    i=>{i.suffixes[0].value-=.5;i.suffixes[0].values[0]-=.5;},
    i=>i.suffixes.push({...i.suffixes[0]}),
    i=>{i.prefixes=i.suffixes;i.suffixes=[];},
    i=>i.suffixes[0].value+=1,
    i=>{i.level=1;i.suffixes[0].tier=1;},
  ]){
    const invalid=structuredClone(s);mutate(invalid.inventory[0]);assert.throws(()=>deserializeGame(serializeGame(invalid)));
  }
  item.suffixes=[affix(generateItem(s,100,'normal','ring1'),'attackSpeed')];
  assert.throws(()=>deserializeGame(serializeGame(s)),/词缀/);
  item.suffixes=[affix(item,'castSpeed',4)];
  assert.deepEqual(deserializeGame(serializeGame(s)).inventory[0],item);
});

test('attribute-equipped combat remains identical online and offline with valid saved drops',()=>{
  const s=fixture(5612),item=generateItem(s,100,'rare','ring1');item.prefixes=[];item.suffixes=attributes.slice(0,2).concat('allAttributes').map(stat=>affix(item,stat));s.inventory=[item];
  assert.ok(perform(s,'equip',{id:item.id,slot:'ring2'}).ok);s.running=true;
  const online=structuredClone(s),offline=structuredClone(s);
  for(let i=0;i<240;i++)advanceGame(online,.25);claimOffline(offline,60);
  assert.deepEqual(online,offline);assert.doesNotThrow(()=>deserializeGame(serializeGame(offline)));
});

test('destroying an equipped cross-slot ring replaces the actual occupied slot, not its source slot',()=>{
  const s=fixture(1),ring=generateItem(s,85,'rare','ring1');applyBase(ring,basesFor('ring1').find(b=>b.english==='Iron Ring'));
  ring.corrupted=true;s.equipment.ring2=ring;s.seed=12345;
  const originalLeft=s.equipment.ring1;assert.equal(originalLeft,null);
  assert.equal(perform(s,'craft',{id:ring.id,currency:'tainted-mythic'}).ok,true);
  assert.equal(s.equipment.ring1,originalLeft);assert.equal(s.equipment.ring2.rarity,'normal');assert.equal(s.equipment.ring2.slot,'ring1');
  assert.doesNotThrow(()=>deserializeGame(serializeGame(s)));
});
