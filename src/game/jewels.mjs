import {TREE_NODES} from '../core/talent-tree.mjs';
import {parseLine,rollRange} from '../items/pob-mods.mjs';
import {NORMAL_JEWEL_MODS,ABYSS_JEWEL_MODS,CLUSTER_SIZES,CLUSTER_ENCHANTS,CLUSTER_NOTABLES} from '../data/pob-jewel-data.mjs';

// Original jewel system: jewels are items with rolled affixes from the PoB
// pools (see pob-jewel-data.mjs). Normal and cluster jewels socket into
// allocated passive-tree jewel sockets; abyss jewels socket into the same
// sockets in this stage (gear abyssal sockets are deferred). Cluster
// jewels add passive nodes that are allocated with passive points.
// State: s.jewelBag=[jewel], s.jewels={socketBranch:jewelId},
// s.clusterAlloc={socketBranch:[nodeIndex]}.
export const SOCKETS=TREE_NODES.filter(n=>n.isJewelSocket).map(node=>{
  const {id:nodeId,branch:region,x,y,pobId}=node;
  const branch=nodeId===`${region}-1-5`?region:nodeId;
  return {branch,nodeId,region,x,y,pobId,label:`${node.name} #${pobId}`};
});
const sockets=new Map(SOCKETS.map(slot=>[slot.branch,slot]));
const passives=TREE_NODES.filter(n=>!n.isJewelSocket&&['small','travel','notable'].includes(n.kind));
// Kept for the history (timeless-style) jewel radius preview.
export function jewelTargets(slot,radius,kind='all'){
  return passives.filter(n=>{
    const type=n.kind==='travel'?'small':n.kind;
    return (kind==='all'||type===kind)&&Math.hypot(n.x-slot.x,n.y-slot.y)<=radius;
  });
}
export function socketUnlocked(s,branch){
  const socket=sockets.get(branch);
  return !!socket&&s.allocated.includes(socket.nodeId);
}

const BASES={
  normal:[['crimson','赤红珠宝'],['viridian','翠绿珠宝'],['cobalt','钴蓝珠宝']],
  abyss:[['murderous','凶残眼珠宝'],['searching','探寻眼珠宝'],['hypnotic','催眠眼珠宝'],['ghastly','阴森眼珠宝']],
};
const pools={normal:NORMAL_JEWEL_MODS,abyss:ABYSS_JEWEL_MODS};
const modById=new Map([...NORMAL_JEWEL_MODS,...ABYSS_JEWEL_MODS].map(m=>[m.id,m]));
// Lines parseLine does not know yet, mapped to stat keys the engine settles.
const extraLines={
  '#% increased Global Defences':{stats:['armorPct','evasionRatingPct','energyShieldPct'],label:'全域防御',scale:100},
  '#% increased Cold Damage over Time':{stats:['coldDotPct'],label:'冰霜持续伤害',scale:100},
  '#% increased Evasion Rating and Armour':{stats:['evasionRatingPct','armorPct'],label:'闪避值与护甲',scale:100},
  '+#% to Critical Strike Multiplier':{stats:['critMulti'],label:'暴击倍率',scale:100},
  '#% chance to Impale Enemies on Hit with Attacks':{stats:['attackImpaleChance'],label:'攻击命中穿刺几率',scale:100},
};
function parseJewelLine(text,group,ranges){
  const parsed=parseLine(text,group,ranges);
  if(parsed.stats)return parsed;
  const pattern=text.replace(/-?\(\d+(?:\.\d+)?-\d+(?:\.\d+)?\)|-?\d+(?:\.\d+)?/g,'#');
  const extra=extraLines[pattern];
  return extra?{offset:parsed.offset,scope:'global',...extra}:parsed;
}
const defCache=new Map();
function modDef(mod){
  if(!defCache.has(mod.id)){
    const ranges=[];
    const effects=mod.lines.map(line=>parseJewelLine(line,mod.group,ranges));
    defCache.set(mod.id,{...mod,ranges,effects});
  }
  return defCache.get(mod.id);
}
export function jewelModDef(id){const mod=modById.get(id);return mod?modDef(mod):undefined;}

