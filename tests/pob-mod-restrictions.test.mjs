import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,craftPreflight,generateItem,perform} from '../src/core/engine.mjs';
import {POB_UNIQUES} from '../src/data/pob-unique-data.mjs';
import {
  isPobRestrictionAffix,makePobMod,pobMod,pobModsForItem,pobRestrictionFlags,
  pobSpecialModsForItem,rerollPobMod,validatePobMod,
} from '../src/items/pob-mods.mjs';
import {rollEldritch} from '../src/items/pob-eldritch.mjs';

const damageTypes=['fire','cold','lightning','chaos','physical'];
const restrictionFor=type=>`only${type[0].toUpperCase()}${type.slice(1)}Damage`;
const sceptre={baseId:'pob/mace/Iron Sceptre',level:100};

function game(seed=923481){
  const s=createGame('scion',seed);
  s.level=100;s.currency.chaos=10000;s.currency.blessed=10;s.currency.divine=10;s.currency.exalt=10;
  return s;
}

function modifierTags(mods,tag){
  return mods.filter(mod=>mod.modTags.includes(tag));
}

function rareWithRestriction(flag,seed){
  const s=game(seed);
  const item={id:`restriction-${flag}-${seed}`,baseId:sceptre.baseId,baseName:'Iron Sceptre',slot:'weapon',
    level:100,rarity:'rare',prefixes:[],suffixes:[],influences:[],eldritch:{},
    corrupted:false,mirrored:false,quality:0,weaponType:'sceptre'};
  s.inventory=[item];
  const prefix=pobModsForItem(item,'prefixes')[0];
  item.prefixes.push(makePobMod(item,prefix.id,()=>0));
  const restriction=pobSpecialModsForItem(item,'bench').find(mod=>mod.restrictionFlags.includes(flag));
  assert.ok(restriction,flag);
  assert.deepEqual(restriction.modTags,[]);
  assert.equal(perform(s,'bench',{id:item.id,mod:restriction.id}).ok,true,flag);
  return {s,item};
}

test('noAttack and noCaster exclude only their matching PoB modTags',()=>{
  const ordinary=pobModsForItem(sceptre);
  const noAttack=pobModsForItem({...sceptre,noAttack:true});
  const noCaster=pobModsForItem({...sceptre,noCaster:true});
  assert.ok(modifierTags(ordinary,'attack').length);
  assert.ok(modifierTags(ordinary,'caster').length);
  assert.equal(modifierTags(noAttack,'attack').length,0);
  assert.ok(modifierTags(noAttack,'caster').length);
  assert.equal(modifierTags(noCaster,'caster').length,0);
  assert.ok(modifierTags(noCaster,'attack').length);
  assert.ok(noAttack.some(mod=>!mod.modTags.includes('attack')));
  assert.ok(noCaster.some(mod=>!mod.modTags.includes('caster')));
  for(const source of ['essence','bench']){
    const candidates=pobSpecialModsForItem({...sceptre,noAttack:true},source);
    assert.ok(candidates.length,source);
    assert.equal(modifierTags(candidates,'attack').length,0,source);
  }
  // Cannot-roll crafts are ignored by unveiling in the original, so the
  // veiled pool keeps its attack-tagged modifiers.
  const veiled=pobSpecialModsForItem({...sceptre,noAttack:true},'veiled');
  assert.ok(modifierTags(veiled,'attack').length);
});

test('each only damage flag excludes every other damage tag and retains allowed and untyped mods',()=>{
  const ordinary=pobModsForItem(sceptre);
  for(const allowed of damageTypes){
    const filtered=pobModsForItem({...sceptre,[restrictionFor(allowed)]:true});
    const excluded=damageTypes.filter(type=>type!==allowed);
    assert.ok(modifierTags(ordinary,allowed).length,allowed);
    assert.ok(modifierTags(filtered,allowed).length,allowed);
    assert.ok(filtered.every(mod=>!mod.modTags.some(tag=>excluded.includes(tag))),allowed);
    assert.ok(filtered.some(mod=>!mod.modTags.some(tag=>damageTypes.includes(tag))),allowed);
  }
});

test('an existing now-restricted attack affix stays valid and can reroll its values',()=>{
  const original=pobModsForItem(sceptre).find(mod=>mod.modTags.includes('attack'));
  assert.ok(original);
  const item={...sceptre,prefixes:[],suffixes:[]};
  const affix=makePobMod(item,original.id,()=>0);
  assert.ok(affix);
  item.prefixes=[affix];item.noAttack=true;
  assert.equal(pobRestrictionFlags(item).has('noAttack'),true);
  assert.equal(validatePobMod(item,original.side,affix),true);
  assert.ok(rerollPobMod(item,affix,()=>1));
  assert.equal(makePobMod(item,original.id,()=>0),null);
});

