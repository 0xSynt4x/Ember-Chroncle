import {pobModsForItem,transferPobRoll,validatePobMod} from './pob-mods.mjs';
import {affixes,usedAffixGroups} from './source-mods.mjs';

const valid=i=>i?.rarity==='rare'&&!i.mirrored&&!i.insured&&!i.corrupted;
const ring=i=>['ring1','ring2'].includes(i.slot);
export function fusionOffer(s,item,donor){
  const cost=6,fee=(item?.level||0)*30;
  const reject=reason=>({reason,fee,cost,choices:[]});
  if(!valid(item)||!valid(donor))return reject('两件都须为无保险、未腐化的非镜像稀有装备。');
  if(!s.inventory.includes(donor)||item.id===donor.id||donor.protected||affixes(donor).some(a=>a.fractured))return reject('材料必须是另一件未保护、无分裂的行囊装备。');
  if(item.slot!==donor.slot&&!(ring(item)&&ring(donor)))return reject('只能合成同部位装备。');
  const used=usedAffixGroups(affixes(item)),choices=[];
  for(const side of ['prefixes','suffixes']){
    if(item[side].length>=3)continue;
    const pool=pobModsForItem(item,side,used);
    for(const a of donor[side]){
      if(a.crafted||a.artisan||a.influence||a.elevated||a.unveiled)continue;
      const dest=pool.find(d=>d.id===a.id&&!d.influence);
      if(!dest)continue;
      try { validatePobMod(donor,side,a); } catch { continue; }
      choices.push(transferPobRoll(item,dest.id,a));
    }
  }
  const reason=!choices.length?'无符合基底、空位、物等和互斥条件的普通词缀。':s.currency.chaos<cost?'混沌石不足。':s.gold<fee?'金币不足。':'';
  return {reason,fee,cost,choices};
}
export function fuse(s,item,donorId,mod){
  const donor=s.inventory.find(i=>i.id===donorId);
  const {reason,cost,fee,choices}=fusionOffer(s,item,donor);
  const chosen=choices.find(a=>a.id===mod);
  if(reason||!chosen)return {ok:false,message:reason||'该词缀无法继承，请重新选择。'};
  const side=donor.prefixes.some(a=>a.id===mod)?'prefixes':'suffixes';
  item[side].push(chosen);item.drop=false;
  s.inventory.splice(s.inventory.indexOf(donor),1);s.currency.chaos-=cost;s.gold-=fee;
  return {ok:true,message:`消耗${donor.name}，继承「${chosen.name}」T${chosen.tier}。`};
}
