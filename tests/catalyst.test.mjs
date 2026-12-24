import test from 'node:test';
import assert from 'node:assert/strict';
import {CATALYSTS,catalystOffer} from '../src/items/catalyst.mjs';
import {advanceGame,claimOffline,createGame,deserializeGame,generateItem,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {makePobMod,pobModsForItem} from '../src/items/pob-mods.mjs';
import {applyBase,basesFor} from '../src/items/item-bases.mjs';
import {gearStats} from '../src/items/equipment-stats.mjs';

const reload=s=>deserializeGame(serializeGame(s));
function topRoll(item,side,stat){
  const def=pobModsForItem(item,side).find(mod=>mod.stat===stat&&mod.tier===1);
  assert.ok(def,`${stat} must be legal on ${item.slot}`);
  return makePobMod(item,def.id,()=>.99999);
}
function fixture(slot='belt'){
  const s=createGame('scion',834651);s.level=100;s.gold=1e8;s.currency.essence=10;
  const item=generateItem(s,100,'rare',slot);
  if(slot==='belt')applyBase(item,basesFor(slot).find(b=>b.english==='Leather Belt'));
  item.prefixes=[topRoll(item,'prefixes','maxHp')];
  item.suffixes=[topRoll(item,'suffixes','fireResistance')];
  s.inventory=[item];
  return {s,item};
}
function apply(s,item,tag,quality){
  const before=structuredClone(s),offer=catalystOffer(s,item,tag);
  assert.deepEqual(s,before);assert.ok(!offer.reason,offer.reason);
  assert.equal(offer.quality,quality);assert.ok(Number.isSafeInteger(offer.fee)&&offer.fee>0);
  const result=perform(s,'catalyze',{id:item.id,tag});assert.ok(result.ok,result.message);
  assert.equal(s.gold,before.gold-offer.fee);
  before.currency.essence--;assert.deepEqual(s.currency,before.currency);
  assert.deepEqual(item.catalyst,{tag,quality});
  for(const key of ['quality','prefixes','suffixes','implicits'])assert.deepEqual(item[key],before.inventory[0][key]);
  return offer.changes;
}
function reject(s,item,tag){
  const before=structuredClone(s);
  assert.ok(catalystOffer(s,item,tag).reason);
  assert.equal(perform(s,'catalyze',{id:item.id,tag}).ok,false);
  assert.deepEqual(s,before);
}

test('catalysis survives rare rerolls, matches offline combat, and clears when scoured',()=>{
  const {s,item}=fixture('ring2');apply(s,item,'life',5);
  assert.ok(perform(s,'equip',{id:item.id}).ok);s.running=true;
  const a=reload(s),b=reload(s);advanceGame(a,3600);claimOffline(b,3600);
  assert.ok(a.kills>0);for(const k of ['seed','kills','gold','equipment','playerHp','inventory'])assert.deepEqual(a[k],b[k],k);
  for(const currency of ['divine','chaos','scour']){
    s.currency[currency]=1;assert.ok(perform(s,'craft',{id:item.id,currency}).ok);
    assert.deepEqual(item.catalyst,currency==='scour'?undefined:{tag:'life',quality:5});
    assert.deepEqual(reload(s).equipment,s.equipment);
  }
});
function equipped(s,item){return getStats({...s,equipment:{...s.equipment,[item.slot]:item}});}

test('catalysts support rare jewellery in both ring slots, amulet and belt',()=>{
  assert.deepEqual(CATALYSTS,{life:'生机',defense:'守御',attack:'锋锐',caster:'奥术'});
  for(const slot of ['ring1','ring2','amulet','belt']){
    const {s,item}=fixture(slot);assert.ok(!reload(s).inventory[0].catalyst);
    apply(s,item,'life',5);assert.deepEqual(reload(s).inventory[0].catalyst,item.catalyst);
  }
});

test('life preview and equipped life use the original explicit roll only, through 20% and reload',()=>{
  const {s,item}=fixture();assert.ok(item.implicits.some(a=>a.stat==='maxHp'));
  const base=equipped(s,item);
  for(const quality of [5,10,15,20]){
    const value=item.prefixes[0].value,after=Math.round(value*(1+quality/100)*1e6)/1e6;
    const before=quality===5?value:Math.round(value*(1+(quality-5)/100)*1e6)/1e6;
    assert.deepEqual(apply(s,item,'life',quality),[{stat:'maxHp',before,after}]);
    const actual=equipped(s,item);
    const lifeFactor=1+base.hpPct;
    assert.equal(gearStats(item).global.maxHp,item.implicits[0].value+after);
    assert.equal(actual.maxHp,Math.round((Math.round(base.maxHp/lifeFactor)-value+after)*lifeFactor));
    assert.ok(actual.maxHp>base.maxHp);
    assert.equal(actual.armor,base.armor);
  }
  const loaded=reload(s);reject(loaded,loaded.inventory[0],'life');
  assert.ok(perform(loaded,'equip',{id:item.id}).ok);
  assert.equal(getStats(reload(loaded)).maxHp,equipped(s,item).maxHp);
});

test('switching at cap removes life quality and grants defense quality to resistance',()=>{
  const {s,item}=fixture(),base=equipped(s,item);
  for(const q of [5,10,15,20])apply(s,item,'life',q);
  const changes=apply(s,item,'defense',5);
  const resistance=item.suffixes[0].value;
  assert.deepEqual(changes.find(c=>c.stat==='lightningResistance'),undefined);
  assert.deepEqual(changes.find(c=>c.stat==='fireResistance'),{stat:'fireResistance',before:resistance,after:Math.round(resistance*1.05e6)/1e6});
  assert.equal(equipped(s,item).maxHp,base.maxHp);assert.equal(equipped(s,item).armor,base.armor);
  const defense=equipped(s,item).fireResistance;
  apply(s,item,'life',5);assert.equal(equipped(s,item).armor,base.armor);assert.ok(equipped(s,item).fireResistance<defense);
});

test('defense catalyst improves each single-element resistance suffix',()=>{
  for(const stat of ['fireResistance','coldResistance','lightningResistance']){
    const {s,item}=fixture('belt');
    const mod=topRoll(item,'suffixes',stat);
    item.suffixes=[mod];
    const base=equipped(s,item)[stat];
    const changes=apply(s,item,'defense',5);
    const after=Math.round(mod.value*1.05e6)/1e6;
    assert.deepEqual(changes,[{stat,before:mod.value,after}]);
    assert.ok(perform(s,'equip',{id:item.id}).ok);
    assert.ok(Math.abs(getStats(reload(s))[stat]-base-(after-mod.value))<1e-9);
  }
});

test('unmatched, malformed and implicit-only targets are atomic failures',()=>{
  const {s,item}=fixture();apply(s,item,'defense',5);
  for(const tag of ['caster','unknown','constructor','__proto__',null,undefined,['life']])reject(s,item,tag);
  item.prefixes.shift();reject(s,item,'life');
});

test('blocked gear, missing essence and one gold short leave the entire game untouched',()=>{
  const body=fixture('body');reject(body.s,body.item,'life');
  for(const patch of [{insured:true},{mirrored:true},{corrupted:true},{rarity:'magic'},{rarity:'unique'}]){
    const {s,item}=fixture();Object.assign(item,patch);reject(s,item,'life');
  }
  const {s,item}=fixture();const {fee}=catalystOffer(s,item,'life');
  s.gold=fee-1;reject(s,item,'life');s.gold=fee;s.currency.essence=0;reject(s,item,'life');
  s.currency.essence=1;apply(s,item,'life',5);assert.equal(s.gold,0);assert.equal(s.currency.essence,0);
});

test('loading rejects forged catalyst tags, quality steps and non-jewellery',()=>{
  const {s,item}=fixture();item.catalyst={tag:'life',quality:5};reload(s);
  for(const quality of [0,-5,1,7.5,25,'5',null]){
    item.catalyst={tag:'life',quality};assert.throws(()=>reload(s),String(quality));
  }
  for(const tag of ['unknown','constructor','__proto__',null]){
    item.catalyst={tag,quality:5};assert.throws(()=>reload(s),String(tag));
  }
  const body=fixture('body');reload(body.s);body.item.catalyst={tag:'life',quality:5};
  assert.throws(()=>reload(body.s));
});
