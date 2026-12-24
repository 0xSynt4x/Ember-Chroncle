import {pobModStats} from './pob-mods.mjs';

export const CATALYSTS={life:'生机',defense:'守御',attack:'锋锐',caster:'奥术'};
const tags={
  life:['maxHp','hpPct','regen','lifeOnHit','flaskPct'],
  defense:['armor','evasionRating','energyShield','resistance','fireLightningRes','fireResistance','coldResistance','lightningResistance','evasion','block','spellBlock','stunRecovery'],
  attack:['attackDamage','attackMin','attackMax','bowAttackMin','bowAttackMax','attackPct','attackSpeed','meleePct','projectilePct','accuracy','accuracyPct','damage','damagePct','elementalDamagePct','fireMin','fireMax','firePct','bleedPct','poisonPct','ignitePct','critChance','critChancePct','critMulti'],
  caster:['castSpeed','spellDamagePct','elementalDamagePct','firePct','dotPct','ignitePct','bonusManaRegen','bonusManaHit','manaDiscount','physToFire','physToCold','physToLightning','lightningToCold','coldToFire','elementToChaos','extraPhysFire','extraElementChaos']
};
const jewelry=i=>i?.rarity==='rare'&&['ring1','ring2','amulet','belt'].includes(i.slot);
const valid=tag=>typeof tag==='string'&&Object.hasOwn(tags,tag);
export function validateCatalyst(item){
  const c=item.catalyst;
  if(c!==undefined&&(!jewelry(item)||!valid(c?.tag)||![5,10,15,20].includes(c.quality)||Object.keys(c).length!==2))throw Error('催化品质无效。');
}
export function catalyzed(c,stat,value){
  return c&&tags[c.tag].includes(stat)?Math.round(value*(100+c.quality)*10000)/1e6:value;
}
export function catalystOffer(s,item,tag){
  const fee=(item?.level||0)*10,quality=item?.catalyst?.tag===tag&&item?.catalyst?Math.min(20,item.catalyst.quality+5):5;
  const reject=reason=>({reason,fee,quality,changes:[]});
  if(!valid(tag)||!jewelry(item)||item.mirrored||item.corrupted||item.insured)return reject('需要无保险、未腐化的非镜像稀有戒指、腰带或项链。');
  const old=item.catalyst;
  if(old?.tag===tag&&old.quality===20)return reject('该方向已达到 20%。');
  const changes=[];
  function compare(stat,value){
    const before=catalyzed(old,stat,value),after=catalyzed({tag,quality},stat,value);
    if(before!==after)changes.push({stat,before,after});
  }
  for(const a of [...item.prefixes,...item.suffixes]){
    for(const group of Object.values(pobModStats(a))){
      for(const [key,value] of Object.entries(group))compare(key,value);
    }
  }
  if(!changes.some(x=>x.after>x.before))return reject('没有匹配的显式属性。');
  const reason=s.currency.essence<1?'凝烬精华不足。':s.gold<fee?'金币不足。':'';
  return {reason,fee,quality,changes};
}
export function catalyze(s,item,tag){
  const {reason,fee,quality}=catalystOffer(s,item,tag);
  if(reason)return {ok:false,message:reason};
  s.gold-=fee;s.currency.essence--;item.catalyst={tag,quality};item.drop=false;
  return {ok:true,message:`${CATALYSTS[tag]}催化品质提升至 ${quality}%。`};
}
