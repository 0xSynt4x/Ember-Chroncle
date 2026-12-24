import {ITEM_BASES, UNIQUE_BASES} from '../data/item-base-data.mjs';
export {ITEM_BASES, UNIQUE_BASES, ITEM_BASE_SOURCE} from '../data/item-base-data.mjs';

const baseById = new Map([...ITEM_BASES, ...UNIQUE_BASES].map(base => [base.id, base]));
const bySlot = new Map();
const byWeapon = new Map();
for (const base of ITEM_BASES) {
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
const round=n=>Math.round(n*1000)/1000;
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
export function rollImplicits(def, rng = () => .5) {
  return def.implicits.flatMap(mod => {
    const first = mod.stats[0];
    const sharedValue = mod.shared ? roll(first.min, first.max, rng) : null;
    return mod.stats.map(({id: stat, name, min, max, scale}) => {
      const value = sharedValue ?? roll(min, max, rng);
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
  return item;
}
export function validateBase(item,finite){
  const def=baseDefinition(item);
  if(def?.uniqueOnly && (item.rarity!=='unique' || !item.uniqueId))throw Error('此基底只供指定传奇装备使用。');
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
          Math.abs(actual.value / scale - Math.round(actual.value / scale)) > 1e-6 ||
          (mod.shared && actual.value !== firstValue)) throw Error('基底词缀超出原作范围。');
    }
  }
}
