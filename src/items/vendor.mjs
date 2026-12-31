// PoE vendor recipes: selling equipment, flasks and tinctures pays
// currency (and shards).
// Shards merge automatically at 20 -> 1 whole orb when granted.
// Identification does not exist in this game, so the unidentified-set
// bonus cannot apply; every other major recipe follows the original.
import {CURRENCIES} from '../core/data.mjs';
import {baseDefinition} from './item-bases.mjs';
import {grantCurrency} from './currency-wallet.mjs';

export {SHARD_ORBS} from '../data/currency-data.mjs';
import {SHARD_ORBS} from '../data/currency-data.mjs';
const names=new Map(CURRENCIES.map(c=>[c.id,c.name]));
export const currencyName=id=>names.get(id)||id;
export function gainsText(gains){
  return Object.entries(gains).filter(([,n])=>n>0)
    .map(([id,n])=>`${currencyName(id)} ×${n}`).join('、');
}

// Equipment carries prefixes/suffixes; flasks and tinctures carry a flat
// affixes list (no tiers, so each affix pays the base shard rate).
const affixes=item=>[...(item.prefixes||[]),...(item.suffixes||[]),...(item.affixes||[])];
const isFlaskLike=item=>Array.isArray(item.affixes)&&!item.prefixes;
const socketColors=item=>item.sockets?.colors||[];
const linkGroups=item=>item.sockets?.linkGroups||[];
const maxLink=item=>Math.max(0,...linkGroups(item).map(g=>g.length));
// Affix tier 1 is the best roll band; better tiers pay more shards,
// mirroring identified magic/rare items paying alteration shards by mods.
const tierShards=tier=>tier<=2?3:tier<=4?2:1;

function itemValue(item,gains,recipes){
  const add=(id,n)=>{if(n>0)gains[id]=(gains[id]||0)+n;};
  const quality=item.quality||0;
  const qualityBonus=Math.floor(quality/5);
  // Six-link: 20 Orb of Fusing (3.19 changed this from Divine Orb).
  if(maxLink(item)>=6){add('fusing',20);recipes.push('六连 → 链接石 ×20');}
  // Six-affix rare: Orb of Augmentation; two-affix rare: Orb of Scouring.
  if(item.rarity==='rare'&&affixes(item).length>=6){
    add('augment',1);recipes.push('六词缀稀有 → 增幅石');}
  if(item.rarity==='rare'&&affixes(item).length===2){
    add('scour',1);recipes.push('双词缀稀有 → 重铸石');}
  // Six sockets: 7 Jeweller's Orbs.
  if(socketColors(item).length>=6){add('jeweller',7);recipes.push('六孔 → 工匠石 ×7');}
  // Linked red+green+blue: one Chromatic Orb per such link group.
  for(const group of linkGroups(item)){
    const colors=new Set(group.map(i=>socketColors(item)[i]));
    if(colors.has('红')&&colors.has('绿')&&colors.has('蓝')){
      add('chromatic',1);recipes.push('红绿蓝相连 → 幻色石');
    }
  }
  // 20% quality single item: corresponding quality currency.
  let qualityPaid=false;
  if(quality>=20){
    if(item.slot==='weapon'){add('whetstone',1);recipes.push('品质 20% 武器 → 磨刀石');qualityPaid=true;}
    else if(['helmet','body','gloves','boots','offhand'].includes(item.slot)){
      add('armourer',1);recipes.push('品质 20% 防具 → 护甲片');qualityPaid=true;
    }
    else if(isFlaskLike(item)){
      add('bauble',1);recipes.push(`品质 20% ${item.kind==='tincture'?'酊剂':'药剂'} → 玻璃弹珠`);qualityPaid=true;
    }
  }
  const bonus=qualityPaid?0:qualityBonus;
  if(item.rarity==='normal'){
    add('transmute-shard',1+bonus);
  }else if(item.rarity==='magic'){
    add('alteration-shard',affixes(item).reduce((n,a)=>n+tierShards(a.tier),0)+bonus);
  }else if(item.rarity==='rare'){
    add('alteration-shard',2+affixes(item).reduce((n,a)=>n+tierShards(a.tier),0)+bonus);
    // Increased rarity mod pays alchemy shards; an unrevealed veiled mod
    // is unknown and pays nothing until unveiled.
    if(affixes(item).some(a=>a.stat==='itemRarity'&&!(a.artisan==='veiled'&&a.unveiled!==true)))add('alchemy-shard',2);
  }else if(item.rarity==='unique'){
    add('alchemy-shard',5+bonus);
  }
}

