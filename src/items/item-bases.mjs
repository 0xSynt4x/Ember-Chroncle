import {ITEM_BASES, UNIQUE_BASES} from '../data/item-base-data.mjs';
import {ITEM_BASE_EXTRA} from '../data/item-base-extra.mjs';
import {resizeSocketLayout} from './socket-layout.mjs';
import {round3 as round} from '../core/util.mjs';
export {ITEM_BASE_EXTRA};
export const ITEM_BASES_ALL=[...ITEM_BASES,...ITEM_BASE_EXTRA];
export {ITEM_BASES, UNIQUE_BASES, ITEM_BASE_SOURCE} from '../data/item-base-data.mjs';

const baseById = new Map([...ITEM_BASES_ALL, ...UNIQUE_BASES].map(base => [base.id, base]));
const bySlot = new Map();
const byWeapon = new Map();
for (const base of ITEM_BASES_ALL) {
  if (!bySlot.has(base.slot)) bySlot.set(base.slot, []);
  bySlot.get(base.slot).push(base);
  if (!base.weaponType) continue;
  if (!byWeapon.has(base.weaponType)) byWeapon.set(base.weaponType, []);
  byWeapon.get(base.weaponType).push(base);
}
export const baseDefinition = item => baseById.get(item?.baseId);
export function basesFor(slot, weaponType) {
  if (weaponType) return slot === 'weapon' ? byWeapon.get(weaponType) ?? [] : [];
  return bySlot.get(['ring1', 'ring2'].includes(slot) ? 'ring' : slot) ?? [];
}
const roll=(min,max,rng)=>Math.floor(min+(max-min+1)*rng());
const propertyStats={armour:'armor',evasion:'evasionRating',energy_shield:'energyShield',ward:'ward',block:'block',movement_speed:'movementSpeed'};
export function rollBase(def,rng=()=>.5){
  const base={};
  for(const [property,stat] of Object.entries(propertyStats)){
    const value=def.properties[property];if(value===undefined)continue;
    base[stat]=typeof value==='object'?roll(value.min,value.max,rng):value;
    if(stat==='block'||stat==='movementSpeed')base[stat]/=100;
  }
  if(def.weaponType)base.damage=(def.properties.physical_damage_min+def.properties.physical_damage_max)/2;
  return base;
}
// Implicit ranges are usually integers, but a few are fractional in the
// source data (Marble Amulet life regen 1.2-1.6); roll in the smallest
// decimal step the range itself uses so values stay inside [min, max].
export function implicitStep(min, max) {
  const decimals = Math.max(...[min, max].map(v => (String(v).split('.')[1] || '').length));
  return 10 ** -decimals;
}
const rollRange = (min, max, rng) => {
  const step = implicitStep(min, max);
  return round(min + step * roll(0, Math.round((max - min) / step), rng));
};
export function rollImplicits(def, rng = () => .5) {
  return def.implicits.flatMap(mod => {
    const first = mod.stats[0];
    const sharedValue = mod.shared ? rollRange(first.min, first.max, rng) : null;
    return mod.stats.map(({id: stat, name, min, max, scale}) => {
      const value = sharedValue ?? rollRange(min, max, rng);
      return {id: mod.id, stat, name, value: round(value * scale), min: round(min * scale), max: round(max * scale)};
    });
  });
}
export function setImplicits(item,implicits){item.implicits=implicits;item.implicit=implicits[0]||null;}
export function applyBase(item,def,rng=()=>.5){
  const oldName=item.baseName;
  item.baseId=def.id;item.baseName=def.name;
  if(item.name===oldName)item.name=def.name;
  else if(item.name?.includes(oldName))item.name=item.name.replace(oldName,def.name);
  item.base=rollBase(def,rng);setImplicits(item,rollImplicits(def,rng));
  // The base caps socket count (quiver/jewellery 0, one-handed/shield 3,
  // helmet/gloves/boots 4, body/two-handed 6); sockets rolled for a
  // previous base must not survive past the new base's limit. Unique
  // socket rules re-sync afterwards via syncUniqueSockets.
  const socketLimit=def.socketLimit??0;
  if(item.sockets?.colors?.length>socketLimit){
    resizeSocketLayout(item,socketLimit);
    if(!socketLimit)delete item.sockets;
  }
  return item;
}
export function validateBase(item,finite){
  const def=baseDefinition(item);
  // A unique bricked by double corruption stays on its unique-only
  // base as a corrupted rare; that is the only non-unique form allowed.
  if(def?.uniqueOnly && !(item.rarity==='unique' && item.uniqueId) &&
      !(item.rarity==='rare' && item.corrupted && !item.uniqueId))
    throw Error('此基底只供指定传奇装备使用。');
  if(!def||item.baseId!==def.id||item.baseName!==def.name||!(def.slot===item.slot||def.slot==='ring'&&['ring1','ring2'].includes(item.slot))||def.weaponType!==item.weaponType)throw Error('装备基底无效。');
  const lower=rollBase(def,()=>0),upper=rollBase(def,()=>.999999);
  if (!item.base || typeof item.base !== 'object' || Array.isArray(item.base) ||
      Object.keys(item.base).length !== Object.keys(lower).length ||
      Object.entries(item.base).some(([key, value]) => !Object.hasOwn(lower, key) || !finite(value, lower[key], upper[key]) ||
        (lower[key] !== upper[key] && !Number.isInteger(value)))) throw Error('基底数值超出原作范围。');
  const expected = rollImplicits(def);
  if (!Array.isArray(item.implicits) || item.implicits.length !== expected.length ||
      JSON.stringify(item.implicit) !== JSON.stringify(item.implicits[0] ?? null)) throw Error('基底词缀超出原作范围。');
  let index = 0;
  for (const mod of def.implicits) {
    const firstValue = item.implicits[index]?.value;
    for (const {scale} of mod.stats) {
      const actual = item.implicits[index], ref = expected[index++];
      if (!actual || actual.id !== ref.id || actual.stat !== ref.stat || actual.name !== ref.name ||
          actual.min !== ref.min || actual.max !== ref.max || !finite(actual.value, ref.min, ref.max) ||
          Math.abs(actual.value / scale / implicitStep(round(ref.min / scale * 1e6) / 1e6, round(ref.max / scale * 1e6) / 1e6) - Math.round(actual.value / scale / implicitStep(round(ref.min / scale * 1e6) / 1e6, round(ref.max / scale * 1e6) / 1e6))) > 1e-6 ||
          (mod.shared && actual.value !== firstValue)) throw Error('基底词缀超出原作范围。');
    }
  }
}