function pickWeighted(rng,list){
  let roll=rng()*list.reduce((sum,m)=>sum+m.weight,0);
  return list.find(m=>(roll-=m.weight)<0)||list.at(-1);
}
function rollAffixes(rng,kind,level,rarity){
  const pool=pools[kind].filter(m=>m.level<=level);
  const counts=rarity==='rare'?[1+Math.floor(rng()*2),1+Math.floor(rng()*2)]
    :rarity==='magic'?[rng()<.5?1:0,0]:[0,0];
  if(rarity==='magic')counts[1]=counts[0]?Math.floor(rng()*2):1;
  const used=new Set(),affixes=[];
  for(const [index,side] of ['prefixes','suffixes'].entries()){
    for(let i=0;i<counts[index];i++){
      const options=pool.filter(m=>m.side===side&&!used.has(m.group));
      if(!options.length)break;
      const mod=pickWeighted(rng,options);
      used.add(mod.group);
      const def=modDef(mod);
      affixes.push({id:mod.id,side,values:def.ranges.map(bounds=>rollRange(bounds,rng))});
    }
  }
  return affixes;
}
let fallbackSeq=0;
export function rollJewel(rng,{kind='normal',level=1,rarity,id}={}){
  level=Math.max(1,Math.min(100,Math.floor(level)||1));
  rarity=rarity||(rng()<.35?'rare':rng()<.8?'magic':'normal');
  const jewel={id:id||`jewel-${++fallbackSeq}-${Math.floor(rng()*1e9)}`,kind,level,rarity};
  if(kind==='cluster'){
    const sizes=Object.keys(CLUSTER_SIZES);
    jewel.size=sizes[Math.floor(rng()*sizes.length)];
    const spec=CLUSTER_SIZES[jewel.size];
    jewel.nodes=spec.minNodes+Math.floor(rng()*(spec.maxNodes-spec.minNodes+1));
    const enchants=CLUSTER_ENCHANTS[jewel.size];
    jewel.enchant=enchants[Math.floor(rng()*enchants.length)][0];
    const notables=CLUSTER_NOTABLES.filter(n=>n.level<=level);
    jewel.notables=[];
    for(let i=0;i<spec.notables&&notables.length;i++)
      jewel.notables.push(notables.splice(Math.floor(rng()*notables.length),1)[0].id);
    jewel.affixes=[];
    jewel.name=spec.name;
    return jewel;
  }
  const bases=BASES[kind];
  const [base,baseName]=bases[Math.floor(rng()*bases.length)];
  jewel.base=base;
  jewel.affixes=rollAffixes(rng,kind,level,rarity);
  const prefix=jewel.affixes.find(a=>a.side==='prefixes');
  const suffix=jewel.affixes.find(a=>a.side==='suffixes');
  jewel.name=[prefix?modById.get(prefix.id).name:'',baseName,suffix?modById.get(suffix.id).name:''].filter(Boolean).join(' ');
  return jewel;
}
// Currency crafting on a bag jewel: alteration rerolls magic, chaos rerolls
// rare, alchemy upgrades normal to rare. Cluster jewels reroll enchant and
// notables with chaos (their affix pool is deferred).
export function craftJewel(s,jewelId,currency,rng){
  const jewel=(s.jewelBag||[]).find(j=>j.id===jewelId);
  if(!jewel)return {ok:false,message:'找不到这颗珠宝。'};
  if(Object.values(s.jewels||{}).includes(jewelId))return {ok:false,message:'请先取下已镶嵌的珠宝再制作。'};
  if(jewel.kind==='cluster'){
    if(currency!=='chaos')return {ok:false,message:'星团珠宝目前只能用混沌石重铸附魔与大点。'};
    Object.assign(jewel,rollJewel(rng,{kind:'cluster',level:jewel.level,id:jewel.id}));
    jewel.size=jewel.size; // size may change on reroll in this stage
    return {ok:true,message:`已重铸：${jewelName(jewel)}`};
  }
  const want={alteration:'magic',chaos:'rare',alchemy:'rare'}[currency];
  if(!want)return {ok:false,message:'该通货不能用于珠宝。'};
  if(currency==='alteration'&&jewel.rarity!=='magic')return {ok:false,message:'改造石只能重铸魔法珠宝。'};
  if(currency==='chaos'&&jewel.rarity!=='rare')return {ok:false,message:'混沌石只能重铸稀有珠宝。'};
  if(currency==='alchemy'&&jewel.rarity!=='normal')return {ok:false,message:'点金石只能用于普通珠宝。'};
  jewel.rarity=want;
  jewel.affixes=rollAffixes(rng,jewel.kind,jewel.level,want);
  const baseName=BASES[jewel.kind].find(([base])=>base===jewel.base)[1];
  const prefix=jewel.affixes.find(a=>a.side==='prefixes');
  const suffix=jewel.affixes.find(a=>a.side==='suffixes');
  jewel.name=[prefix?modById.get(prefix.id).name:'',baseName,suffix?modById.get(suffix.id).name:''].filter(Boolean).join(' ');
  return {ok:true,message:`已制作：${jewel.name}`};
}
export function jewelName(jewel){
  if(jewel.kind!=='cluster')return jewel.name;
  const enchant=CLUSTER_ENCHANTS[jewel.size].find(([id])=>id===jewel.enchant);
  return `${CLUSTER_SIZES[jewel.size].name} · ${enchant?.[1]||''}`;
}
export function jewelLines(jewel){
  if(jewel.kind==='cluster'){
    const spec=CLUSTER_SIZES[jewel.size];
    const enchant=CLUSTER_ENCHANTS[jewel.size].find(([id])=>id===jewel.enchant);
    return [`增加 ${jewel.nodes} 个天赋点`,`增加的小天赋给予：${enchant?.[2]||''}`,
      ...jewel.notables.map(id=>`1 个增加的天赋为 ${CLUSTER_NOTABLES.find(n=>n.id===id)?.name||id}`),
      ...(spec.sockets?[`增加的天赋中有 ${spec.sockets} 个珠宝插槽（嵌套镶嵌未结算）`]:[])];
  }
  return jewel.affixes.map(affix=>{
    const def=jewelModDef(affix.id);
    return def.effects.map(effect=>{
      if(!effect.stats)return affix.id;
      const value=affix.values[effect.offset];
      return `${effect.label} ${value>=0?'+':''}${value}${effect.scale===100?'%':''}`;
    }).join(' · ');
  });
}
function affixStats(affix,stats){
  const def=jewelModDef(affix.id);
  if(!def)return;
  for(const effect of def.effects){
    if(!effect.stats)continue;
    effect.stats.forEach((key,index)=>{
      const value=(effect.constant??affix.values[effect.offset+(effect.pair?index:0)]/effect.scale);
      stats[key]=(stats[key]||0)+value;
    });
  }
}
function lineStats(line,stats){
  const ranges=[];
  const effect=parseJewelLine(line,'',ranges);
  if(!effect.stats)return;
  effect.stats.forEach((key,index)=>{
    const value=ranges[effect.offset+(effect.pair?index:0)].min/effect.scale;
    stats[key]=(stats[key]||0)+value;
  });
}
// Cluster node layout: index 0 is the entry small passive; notables sit at
// fixed positions, remaining nodes are small passives granting the enchant.
export function clusterNodeList(jewel){
  if(jewel.kind!=='cluster')return [];
  const enchant=CLUSTER_ENCHANTS[jewel.size].find(([id])=>id===jewel.enchant);
  const notableAt=new Map(jewel.notables.map((id,i)=>[Math.min(jewel.nodes-1,2+i*3),id]));
  return Array.from({length:jewel.nodes},(_,index)=>{
    const notableId=notableAt.get(index);
    if(notableId){
      const notable=CLUSTER_NOTABLES.find(n=>n.id===notableId);
      return {index,kind:'notable',name:notable.name,lines:notable.lines,partial:!!notable.partial};
    }
    return {index,kind:'small',name:enchant?.[1]||'小天赋',lines:[enchant?.[2]||'']};
  });
}
export const clusterSpent=s=>Object.values(s.clusterAlloc||{}).reduce((n,list)=>n+list.length,0);
export function jewelStats(s){
  const stats={};
  if(!s.jewels)return stats;
  const bag=new Map((s.jewelBag||[]).map(j=>[j.id,j]));
  for(const [branch,id] of Object.entries(s.jewels)){
    if(!socketUnlocked(s,branch))continue;
    const jewel=bag.get(id);
    if(!jewel)continue;
    if(jewel.kind==='cluster'){
      const nodes=clusterNodeList(jewel);
      for(const index of s.clusterAlloc?.[branch]||[]){
        const node=nodes[index];
        if(node)for(const line of node.lines)lineStats(line,stats);
      }
    }else{
      for(const affix of jewel.affixes)affixStats(affix,stats);
    }
  }
  return stats;
}
export function setJewel(s,branch,id){
  if(!socketUnlocked(s,branch))return {ok:false,message:'先在天赋星图中点亮此珠宝插槽。'};
  s.jewels??={};
  const old=s.jewels[branch];
  if(id===null){
    if(!old)return {ok:false,message:'该插槽没有珠宝。'};
    delete s.jewels[branch];
    if(s.clusterAlloc)delete s.clusterAlloc[branch];
    return {ok:true,message:'已取下珠宝，放回珠宝仓库。'};
  }
  const jewel=(s.jewelBag||[]).find(j=>j.id===id);
  if(!jewel)return {ok:false,message:'珠宝仓库中没有这颗珠宝。'};
  if(old===id)return {ok:false,message:'这颗珠宝已镶在这里。'};
  if(Object.values(s.jewels).includes(id))return {ok:false,message:'请先从其他插槽取下这颗珠宝。'};
  s.jewels={...s.jewels,[branch]:id};
  if(s.clusterAlloc)delete s.clusterAlloc[branch];
  return {ok:true,message:`已镶嵌${jewelName(jewel)}`};
}
// Allocate/refund one cluster node. Nodes form a chain from the socket:
// index i requires i-1. Refund only from the tail.
export function toggleClusterNode(s,branch,index,freePoints=0){
  const jewel=(s.jewelBag||[]).find(j=>j.id===s.jewels?.[branch]);
  if(!jewel||jewel.kind!=='cluster'||!socketUnlocked(s,branch))
    return {ok:false,message:'该插槽没有已镶嵌的星团珠宝。'};
  const nodes=clusterNodeList(jewel);
  if(!Number.isInteger(index)||!nodes[index])return {ok:false,message:'星团节点无效。'};
  s.clusterAlloc??={};
  const list=s.clusterAlloc[branch]||[];
  if(list.includes(index)){
    if(list.some(i=>i>index))return {ok:false,message:'请先返还后续星团节点。'};
    s.clusterAlloc[branch]=list.filter(i=>i!==index);
    return {ok:true,message:`已返还星团节点：${nodes[index].name}。`};
  }
  if(index>0&&!list.includes(index-1))return {ok:false,message:'请先点亮上一个星团节点。'};
  if(freePoints<1)return {ok:false,message:'天赋点不足。'};
  s.clusterAlloc[branch]=[...list,index].sort((a,b)=>a-b);
  return {ok:true,message:`已点亮星团节点：${nodes[index].name}。`};
}
export function pruneJewels(s){
  if(s.jewels)for(const branch of Object.keys(s.jewels))if(!socketUnlocked(s,branch)){
    delete s.jewels[branch];
    if(s.clusterAlloc)delete s.clusterAlloc[branch];
  }
}
function validAffix(kind,affix,used){
  const def=jewelModDef(affix?.id);
  if(!def||!pools[kind].some(m=>m.id===affix.id)||affix.side!==def.side||used.has(def.group))return false;
  if(!Array.isArray(affix.values)||affix.values.length!==def.ranges.length)return false;
  used.add(def.group);
  return affix.values.every((value,i)=>{
    const {min,max,step}=def.ranges[i];
    const scale=Math.round(1/step);
    return Number.isFinite(value)&&value>=min&&value<=max&&value===Math.round(value*scale)/scale;
  });
}
export function validateJewels(s){
  if(s.jewelBag!==undefined&&!Array.isArray(s.jewelBag))throw Error('珠宝数据无效。');
  const bag=new Map();
  for(const jewel of s.jewelBag||[]){
    if(!jewel||typeof jewel.id!=='string'||bag.has(jewel.id)||!['normal','abyss','cluster'].includes(jewel.kind)
      ||!Number.isInteger(jewel.level)||jewel.level<1||jewel.level>100)throw Error('珠宝数据无效。');
    bag.set(jewel.id,jewel);
    if(jewel.kind==='cluster'){
      const spec=CLUSTER_SIZES[jewel.size];
      if(!spec||!Number.isInteger(jewel.nodes)||jewel.nodes<spec.minNodes||jewel.nodes>spec.maxNodes
        ||!CLUSTER_ENCHANTS[jewel.size].some(([id])=>id===jewel.enchant)
        ||!Array.isArray(jewel.notables)||jewel.notables.length>spec.notables
        ||new Set(jewel.notables).size!==jewel.notables.length
        ||jewel.notables.some(id=>!CLUSTER_NOTABLES.some(n=>n.id===id&&n.level<=jewel.level)))
        throw Error('星团珠宝数据无效。');
    }else{
      if(!BASES[jewel.kind].some(([base])=>base===jewel.base)
        ||!['normal','magic','rare'].includes(jewel.rarity)||!Array.isArray(jewel.affixes))
        throw Error('珠宝数据无效。');
      const used=new Set();
      const prefixes=jewel.affixes.filter(a=>a.side==='prefixes').length;
      const suffixes=jewel.affixes.filter(a=>a.side==='suffixes').length;
      const cap=jewel.rarity==='rare'?2:jewel.rarity==='magic'?1:0;
      if(prefixes>cap||suffixes>cap||jewel.affixes.some(a=>!validAffix(jewel.kind,a,used)))
        throw Error('珠宝词缀无效。');
    }
  }
  if(s.jewels!==undefined){
    if(!s.jewels||typeof s.jewels!=='object'||Array.isArray(s.jewels))throw Error('珠宝数据无效。');
    const used=new Set();
    for(const [branch,id] of Object.entries(s.jewels)){
      if(!socketUnlocked(s,branch)||!bag.has(id)||used.has(id))throw Error('珠宝重复、不存在或插槽尚未解锁。');
      used.add(id);
    }
  }
  if(s.clusterAlloc!==undefined){
    if(!s.clusterAlloc||typeof s.clusterAlloc!=='object'||Array.isArray(s.clusterAlloc))throw Error('星团天赋数据无效。');
    for(const [branch,list] of Object.entries(s.clusterAlloc)){
      const jewel=bag.get(s.jewels?.[branch]);
      if(!jewel||jewel.kind!=='cluster'||!Array.isArray(list)
        ||list.some((index,i)=>index!==i||index>=jewel.nodes))throw Error('星团天赋数据无效。');
    }
  }
}