// Full rare set: helmet, body, gloves, boots, belt, amulet, two rings and
// weapon+offhand (or a two-handed weapon). Reward by lowest item level:
// below 60 Orb of Chance, 60-74 Chaos Orb, 75+ Regal Orb; a full 20%
// quality set pays one extra.
const SET_SLOTS=['helmet','body','gloves','boots','belt','amulet'];
export function extractRareSet(items){
  const pool=items.filter(i=>i.rarity==='rare'&&!i.corrupted&&!i.mirrored);
  const take=pred=>{
    const index=pool.findIndex(pred);
    return index<0?null:pool.splice(index,1)[0];
  };
  const set=[];
  for(const slot of SET_SLOTS){
    const item=take(i=>i.slot===slot);
    if(!item)return null;
    set.push(item);
  }
  for(let n=0;n<2;n++){
    const ring=take(i=>i.slot==='ring1'||i.slot==='ring2'||i.slot==='ring');
    if(!ring)return null;
    set.push(ring);
  }
  const weapon=take(i=>i.slot==='weapon');
  if(weapon){
    set.push(weapon);
    if(!(baseDefinition(weapon)?.twoHanded
      ||['bow','staff'].includes(weapon.weaponType))){
      const offhand=take(i=>i.slot==='offhand'||i.slot==='weapon');
      if(!offhand)return null;
      set.push(offhand);
    }
  }else{
    // Two offhands (e.g. dual shields/quivers) also complete the
    // weapon group, matching the merchant-recipe matcher.
    const a=take(i=>i.slot==='offhand'),b=take(i=>i.slot==='offhand');
    if(!a||!b)return null;
    set.push(a,b);
  }
  return set;
}

// Single rare-set reward truth: vendorValue, merchant recipe and the
// staged sell window all price a set through here. Belt/amulet/rings
// carry no quality in the original, so they are exempt from the
// all-20%-quality double reward.
export function rareSetReward(set){
  const lowest=Math.min(...set.map(i=>i.level||0));
  const orb=lowest>=75?'regal':lowest>=60?'chaos':'chance';
  const qualityDouble=set.every(i=>['belt','amulet','ring','ring1','ring2'].includes(i.slot)
    ||(i.quality||0)>=20);
  return {lowest,orb,count:qualityDouble?2:1};
}

export function vendorValue(items){
  const gains={},recipes=[];
  const rest=[...items];
  for(;;){
    const set=extractRareSet(rest);
    if(!set)break;
    const {lowest,orb,count}=rareSetReward(set);
    gains[orb]=(gains[orb]||0)+count;
    recipes.push(`整套稀有装备（最低物等 ${lowest}）→ ${currencyName(orb)} ×${count}`);
    for(const item of set)rest.splice(rest.indexOf(item),1);
  }
  for(const item of rest)itemValue(item,gains,recipes);
  return {gains,recipes};
}

// Grant gains to the character through the currency wallet
// (shards merge 20 -> 1). Returns what was actually received.
export function grantVendorGains(s,gains){
  return grantCurrency(s,gains);
}

export function sellItems(s,items){
  const {gains,recipes}=vendorValue(items);
  const received=grantVendorGains(s,gains);
  return {gains,recipes,received,text:gainsText(received)};
}
