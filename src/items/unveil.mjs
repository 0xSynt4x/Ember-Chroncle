import {pobSpecialModsForItem,transferPobRoll,validatePobMod} from './pob-mods.mjs';
import {affixes,usedAffixGroups} from './source-mods.mjs';

export function unveilOffer(s,item){
  const current=item&&affixes(item).find(a=>a.artisan==='veiled');
  const fee=(item?.level||0)*15;
  const reason=!current?'先使用隐匿石获得隐匿词缀。':current.unveiled?'这条词缀已揭露。':
    current.fractured||item.mirrored||item.corrupted||item.insured||item.rarity!=='rare'?'仅限无保险、未腐化的非镜像稀有装备，且隐匿词缀不能分裂。':'';
  if(reason)return {reason,current,fee,choices:[]};
  const side=item.prefixes.includes(current)?'prefixes':'suffixes';
  const used=usedAffixGroups(affixes(item).filter(a=>a!==current));
  const available=pobSpecialModsForItem(item,'veiled',side,used);
  try { validatePobMod(item,side,current); }
  catch { return {reason:'隐匿词缀与当前基底或物等不符。',current,fee,choices:[]}; }
  if(!available.some(d=>d.id===current.id))return {reason:'隐匿词缀与其他词缀冲突。',current,fee,choices:[]};
  const pool=available.filter(d=>d.id!==current.id&&d.tier===current.tier);
  // Inspecting candidates never advances combat RNG.
  const index=[...item.id].reduce((h,c)=>(31*h+c.charCodeAt(0))>>>0,7)%Math.max(pool.length,1);
  const alternatives=pool.slice(index).concat(pool.slice(0,index)).slice(0,2);
  const choices=[current,...alternatives.map(d=>transferPobRoll(item,d.id,current))];
  return {reason,current,choices,fee,side};
}
export function unveil(s,item,mod){
  const {reason,current,choices,fee,side}=unveilOffer(s,item);
  const chosen=choices.find(a=>a.id===mod);
  if(!chosen)return {ok:false,message:reason||'请选择本件装备的揭露候选。'};
  const cost=chosen===current?0:fee;
  if(s.gold<cost)return {ok:false,message:'揭露改选所需金币不足。'};
  item[side][item[side].indexOf(current)]={...chosen,unveiled:true};
  s.gold-=cost;item.drop=false;
  return {ok:true,message:`已揭露「${chosen.name}」T${chosen.tier}，消耗 ${cost} 金币。`};
}