test('bench restrictions survive chaos rerolls and filter regenerated affixes',()=>{
  for(const [flag,tag] of [['noAttack','attack'],['noCaster','caster']]){
    const {s,item}=rareWithRestriction(flag,flag==='noAttack'?923481:923482);
    const restrictionAffix=item.suffixes.find(affix=>isPobRestrictionAffix(affix));
    assert.ok(restrictionAffix,flag);
    assert.equal(perform(s,'craft',{id:item.id,currency:'chaos'}).ok,true,flag);
    assert.ok([...item.prefixes,...item.suffixes].some(affix=>affix.id===restrictionAffix.id),flag);
    for(const affix of [...item.prefixes,...item.suffixes]){
      if(isPobRestrictionAffix(affix))continue;
      assert.equal(pobMod(affix.id).modTags.includes(tag),false,`${flag}: ${affix.id}`);
    }
  }
});

test('chaos and veiled chaos rerolls retain bench restrictions and filter every regenerated affix',()=>{
  for(const [currency,seed] of [['chaos',923483],['veiled-chaos',923484]]){
    const {s,item}=rareWithRestriction('noAttack',seed);
    s.currency['veiled-chaos']=10;
    const result=perform(s,'craft',{id:item.id,currency});
    assert.equal(result.ok,true,`${currency}: ${result.message}`);
    assert.ok([...item.prefixes,...item.suffixes].some(isPobRestrictionAffix),currency);
    for(const affix of [...item.prefixes,...item.suffixes]){
      if(isPobRestrictionAffix(affix))continue;
      // The reforge respects cannot-roll-attack; the veiled modifier
      // itself does not (unveiling ignores the craft in the original).
      if(affix.artisan==='veiled')continue;
      assert.equal(pobMod(affix.id).modTags.includes('attack'),false,`${currency}: ${affix.id}`);
    }
  }
});

test('eldritch chaos retains and applies the restriction craft on its regenerated side',()=>{
  const s=game(923485);
  const item=generateItem(s,100,'rare','body');
  item.prefixes=[];item.suffixes=[];s.inventory=[item];
  const prefix=pobModsForItem(item,'prefixes')[0];
  const suffix=pobModsForItem(item,'suffixes')[0];
  item.prefixes.push(makePobMod(item,prefix.id,()=>0));
  item.suffixes.push(makePobMod(item,suffix.id,()=>0));
  const restriction=pobSpecialModsForItem(item,'bench').find(mod=>mod.restrictionFlags.includes('noAttack'));
  assert.ok(restriction);
  assert.equal(perform(s,'bench',{id:item.id,mod:restriction.id}).ok,true);
  item.eldritch={ember:rollEldritch(item,'ember',1,()=>0),ichor:rollEldritch(item,'ichor',2,()=>0)};
  s.currency['eldritch-chaos']=1;
  const result=perform(s,'craft',{id:item.id,currency:'eldritch-chaos'});
  assert.equal(result.ok,true,result.message);
  assert.ok(item.suffixes.some(isPobRestrictionAffix));
  for(const affix of item.suffixes){
    if(isPobRestrictionAffix(affix))continue;
    assert.equal(pobMod(affix.id).modTags.includes('attack'),false,affix.id);
  }
});

test('five damage-restricted ring implicits retain their exact PoB source',()=>{
  const expected=new Map([
    ['The Sundered Will','chaos'],['The Will of Esh','lightning'],['The Will of Tul','cold'],
    ['The Will of Uul-Netol','physical'],['The Will of Xoph','fire'],
  ]);
  const definitions=POB_UNIQUES.filter(def=>expected.has(def.name));
  assert.equal(definitions.length,expected.size);
  for(const def of definitions){
    const damage=expected.get(def.name);
    const line=def.lines.find(mod=>mod.text===`Cannot roll Modifiers of Non-${damage[0].toUpperCase()}${damage.slice(1)} Damage Types`);
    assert.ok(line,def.name);
    assert.equal(line.implicit,true,def.name);
    assert.deepEqual(line.ranges,[],def.name);
    const s=game();
    const item=generateItem(s,100,'unique',undefined,undefined,def.id);
    s.inventory=[item];
    assert.match(craftPreflight(s,item,'blessed'),/没有可重随机的隐式词缀/,def.name);
  }
});