// Drop base selection: pick a category first (weapon class / shield vs
// quiver / armour defence type) so numerous bases of one class do not
// dilute two-handed weapons and quivers to invisibility, then a base
// within the category weighted toward higher drop levels.
// 特殊基底（带取舍隐式的头盔/手套/鞋，NeverSink 任意稀有度 Show）：
// 原版是稀有特殊基底，本作曾按普通权重出，导致很严格过滤器仍不断
// 保留蓝装。掉落权重压到普通基底的 3%，稀有但不绝迹。
export const SPECIAL_BASE_ENGLISH=new Set([
  'Aetherwind Gloves','Archdemon Crown','Atonement Mask','Basemetal Treads',
  'Blizzard Crown','Brimstone Treads','Cloudwhisper Boots','Darksteel Treads',
  'Debilitation Gauntlets','Demon Crown','Dreamquest Slippers',
  'Duskwalk Slippers','Gale Crown','Gauche Gloves','Gruelling Gauntlets',
  'Imp Crown','Leyline Gloves','Nexus Gloves','Nightwind Slippers',
  'Penitent Mask','Sinistral Gloves','Sorrow Mask','Southswing Gloves',
  'Stormrider Boots','Taxing Gauntlets','Windbreak Boots','Winter Crown']);
// Category groups/weights depend only on slot/weapon/level; cache
// them so offline generation does not rebuild them per drop. Roll
// count, order and comparisons are unchanged.
const dropBaseCache=new Map();
export function pickDropBase(slot,weaponType,level,rng){
  const cacheKey=slot+'|'+(weaponType||'')+'|'+level;
  let entry=dropBaseCache.get(cacheKey);
  if(!entry){
    const candidates=basesFor(slot,weaponType);
    let eligible=candidates.filter(b=>b.dropLevel<=level);
    if(!eligible.length)eligible=candidates.filter(b=>b.dropLevel===Math.min(...candidates.map(b=>b.dropLevel)));
    const category=b=>b.weaponType?b.type:(b.type==='Shield'||b.type==='Quiver'?b.type:b.slot);
    const groups=new Map();
    for(const b of eligible){const k=category(b);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(b);}
    const keys=[...groups.keys()];
    const catWeight=k=>k==='Shield'?2:1;
    entry={keys,catWeights:keys.map(catWeight),
      catTotal:keys.reduce((n,k)=>n+catWeight(k),0),
      weighted:new Map(keys.map(k=>[k,groups.get(k).map(b=>
        ({b,w:(1+Math.max(0,b.dropLevel)/25)
          *(SPECIAL_BASE_ENGLISH.has(b.english)?.03:1)}))]))};
    for(const list of entry.weighted.values())
      list.total=list.reduce((n,x)=>n+x.w,0);
    dropBaseCache.set(cacheKey,entry);
  }
  let catRoll=rng()*entry.catTotal,chosen=entry.keys.at(-1);
  for(let i=0;i<entry.keys.length;i++){
    catRoll-=entry.catWeights[i];
    if(catRoll<=0){chosen=entry.keys[i];break;}
  }
  const weighted=entry.weighted.get(chosen);
  let roll=rng()*weighted.total;
  for(const x of weighted){roll-=x.w;if(roll<=0)return x.b;}
  return weighted.at(-1).b;
}
