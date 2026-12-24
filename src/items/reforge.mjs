import {isPobRestrictionAffix,pobModsForItem} from './pob-mods.mjs';
import {rollAffix,usedAffixGroups} from './source-mods.mjs';

const groups={
  life:['life'],
  defense:['defences','resistance','block'],
  attack:['attack'],
  caster:['caster']
};
export function reforgeOffer(s,item,keep,tag){
  const cost=tag==='any'?2:4,fee=(item?.level||0)*20;
  const reject=reason=>({reason,cost,fee,choices:[]});
  if(!item||item.rarity!=='rare'||item.mirrored||item.corrupted||item.insured)return reject('需要未腐化、非镜像且没有锻造保险的稀有装备。');
  if(!['prefixes','suffixes'].includes(keep)||typeof tag!=='string'||tag!=='any'&&!Object.hasOwn(groups,tag))return reject('请选择保留侧与重铸类别。');
  const side=keep==='prefixes'?'suffixes':'prefixes';
  const fixed=item[side].filter(a=>a.fractured||isPobRestrictionAffix(a)),used=usedAffixGroups([...item[keep],...fixed]);
  const eligible=pobModsForItem(item,side,used);
  const count=Math.max(2,item[side].length);
  if(fixed.length>=count||new Set(eligible.map(d=>d.group)).size<count-fixed.length)return reject('部位、物等或保留词缀冲突，无可用组合。');
  const choices=tag==='any'?eligible:eligible.filter(d=>groups[tag].some(label=>d.tags.includes(label)));
  const reason=!choices.length?'部位、物等或保留词缀冲突，无可用组合。':
    s.currency.chaos<cost?'混沌石不足。':s.gold<fee?'金币不足。':'';
  return {reason,fee,cost,choices,eligible,side,count,fixed};
}

export function reforge(s,item,keep,tag){
  const {reason,fee,cost,choices,eligible,side,count,fixed}=reforgeOffer(s,item,keep,tag);
  if(reason)return {ok:false,message:reason};
  const next=[...fixed],rng={seed:s.seed};
  while(next.length<count){
    const used=usedAffixGroups([...item[keep],...next]);
    const affix=rollAffix(rng,item,next.length===fixed.length?choices:eligible,used);
    if(!affix)break;
    next.push(affix);
  }
  if(next.length<count)return {ok:false,message:'部位、物等或保留词缀冲突，无可用组合。'};
  item[side]=next;item.drop=false;s.seed=rng.seed;s.gold-=fee;s.currency.chaos-=cost;
  return {ok:true,message:`${side==='prefixes'?'前缀':'后缀'}重铸成功，获得「${next[fixed.length].name}」等 ${count-fixed.length} 条新词缀。`};
}
