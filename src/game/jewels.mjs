import {TREE_NODES,isOuterRingJewelSocket} from '../core/talent-tree.mjs';
import {parseLine,rollRange} from '../items/pob-mods.mjs';
import {passiveStats} from '../data/pob-passive-effects.mjs';
import {NORMAL_JEWEL_MODS,ABYSS_JEWEL_MODS} from '../data/pob-jewel-data.mjs';
import {CLUSTER_SIZES,CLUSTER_NOTABLES,CLUSTER_KEYSTONES,CLUSTER_MODS} from '../data/cluster-jewel-data.mjs';
import {equippedAbyssItems,socketedAbyssJewels,affectingAbyssJewels,
  jewelInAbyssSocket,uniqueLineValue,hasUniqueLine,
  validateAbyssSockets,validateAbyssState} from './abyss.mjs';
import {rollUniqueJewel,uniqueJewelDisplayLines,uniqueJewelSocketError,
  validUniqueJewel,createUniqueJewelEnv,uniqueJewelStatsInto,
  adornedEffectPct} from './unique-jewels.mjs';
import {uniqueJewelDef,socketedUniqueJewelCount} from '../data/unique-jewel-data.mjs';
import {connectedWithLeap} from './radius-jewels.mjs';
import {applyPassiveLineEffects} from './passive-line-effects.mjs';
import {forbiddenPairStats} from './forbidden-jewels.mjs';
import {mergeStatValue, mergeStatValues} from '../core/util.mjs';
import {englishNameZh,modNameZh,translatedLineText} from '../items/equipment-text.mjs';
import {CLUSTER_ENCHANT_NAMES_ZH,CLUSTER_NOTABLE_NAMES_ZH,
  CLUSTER_KEYSTONE_NAMES_ZH} from '../data/display-names-zh.mjs';
export {uniqueJewelPostAuraStats} from './unique-jewels.mjs';

// Original jewel system: jewels are items with rolled affixes from the PoB
// pools. Normal/abyss jewels socket into allocated passive-tree jewel
// sockets (abyss gear sockets deferred). Cluster jewels (large/medium/
// small) add a ring of passive nodes allocated with passive points; their
// jewel-socket nodes accept smaller cluster jewels (large -> medium/small,
// medium -> small) or normal/abyss jewels, recursively. Node placement and
// connectors follow PoB PassiveSpec BuildSubgraph: sockets first, then
// notables sorted by notableSortOrder, then small passives; consecutive
// ring indices link, medium/large rings close the loop, index 0 is the
// entrance linked to the parent socket.
// State: s.jewelBag=[jewel], s.jewels={socketKey:jewelId},
// s.clusterAlloc={socketKey:[nodeIndex]}. A socketKey is a tree socket
// branch, or `${parentKey}/${nodeIndex}` for a cluster jewel-socket node.
export const SOCKETS=TREE_NODES.filter(n=>n.isJewelSocket).map(node=>{
  const {id:nodeId,branch:region,x,y,pobId}=node;
  const branch=nodeId===`${region}-1-5`?region:nodeId;
  const acceptsClusterJewel=isOuterRingJewelSocket(node);
  return {branch,nodeId,region,x,y,pobId,acceptsClusterJewel,
    label:`${node.name}${acceptsClusterJewel?'（可镶星团）':'（内圈）'}`};
});
// 3.19: cluster jewels only go in outer-ring tree sockets. Nested
// cluster sockets keep the size rule (smaller cluster or normal/abyss).
export const CLUSTER_SOCKET_MESSAGE=
  '星团珠宝只能镶嵌在天赋树外圈的珠宝插槽中，内圈插槽只能镶普通/深渊珠宝。';
export function clusterSocketAllowed(key){
  if(key.includes('/'))return true;
  return !!sockets.get(key)?.acceptsClusterJewel;
}
const sockets=new Map(SOCKETS.map(slot=>[slot.branch,slot]));
const passives=TREE_NODES.filter(n=>!n.isJewelSocket&&['small','travel','notable'].includes(n.kind));
// Radius preview helper (radius-jewels.mjs owns settlement).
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
  '#% increased Damage':{stats:['damagePct'],label:'伤害',scale:100},
  '#% increased Attack Speed':{stats:['attackSpeed'],label:'攻击速度',scale:100},
  '#% increased Cast Speed':{stats:['castSpeed'],label:'施法速度',scale:100},
  '#% increased Damage over Time':{stats:['dotPct'],label:'持续伤害',scale:100},
  'Regenerate #% of Life per Second':{stats:['lifeRegenPct'],label:'每秒生命回复',scale:100},
  'Minions Regenerate #% of Life per Second':{stats:['minionLifeRegenPct'],label:'召唤物每秒生命回复',scale:100},
  '#% increased Mana Regeneration Rate':{stats:['manaRegenPct'],label:'魔力回复速度',scale:100},
  '+# to Maximum Life':{stats:['maxHp'],label:'最大生命',scale:1},
  '+# to Maximum Mana':{stats:['bonusMana'],label:'最大魔力',scale:1},
  '+# to Maximum Energy Shield':{stats:['energyShield'],label:'最大能量护盾',scale:1},
  '+# to Armour':{stats:['armor'],label:'护甲',scale:1},
  '+# to Evasion':{stats:['evasionRating'],label:'闪避值',scale:1},
  '+# to Strength':{stats:['strength'],label:'力量',scale:1},
  '+# to Dexterity':{stats:['dexterity'],label:'敏捷',scale:1},
  '+# to Intelligence':{stats:['intelligence'],label:'智慧',scale:1},
  '+# to All Attributes':{stats:['allAttributes'],label:'全部属性',scale:1},
  '+#% to Fire Resistance':{stats:['fireResistance'],label:'火焰抗性',scale:100},
  '+#% to Cold Resistance':{stats:['coldResistance'],label:'冰霜抗性',scale:100},
  '+#% to Lightning Resistance':{stats:['lightningResistance'],label:'闪电抗性',scale:100},
  '+#% to all Elemental Resistances':{stats:['resistance'],label:'全部元素抗性',scale:100},
  '+#% to Chaos Resistance':{stats:['chaosResistance'],label:'混沌抗性',scale:100},
  '#% increased Duration of Elemental Ailments on Enemies':{stats:['elementalAilmentDurationPct'],label:'元素异常持续时间',scale:100},
  '#% increased Area of Effect of Aura Skills':{stats:['auraAreaPct'],label:'光环范围',scale:100},
  '#% increased Area of Effect of Hex Skills':{stats:['hexAreaPct'],label:'咒术范围',scale:100},
  '#% increased Warcry Duration':{stats:['warcryDuration'],label:'战吼持续时间',scale:100},
  '#% increased Brand Attachment range':{stats:['brandAttachmentRangePct'],label:'烙印附着范围',scale:100},
  'Channelling Skills have #% increased Attack and Cast Speed':{stats:['attackSpeed','castSpeed'],label:'引导技能攻击与施法速度',scale:100,tags:['引导']},
  '#% increased Attack and Cast Speed with Fire Skills':{stats:['attackSpeed','castSpeed'],label:'火焰技能攻击与施法速度',scale:100,tags:['火焰']},
  '#% increased Attack and Cast Speed with Cold Skills':{stats:['attackSpeed','castSpeed'],label:'冰霜技能攻击与施法速度',scale:100,tags:['冰霜']},
  '#% increased Attack and Cast Speed with Lightning Skills':{stats:['attackSpeed','castSpeed'],label:'闪电技能攻击与施法速度',scale:100,tags:['闪电']},
  '#% increased Attack and Cast Speed with Chaos Skills':{stats:['attackSpeed','castSpeed'],label:'混沌技能攻击与施法速度',scale:100,tags:['混沌']},
  '#% increased Attack and Cast Speed with Physical Skills':{stats:['attackSpeed','castSpeed'],label:'物理技能攻击与施法速度',scale:100,tags:['物理']},
  '#% increased Attack and Cast Speed with Elemental Skills':{stats:['attackSpeed','castSpeed'],label:'元素技能攻击与施法速度',scale:100,tags:['元素']},
  '#% increased Attack and Cast Speed while affected by a Herald':{stats:['attackCastSpeedWhileHeraldPct'],label:'受捷影响时攻击与施法速度',scale:100},
  'Minions have #% increased Attack and Cast Speed while you are affected by a Herald':{stats:['minionAttackCastSpeedWhileHeraldPct'],label:'受捷影响时召唤物攻击与施法速度',scale:100},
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

function pickWeighted(rng,list,weightOf=m=>m.weight){
  let roll=rng()*list.reduce((sum,m)=>sum+weightOf(m),0);
  return list.find(m=>(roll-=weightOf(m))<0)||list.at(-1);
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

// ---------------------------------------------------------------------------
// Cluster jewels
// ---------------------------------------------------------------------------
export const CLUSTER_SIZE_NAMES={large:'大型星团珠宝',medium:'中型星团珠宝',small:'小型星团珠宝'};
const clusterModById=new Map(CLUSTER_MODS.map(m=>[m.id,m]));
const NOTHINGNESS={id:'nothingness',name:'Nothingness',tag:'nothingness',lines:[],
  stats:{},description:'增加的小天赋不给予任何效果。'};
export function clusterEnchant(jewel){
  if(jewel.enchant==='nothingness')return NOTHINGNESS;
  return CLUSTER_SIZES[jewel.size].enchants.find(e=>e.id===jewel.enchant);
}
export function clusterNotableName(mod){
  return mod.lines[0]?.match(/1 Added Passive Skill is (.+)$/)?.[1];
}
// PoE spawn-weight semantics: the first weightKey the item carries a tag
// for gives the base weight; the first matching multiplier key scales it.
// Item tags: base size tag, enchant tag, tags granted by rolled affixes.
function clusterModWeight(mod,tags){
  const weightIndex=mod.weightKey.findIndex(key=>tags.has(key));
  if(weightIndex<0)return 0;
  let weight=mod.weightVal[weightIndex];
  if(mod.multKey.length){
    const multIndex=mod.multKey.findIndex(key=>tags.has(key));
    if(multIndex<0)return 0;
    weight*=mod.multVal[multIndex]/100;
  }
  return weight;
}
function clusterTags(jewel,affixes){
  const tags=new Set(['default',`expansion_jewel_${jewel.size}`]);
  const enchant=clusterEnchant(jewel);
  if(enchant)tags.add(enchant.tag);
  for(const affix of affixes)
    for(const tag of clusterModById.get(affix.id)?.tags||[])tags.add(tag);
  return tags;
}
const clusterDefCache=new Map();
function clusterModDef(mod){
  if(!clusterDefCache.has(mod.id)){
    const ranges=[];
    const effects=mod.lines.map(line=>{
      const inner=line.match(/^Added Small Passive Skills also grant: (.+)$/)?.[1];
      return inner?parseJewelLine(inner,mod.group,ranges):{offset:ranges.length};
    });
    clusterDefCache.set(mod.id,{...mod,ranges,effects});
  }
  return clusterDefCache.get(mod.id);
}
function rollClusterAffix(rng,jewel,affixes,side){
  const tags=clusterTags(jewel,affixes);
  const usedGroups=new Set(affixes.map(a=>clusterModById.get(a.id)?.group));
  const options=CLUSTER_MODS.filter(mod=>
    (side==='prefixes'?mod.type==='Prefix':mod.type==='Suffix')
    &&mod.level<=jewel.level&&!usedGroups.has(mod.group)
    // Increased-effect prefixes exist only on small cluster jewels in game;
    // their PoB spawn weight is the bare default tag, so gate by size here.
    &&(mod.group!=='AfflictionJewelSmallPassivesHaveIncreasedEffect'||jewel.size==='small')
    &&clusterModWeight(mod,tags)>0);
  if(!options.length)return null;
  const mod=pickWeighted(rng,options,m=>clusterModWeight(m,tags));
  const def=clusterModDef(mod);
  return {id:mod.id,side,values:def.ranges.map(bounds=>rollRange(bounds,rng))};
}
function rollClusterAffixes(rng,jewel,counts,existing=[]){
  const affixes=[...existing];
  for(const [index,side] of ['prefixes','suffixes'].entries()){
    const have=affixes.filter(a=>a.side===side).length;
    for(let i=have;i<counts[index];i++){
      const affix=rollClusterAffix(rng,jewel,affixes,side);
      if(!affix)break;
      affixes.push(affix);
    }
  }
  return affixes;
}
const clusterCounts=rarity=>rarity==='rare'?[2,2]:rarity==='magic'?[1,1]:[0,0];
function rollSockets(rng,size){
  // Socket count is rolled at generation (enchant line), not an affix.
  // Distribution is not in PoB data; these shares keep 2-socket larges and
  // socketed mediums common as in game.
  const roll=rng();
  if(size==='large')return roll<.2?0:roll<.6?1:2;
  if(size==='medium')return roll<.4?0:1;
  return 0;
}
export function rollClusterJewel(rng,{level=1,rarity,id,size,enchant}={}){
  level=Math.max(1,Math.min(100,Math.floor(level)||1));
  size=size||['large','medium','small'][Math.floor(rng()*3)];
  const spec=CLUSTER_SIZES[size];
  const jewel={id:id||`jewel-${++fallbackSeq}-${Math.floor(rng()*1e9)}`,kind:'cluster',
    size,level,rarity:rarity||(rng()<.5?'rare':'magic'),
    nodes:spec.minNodes+Math.floor(rng()*(spec.maxNodes-spec.minNodes+1)),
    sockets:rollSockets(rng,size)};
  // Keystone small cluster jewels: small passives grant nothing, one
  // added passive is a cluster keystone.
  if(size==='small'&&rng()<.1){
    const names=Object.keys(CLUSTER_KEYSTONES);
    jewel.enchant='nothingness';
    jewel.rarity='rare';
    jewel.affixes=[{id:`keystone:${names[Math.floor(rng()*names.length)]}`,
      side:'prefixes',values:[]}];
    jewel.name=CLUSTER_SIZE_NAMES[size];
    return jewel;
  }
  const enchants=spec.enchants.filter(e=>!e.tag.startsWith('old_do_not_use'));
  jewel.enchant=enchant||enchants[Math.floor(rng()*enchants.length)].id;
  jewel.affixes=rollClusterAffixes(rng,jewel,clusterCounts(jewel.rarity));
  jewel.name=CLUSTER_SIZE_NAMES[size];
  return jewel;
}
// Unique cluster jewels (Simulacrum drops in game; here a small share of
// cluster drops at high item level).
export const UNIQUE_CLUSTER_KEYSTONES=[
  ['calamitous-visions','Calamitous Visions','Lone Messenger'],
  ['the-front-line','The Front Line',"Veteran's Awareness"],
  ['the-interrogation','The Interrogation','Secrets of Suffering'],
  ['kitavas-teachings',"Kitava's Teachings",'Disciple of Kitava'],
  ['natural-affinity','Natural Affinity',"Nature's Patience"],
  ['one-with-nothing','One With Nothing','Hollow Palm Technique'],
  ['the-siege','The Siege','Kineticism'],
];
export function rollUniqueClusterJewel(rng,{level=1,id}={}){
  level=Math.max(1,Math.min(100,Math.floor(level)||1));
  const base={id:id||`jewel-${++fallbackSeq}-${Math.floor(rng()*1e9)}`,kind:'cluster',
    level,rarity:'unique',enchant:'nothingness',affixes:[]};
  const pick=rng();
  if(pick<7/9){
    // Keystone small clusters: 2 passives, one is the fixed keystone.
    const [unique,name,keystone]=UNIQUE_CLUSTER_KEYSTONES[
      Math.floor(rng()*UNIQUE_CLUSTER_KEYSTONES.length)];
    return {...base,size:'small',name,unique,nodes:2,sockets:0,
      affixes:[{id:`keystone:${keystone}`,side:'prefixes',values:[]}]};
  }
  if(pick<8/9){
    // Voices: 3 jewel sockets plus 1/3/5/7 nothingness small passives.
    const small=[1,3,5,7][Math.floor(rng()*4)];
    return {...base,size:'large',name:'Voices',unique:'voices',
      nodes:small+3,sockets:3,smallNothing:small};
  }
  // Megalomaniac: 4 passives, 3 random cluster notables.
  const names=Object.keys(CLUSTER_NOTABLES);
  const affixes=[];
  while(affixes.length<3){
    const name=names[Math.floor(rng()*names.length)];
    if(!affixes.some(a=>a.id===`notable:${name}`))
      affixes.push({id:`notable:${name}`,side:'prefixes',values:[]});
  }
  return {...base,size:'medium',name:'Megalomaniac',unique:'megalomaniac',
    nodes:4,sockets:0,affixes};
}
export function clusterNotables(jewel){
  return (jewel.affixes||[]).flatMap(affix=>{
    if(affix.id.startsWith('keystone:'))
      return [{name:affix.id.slice(9),keystone:true}];
    if(affix.id.startsWith('notable:'))
      return [{name:affix.id.slice(8),keystone:false}];
    const mod=clusterModById.get(affix.id);
    const name=mod&&clusterNotableName(mod);
    return name?[{name,keystone:false}]:[];
  });
}
export function clusterEffectPct(jewel){
  let pct=0;
  for(const affix of jewel.affixes||[]){
    const mod=clusterModById.get(affix.id);
    const match=mod?.lines[0]?.match(/have (\d+)% increased Effect/);
    if(match)pct+=Number(match[1])/100;
  }
  return pct;
}
// Node layout per PoB BuildSubgraph (see header). Returns nodes sorted by
// ring index with adjacency in `links`.
export function clusterNodeList(jewel){
  if(jewel.kind!=='cluster')return [];
  const spec=CLUSTER_SIZES[jewel.size];
  const enchant=clusterEnchant(jewel);
  const notables=clusterNotables(jewel)
    .sort((a,b)=>(CLUSTER_NOTABLES[a.name]?.sortOrder??0)-(CLUSTER_NOTABLES[b.name]?.sortOrder??0));
  const socketCount=jewel.sockets||0;
  const smallCount=jewel.nodes-socketCount-notables.length;
  const placed=new Map();
  if(jewel.size==='large'&&socketCount===1)placed.set(6,{kind:'socket'});
  else for(let i=0;i<socketCount;i++)placed.set(spec.socketIndicies[i],{kind:'socket'});
  const notableIndicies=[];
  for(let nodeIndex of spec.notableIndicies){
    if(notableIndicies.length===notables.length)break;
    if(jewel.size==='medium'){
      if(socketCount===0&&notables.length===2){
        if(nodeIndex===6)nodeIndex=4;
        else if(nodeIndex===10)nodeIndex=8;
      }else if(jewel.nodes===4){
        if(nodeIndex===10)nodeIndex=9;
        else if(nodeIndex===2)nodeIndex=3;
      }
    }
    if(!placed.has(nodeIndex)&&!notableIndicies.includes(nodeIndex))
      notableIndicies.push(nodeIndex);
  }
  notableIndicies.sort((a,b)=>a-b);
  notables.forEach((notable,i)=>{
    if(notableIndicies[i]!==undefined)
      placed.set(notableIndicies[i],{kind:notable.keystone?'keystone':'notable',notable:notable.name});
  });
  const smallIndicies=[];
  for(let nodeIndex of spec.smallIndicies){
    if(smallIndicies.length===smallCount)break;
    if(jewel.size==='medium'){
      if(jewel.nodes===5&&nodeIndex===4)nodeIndex=3;
      else if(jewel.nodes===4){
        if(nodeIndex===8)nodeIndex=9;
        else if(nodeIndex===4)nodeIndex=3;
      }
    }
    if(!placed.has(nodeIndex)&&!smallIndicies.includes(nodeIndex))
      smallIndicies.push(nodeIndex);
  }
  for(const nodeIndex of smallIndicies)placed.set(nodeIndex,{kind:'small'});
  const indices=[...placed.keys()].sort((a,b)=>a-b);
  const links=new Map(indices.map(index=>[index,[]]));
  indices.forEach((index,i)=>{
    const next=indices[i+1];
    if(next!==undefined){links.get(index).push(next);links.get(next).push(index);}
  });
  if(jewel.size!=='small'&&indices.length>1){
    links.get(indices[0]).push(indices.at(-1));
    links.get(indices.at(-1)).push(indices[0]);
  }
  return indices.map(index=>{
    const node=placed.get(index);
    const base={index,kind:node.kind,links:links.get(index)};
    if(node.kind==='socket')
      return {...base,name:'珠宝插槽',lines:['可镶嵌更小的星团珠宝或普通/深渊珠宝'],displayName:'珠宝插槽',displayLines:['可镶嵌更小的星团珠宝或普通/深渊珠宝']};
    if(node.kind==='small')
      return {...base,name:enchant?.name||'小天赋',lines:enchant?.lines||[],
        displayName:CLUSTER_ENCHANT_NAMES_ZH[enchant?.id]||'小天赋',
        displayLines:enchant?.description?[enchant.description]:[]};
    const def=node.kind==='keystone'?CLUSTER_KEYSTONES[node.notable]:CLUSTER_NOTABLES[node.notable];
    const displayName=node.kind==='keystone'
      ?CLUSTER_KEYSTONE_NAMES_ZH[node.notable]||node.notable
      :CLUSTER_NOTABLE_NAMES_ZH[node.notable]||node.notable;
    return {...base,name:node.notable,lines:def?.lines||[],displayName,
      displayLines:def?.description?[curseNamesZh(def.description)]:[],
      ...(def?.unsupported?.length?{unsupported:def.unsupported}:{})};
  });
}

let fallbackSeq=0;
export function rollJewel(rng,{kind='normal',level=1,rarity,id}={}){
  level=Math.max(1,Math.min(100,Math.floor(level)||1));
  if(kind==='cluster'){
    if(level>=68&&rng()<.02)return rollUniqueClusterJewel(rng,{level,id});
    return rollClusterJewel(rng,{level,rarity,id});
  }
  // Legendary tier inside the jewel drop roll (same 2% share as unique
  // cluster jewels): fixed unique jewels for normal/abyss kinds.
  if(!rarity&&rng()<.02)return rollUniqueJewel(rng,{kind,level,id});
  rarity=rarity||(rng()<.35?'rare':rng()<.8?'magic':'normal');
  const jewel={id:id||`jewel-${++fallbackSeq}-${Math.floor(rng()*1e9)}`,kind,level,rarity};
  const bases=BASES[kind];
  const [base,baseName]=bases[Math.floor(rng()*bases.length)];
  jewel.base=base;
  jewel.affixes=rollAffixes(rng,kind,level,rarity);
  jewel.name=jewelDisplayName(jewel);
  return jewel;
}
function jewelDisplayName(jewel){
  if(jewel.kind==='cluster')return jewel.name;
  const baseName=BASES[jewel.kind].find(([base])=>base===jewel.base)[1];
  const prefix=jewel.affixes.find(a=>a.side==='prefixes');
  const suffix=jewel.affixes.find(a=>a.side==='suffixes');
  const pre=prefix?modNameZh(modById.get(prefix.id).name):'';
  const suf=suffix?` · ${modNameZh(modById.get(suffix.id).name)}`:'';
  return `${pre}${baseName}${suf}`;
}

// ---------------------------------------------------------------------------
// Crafting (currency on a bag jewel; socketed jewels must be removed first)
// ---------------------------------------------------------------------------
const CRAFT_CURRENCIES=['transmute','alteration','augment','regal','alchemy',
  'chaos','exalt','annul','scour','divine','vaal'];
export function craftJewel(s,jewelId,currency,rng){
  const jewel=(s.jewelBag||[]).find(j=>j.id===jewelId);
  if(!jewel)return {ok:false,message:'找不到这颗珠宝。'};
  if(Object.values(s.jewels||{}).includes(jewelId)||jewelInAbyssSocket(s,jewelId))
    return {ok:false,message:'请先取下已镶嵌的珠宝再制作。'};
  if(!CRAFT_CURRENCIES.includes(currency))
    return {ok:false,message:'该通货不能用于珠宝。'};
  if(jewel.rarity==='unique')return {ok:false,message:'传奇珠宝不能制作。'};
  if(jewel.corrupted)return {ok:false,message:'已腐化的珠宝不能再制作。'};
  const cluster=jewel.kind==='cluster';
  const keystoneCluster=cluster&&jewel.enchant==='nothingness';
  const counts=rarity=>cluster?clusterCounts(rarity)
    :rarity==='rare'?[2,2]:rarity==='magic'?[1,1]:[0,0];
  const reroll=rarity=>{
    jewel.rarity=rarity;
    if(cluster){
      if(keystoneCluster){
        const names=Object.keys(CLUSTER_KEYSTONES);
        jewel.affixes=[{id:`keystone:${names[Math.floor(rng()*names.length)]}`,
          side:'prefixes',values:[]}];
      }else jewel.affixes=rollClusterAffixes(rng,jewel,counts(rarity));
    }else jewel.affixes=rollAffixes(rng,jewel.kind,jewel.level,rarity);
  };
  const addOne=()=>{
    const cap=jewel.rarity==='rare'?2:1;
    const sides=['prefixes','suffixes']
      .filter(side=>jewel.affixes.filter(a=>a.side===side).length<cap);
    if(!sides.length)return false;
    const side=sides[Math.floor(rng()*sides.length)];
    if(cluster){
      if(keystoneCluster)return false;
      const affix=rollClusterAffix(rng,jewel,jewel.affixes,side);
      if(!affix)return false;
      jewel.affixes.push(affix);
      return true;
    }
    const used=new Set(jewel.affixes.map(a=>modById.get(a.id).group));
    const options=pools[jewel.kind].filter(m=>
      m.side===side&&m.level<=jewel.level&&!used.has(m.group));
    if(!options.length)return false;
    const mod=pickWeighted(rng,options);
    jewel.affixes.push({id:mod.id,side,
      values:modDef(mod).ranges.map(bounds=>rollRange(bounds,rng))});
    return true;
  };
  switch(currency){
    case 'transmute':
      if(jewel.rarity!=='normal')return {ok:false,message:'蜕变石只能用于普通珠宝。'};
      reroll('magic');break;
    case 'alteration':
      if(jewel.rarity!=='magic')return {ok:false,message:'改造石只能重铸魔法珠宝。'};
      reroll('magic');break;
    case 'augment':
      if(jewel.rarity!=='magic')return {ok:false,message:'增幅石只能用于魔法珠宝。'};
      if(!addOne())return {ok:false,message:'这颗魔法珠宝没有可添加的词缀。'};
      break;
    case 'regal':
      if(jewel.rarity!=='magic')return {ok:false,message:'富豪石只能用于魔法珠宝。'};
      jewel.rarity='rare';
      if(!addOne())return {ok:false,message:'没有可添加的词缀。'};
      break;
    case 'alchemy':
      if(jewel.rarity!=='normal')return {ok:false,message:'点金石只能用于普通珠宝。'};
      reroll('rare');break;
    case 'chaos':
      if(jewel.rarity!=='rare')return {ok:false,message:'混沌石只能重铸稀有珠宝。'};
      reroll('rare');break;
    case 'exalt':
      if(jewel.rarity!=='rare')return {ok:false,message:'崇高石只能用于稀有珠宝。'};
      if(!addOne())return {ok:false,message:'这颗稀有珠宝词缀已满。'};
      break;
    case 'annul':{
      if(!jewel.affixes.length)return {ok:false,message:'这颗珠宝没有可移除的词缀。'};
      jewel.affixes.splice(Math.floor(rng()*jewel.affixes.length),1);
      break;
    }
    case 'scour':
      if(jewel.rarity==='normal')return {ok:false,message:'这颗珠宝已经是普通品质。'};
      jewel.rarity='normal';jewel.affixes=[];break;
    case 'divine':
      for(const affix of jewel.affixes){
        const def=cluster?clusterModById.get(affix.id)&&clusterModDef(clusterModById.get(affix.id))
          :modDef(modById.get(affix.id));
        if(def)affix.values=def.ranges.map(bounds=>rollRange(bounds,rng));
      }
      break;
    case 'vaal':{
      jewel.corrupted=true;
      const roll=rng();
      if(roll<1/3){
        const implicits=CLUSTER_MODS.filter(m=>m.type==='Corrupted');
        const mod=pickWeighted(rng,implicits,
          m=>m.weightVal[m.weightKey.indexOf('jewel')]||0);
        jewel.implicit={id:mod.id,side:'implicit',
          values:clusterModDef(mod).ranges.map(bounds=>rollRange(bounds,rng))};
      }else if(roll<2/3&&jewel.rarity!=='normal')reroll(jewel.rarity);
      break;
    }
  }
  jewel.name=jewelDisplayName(jewel);
  return {ok:true,message:`已制作：${jewelName(jewel)}`};
}
export function jewelName(jewel){
  if(jewel.kind!=='cluster')
    return jewel.rarity==='unique'?englishNameZh(jewel.name)
      :jewelDisplayName(jewel);
  if(jewel.rarity==='unique')return englishNameZh(jewel.name);
  const enchant=clusterEnchant(jewel);
  const enchantName=CLUSTER_ENCHANT_NAMES_ZH[enchant?.id]||enchant?.name||'';
  return `${CLUSTER_SIZE_NAMES[jewel.size]} · ${enchantName}`;
}
// Chinese cluster affix line: notable/keystone names from the display
// maps, grant lines rendered from the parsed effect labels (same
// labels normal jewel lines use), everything else through the shared
// line translator. Internal English lines stay settlement keys only.
// Display-only fallback for grant lines the effect parser does not
// settle (regeneration / herald speed); settlement is unchanged.
const CURSE_NAMES_ZH={Flammability:'易燃',Despair:'绝望',
  'Temporal Chains':'时空锁链',Conductivity:'导电',Enfeeble:'衰弱',
  Frostbite:'霜咬',Punishment:'惩罚',Vulnerability:'脆弱',
  'Elemental Weakness':'元素要害'};
const curseNamesZh=text=>Object.entries(CURSE_NAMES_ZH)
  .reduce((out,[en,zh])=>out.replaceAll(en,zh),text);
// Display-only fallback for grant lines the effect parser does not
function grantLineZh(text,values=[]){
  // Corrupted-implicit templates: substitute rolled values, then
  // translate the concrete line shape.
  let vi=0;
  const filled=text.replace(/\(-?[\d.]+--?[\d.]+\)/g,
    ()=>String(values[vi++]??''));
  const implicit=[
    [/^\+(\d+)% to Chaos Resistance$/,'混沌抗性 +$1%'],
    [/^(\d+)% reduced Character Size$/,'角色体积缩小 $1%'],
    [/^(\d+)% reduced (Chill|Freeze|Ignite|Shock) Duration on you$/,
      (m,kind)=>`自身${{Chill:'冰缓',Freeze:'冻结',Ignite:'点燃',Shock:'感电'}[kind]}持续时间降低 ${m[1]}%`],
    [/^(\d+)% increased Endurance, Frenzy and Power Charge Duration$/,
      '耐力球、狂怒球与暴击球持续时间提高 $1%'],
    [/^Adds 1 to (\d+) Chaos Damage to Attacks$/,'攻击附加 1–$1 混沌伤害'],
    [/^Hits have (\d+)% increased Critical Strike Chance against you$/,
      '击中你的暴击率提高 $1%'],
    [/^(\d+)% increased Damage while Dead$/,'死亡时伤害提高 $1%'],
    [/^(\d+)% increased Damage with Vaal Skills$/,'瓦尔技能伤害提高 $1%'],
    [/^1% increased Chaos Damage for each Corrupted Item Equipped$/,
      '每件已装备的腐化物品使混沌伤害提高 1%'],
    [/^1% increased total Recovery per second from (Life|Mana) Leech for each Corrupted Item Equipped$/,
      (m,pool)=>`每件已装备的腐化物品使${pool==='Life'?'生命':'魔力'}偷取每秒总回复提高 1%`],
    [/^(\d+)% increased Effect of Non-Damaging Ailments$/,'非伤害型异常状态效果提高 $1%'],
    [/^(\d+)% increased Area of Effect$/,'作用范围提高 $1%'],
    [/^(\d+)% increased Global Critical Strike Chance$/,'全域暴击率提高 $1%'],
    [/^(\d+)% increased Damage$/,'伤害提高 $1%'],
    [/^Minions deal (\d+)% increased Damage$/,'召唤物伤害提高 $1%'],
    [/^2% increased Reservation Efficiency of Skills$/,'技能保留效率提高 2%'],
    [/^Damage Penetrates 1% (Fire|Cold|Lightning|Elemental) Resistances?$/,
      (m,el)=>`伤害穿透 1% ${{Fire:'火焰',Cold:'冰霜',Lightning:'闪电',Elemental:'元素'}[el]}抗性`],
    [/^Hits have (\d+)% chance to ignore Enemy Physical Damage Reduction$/,
      '击中有 $1% 几率无视敌人物理伤害减免'],
    [/^(\d+)% chance to Avoid being (Ignited|Chilled|Frozen|Shocked|Poisoned|Stunned)$/,
      (m,kind)=>`$1% 几率避免被${{Ignited:'点燃',Chilled:'冰缓',Frozen:'冻结',Shocked:'感电',Poisoned:'中毒',Stunned:'眩晕'}[kind]}`],
    [/^(\d+)% chance to Avoid Bleeding$/,'$1% 几率避免流血'],
    [/^(\d+)% reduced (Ignite|Poison|Bleed) Duration on you$/,
      (m,kind)=>`自身${{Ignite:'点燃',Poison:'中毒',Bleed:'流血'}[kind]}持续时间降低 ${m[1]}%`],
    [/^(\d+)% reduced Effect of (Chill|Shock) on you$/,
      (m,kind)=>`自身受到的${kind==='Chill'?'冰缓':'感电'}效果降低 ${m[1]}%`],
    [/^(\d+)% reduced Effect of Curses on you$/,'自身受到的诅咒效果降低 $1%'],
  ];
  for(const [pattern,replacement] of implicit){
    const match=filled.match(pattern);
    if(match)return typeof replacement==='function'
      ?replacement(match,match[2]??match[1])
      :filled.replace(pattern,replacement);
  }
  const regen=text.match(/^Regenerate ([\d.]+)% of Life per Second$/);
  if(regen)return `每秒回复 ${regen[1]}% 生命`;
  const minionRegen=text.match(/^Minions Regenerate ([\d.]+)% of Life per Second$/);
  if(minionRegen)return `召唤物每秒回复 ${minionRegen[1]}% 生命`;
  const herald=text.match(
    /^(Minions have )?(\d+)% increased Attack and Cast Speed while (?:you are )?affected by a Herald$/);
  if(herald)return `${herald[1]?'召唤物':''}受捷影响时攻击与施法速度提高 ${herald[2]}%`;
  return null;
}
function affixLineText(affix){
  const mod=clusterModById.get(affix.id);
  if(!mod)return '未知词缀';
  const def=clusterModDef(mod);
  return mod.lines.map((text,index)=>{
    const notable=text.match(/^1 Added Passive Skill is (.+)$/)?.[1];
    if(notable)return `1 个增加的天赋为 ${CLUSTER_NOTABLE_NAMES_ZH[notable]||notable}`;
    const increased=text.match(
      /^Added Small Passive Skills have (\d+)% increased Effect$/);
    if(increased)return `增加的小天赋效果提高 ${increased[1]}%`;
    const inner=text.match(/^Added Small Passive Skills also grant: (.+)$/)?.[1];
    const effect=def.effects[index];
    if(inner&&effect?.stats){
      const value=affix.values[effect.offset];
      const shown=effect.pair
        ?`${value}–${affix.values[effect.offset+1]}`
        :`${value>=0?'+':''}${value}${effect.scale===100?'%':''}`;
      return `增加的小天赋还给予：${effect.label} ${shown}`;
    }
    const body=inner||text;
    return (inner?'增加的小天赋还给予：':'')
      +(translatedLineText(body,affix.values)
        ||grantLineZh(body,affix.values)||body);
  }).join('；');
}
// Line kinds drive original colours in the UI: cluster enchants light
// blue, explicit/unique/corrupted-implicit blue, corrupted status red.
export function jewelLineDetails(jewel){
  const line=(text,kind)=>({text,kind});
  if(jewel.kind==='cluster'){
    const enchant=clusterEnchant(jewel);
    const lines=[line(`增加 ${jewel.nodes} 个天赋点`,'enchant')];
    if(jewel.enchant==='nothingness')
      lines.push(line(jewel.unique==='voices'
        ?`增加 ${jewel.smallNothing} 个不给予任何效果的小天赋`
        :'增加的小天赋不给予任何效果','enchant'));
    else lines.push(line(`增加的小天赋给予：${enchant?.description||''}`,'enchant'));
    if(jewel.sockets)
      lines.push(line(jewel.sockets===1?'增加的天赋中有 1 个珠宝插槽'
        :`增加的天赋中有 ${jewel.sockets} 个珠宝插槽`,'enchant'));
    for(const affix of jewel.affixes||[]){
      if(affix.id.startsWith('keystone:'))
        lines.push(line(`1 个增加的天赋为基石 ${CLUSTER_KEYSTONE_NAMES_ZH[affix.id.slice(9)]||affix.id.slice(9)}`,'explicit'));
      else if(affix.id.startsWith('notable:'))
        lines.push(line(`1 个增加的天赋为 ${CLUSTER_NOTABLE_NAMES_ZH[affix.id.slice(8)]||affix.id.slice(8)}`,'explicit'));
      else lines.push(line(affixLineText(affix),'explicit'));
    }
    if(jewel.implicit)lines.push(line(`腐化隐式：${affixLineText(jewel.implicit)}`,'implicit'));
    if(jewel.corrupted)lines.push(line('已腐化','corrupted'));
    return lines;
  }
  if(jewel.rarity==='unique'){
    const lines=uniqueJewelDisplayLines(jewel).map(text=>line(text,'unique'));
    if(jewel.implicit)lines.push(line(`腐化隐式：${affixLineText(jewel.implicit)}`,'implicit'));
    if(jewel.corrupted)lines.push(line('已腐化','corrupted'));
    return lines;
  }
  const lines=jewel.affixes.map(affix=>{
    const def=jewelModDef(affix.id);
    return line(def.effects.map(effect=>{
      if(!effect.stats)return affix.id;
      const value=affix.values[effect.offset];
      return `${effect.label} ${value>=0?'+':''}${value}${effect.scale===100?'%':''}`;
    }).join(' · '),'explicit');
  });
  if(jewel.implicit)lines.push(line(`腐化隐式：${affixLineText(jewel.implicit)}`,'implicit'));
  if(jewel.corrupted)lines.push(line('已腐化','corrupted'));
  return lines;
}
export function jewelLines(jewel){
  return jewelLineDetails(jewel).map(line=>line.text);
}

// ---------------------------------------------------------------------------
// Socketing (tree sockets + nested cluster sockets) and stat settlement
// ---------------------------------------------------------------------------
export const clusterSpent=s=>Object.values(s.clusterAlloc||{})
  .reduce((n,list)=>n+list.length,0);
// Is the socket at `key` reachable: tree socket allocated, and every
// ancestor cluster socket node allocated.
export function jewelSocketUnlocked(s,key){
  const [branch,...rest]=key.split('/');
  if(!socketUnlocked(s,branch))return false;
  let parent=branch;
  for(const part of rest){
    const jewel=(s.jewelBag||[]).find(j=>j.id===s.jewels?.[parent]);
    if(!jewel||jewel.kind!=='cluster')return false;
    if(!(s.clusterAlloc?.[parent]||[]).includes(Number(part)))return false;
    parent=`${parent}/${part}`;
  }
  return true;
}
function socketSizeLimit(s,key){
  const parts=key.split('/');
  if(parts.length===1)return null; // tree socket: any jewel
  const parent=parts.slice(0,-1).join('/');
  const jewel=(s.jewelBag||[]).find(j=>j.id===s.jewels?.[parent]);
  return jewel?.size||null;
}
function fitsSocket(jewel,limit){
  if(!limit||jewel.kind!=='cluster')return true;
  if(limit==='large')return jewel.size!=='large';
  if(limit==='medium')return jewel.size==='small';
  return false;
}
function clearSocketTree(s,key){
  if(s.jewels)delete s.jewels[key];
  if(s.clusterAlloc)delete s.clusterAlloc[key];
  const prefix=`${key}/`;
  for(const existing of Object.keys(s.jewels||{}))
    if(existing.startsWith(prefix))delete s.jewels[existing];
  for(const existing of Object.keys(s.clusterAlloc||{}))
    if(existing.startsWith(prefix))delete s.clusterAlloc[existing];
}
export function setJewel(s,branch,id){
  if(!jewelSocketUnlocked(s,branch))
    return {ok:false,message:'先点亮此珠宝插槽（天赋插槽或星团插槽节点）。'};
  s.jewels??={};
  const old=s.jewels[branch];
  // Removing/replacing a Thread of Hope / Intuitive Leap must not strand
  // passives allocated through its ring.
  const strandsLeapNodes=nextId=>{
    if(!old||old===nextId)return false;
    const jewels={...s.jewels};
    if(nextId)jewels[branch]=nextId;else delete jewels[branch];
    return connectedWithLeap(s,s.allocated)
      &&!connectedWithLeap({...s,jewels},s.allocated);
  };
  if(id===null){
    if(!old)return {ok:false,message:'该插槽没有珠宝。'};
    if(strandsLeapNodes(null))
      return {ok:false,message:'取下这颗珠宝会使靠其半径点亮的天赋断开，请先返还那些天赋。'};
    clearSocketTree(s,branch);
    return {ok:true,message:'已取下珠宝（含嵌套珠宝），放回珠宝仓库。'};
  }
  const jewel=(s.jewelBag||[]).find(j=>j.id===id);
  if(!jewel)return {ok:false,message:'珠宝仓库中没有这颗珠宝。'};
  if(old===id)return {ok:false,message:'这颗珠宝已镶在这里。'};
  if(Object.values(s.jewels).includes(id))
    return {ok:false,message:'请先从其他插槽取下这颗珠宝。'};
  if(jewelInAbyssSocket(s,id))
    return {ok:false,message:'请先从装备的深渊插槽卸下这颗珠宝。'};
  if(jewel.kind==='cluster'&&!clusterSocketAllowed(branch))
    return {ok:false,message:CLUSTER_SOCKET_MESSAGE};
  if(!fitsSocket(jewel,socketSizeLimit(s,branch)))
    return {ok:false,message:'星团插槽只能镶嵌更小的星团珠宝或普通/深渊珠宝。'};
  const uniqueError=uniqueJewelSocketError(s,jewel,old);
  if(uniqueError)return {ok:false,message:uniqueError};
  if(strandsLeapNodes(id))
    return {ok:false,message:'换下这颗珠宝会使靠其半径点亮的天赋断开，请先返还那些天赋。'};
  clearSocketTree(s,branch);
  s.jewels={...s.jewels,[branch]:id};
  return {ok:true,message:`已镶嵌${jewelName(jewel)}`};
}
function connectedToEntrance(nodes,allocated){
  const byIndex=new Map(nodes.map(n=>[n.index,n]));
  const seen=new Set();
  const queue=allocated.has(0)?[0]:[];
  while(queue.length){
    const index=queue.pop();
    if(seen.has(index))continue;
    seen.add(index);
    for(const link of byIndex.get(index)?.links||[])
      if(allocated.has(link)&&!seen.has(link))queue.push(link);
  }
  return seen;
}
// Allocate/refund one cluster node. Allocation must connect to the ring
// entrance (index 0) through allocated nodes; refund must not disconnect
// the remaining allocated nodes (or a socketed nested jewel).
export function toggleClusterNode(s,branch,index,freePoints=0){
  const jewel=(s.jewelBag||[]).find(j=>j.id===s.jewels?.[branch]);
  if(!jewel||jewel.kind!=='cluster'||!jewelSocketUnlocked(s,branch))
    return {ok:false,message:'该插槽没有已镶嵌的星团珠宝。'};
  const nodes=clusterNodeList(jewel);
  const node=nodes.find(n=>n.index===index);
  if(!node)return {ok:false,message:'星团节点无效。'};
  s.clusterAlloc??={};
  const allocated=new Set(s.clusterAlloc[branch]||[]);
  if(allocated.has(index)){
    const rest=new Set(allocated);
    rest.delete(index);
    if(rest.size&&connectedToEntrance(nodes,rest).size!==rest.size)
      return {ok:false,message:'返还该节点会断开其他星团节点。'};
    if(node.kind==='socket')clearSocketTree(s,`${branch}/${index}`);
    s.clusterAlloc[branch]=[...rest].sort((a,b)=>a-b);
    return {ok:true,message:`已返还星团节点：${node.name}。`};
  }
  const reachable=index===0||node.links.some(link=>allocated.has(link));
  if(!reachable)return {ok:false,message:'请先点亮相邻的星团节点。'};
  if(freePoints<1)return {ok:false,message:'天赋点不足。'};
  allocated.add(index);
  s.clusterAlloc[branch]=[...allocated].sort((a,b)=>a-b);
  return {ok:true,message:`已点亮星团节点：${node.name}。`};
}
export function pruneJewels(s){
  const bag=new Map((s.jewelBag||[]).map(j=>[j.id,j]));
  for(const key of Object.keys(s.jewels||{}))
    if(!jewelSocketUnlocked(s,key)
      ||bag.get(s.jewels[key])?.kind==='cluster'&&!clusterSocketAllowed(key))
      clearSocketTree(s,key);
  for(const key of Object.keys(s.clusterAlloc||{}))
    if(!s.jewels?.[key])delete s.clusterAlloc[key];
}
function affixStats(affix,stats,scale=1){
  const def=jewelModDef(affix.id);
  if(!def)return;
  for(const effect of def.effects){
    if(!effect.stats)continue;
    effect.stats.forEach((key,index)=>{
      const value=(effect.constant??affix.values[effect.offset+(effect.pair?index:0)]/effect.scale);
      mergeStatValue(stats,key,value*scale);
    });
  }
}
function implicitStats(jewel,stats,scale=1){
  if(!jewel.implicit)return;
  const mod=clusterModById.get(jewel.implicit.id);
  if(!mod)return;
  const ranges=[];
  mod.lines.forEach(line=>{
    const effect=parseJewelLine(line,mod.group,ranges);
    if(!effect.stats)return;
    effect.stats.forEach((key,index)=>{
      const value=jewel.implicit.values[effect.offset+(effect.pair?index:0)]/effect.scale;
      mergeStatValue(stats,key,value*scale);
    });
  });
}
function mergeInto(stats,extra,scale=1){mergeStatValues(stats,extra,scale);}
// ---------------------------------------------------------------------------
// Abyssal sockets in equipped gear. Jewel affixes settle through the same
// affixStats channel as tree jewels, scaled by the item's increased-effect
// lines (Darkness Enthroned, plus the generic socketed-eye effect mods).
// The conditional unique lines are evaluated here against the real
// socketed/affecting jewels; unique-effects.mjs returns {cut:true} for
// them so the text channel never double-counts. Combat-only parts
// (triggers, charge gain/loss) are flagged here and consumed by the
// engine hooks in advanceGame/killEnemy.
// ---------------------------------------------------------------------------
const EYE_EFFECT_MODS={
  MagicMurderousJewelEffect:['magic','murderous'],
  MagicSearchingJewelEffect:['magic','searching'],
  MagicHypnoticJewelEffect:['magic','hypnotic'],
  MagicGhastlyJewelEffect:['magic','ghastly'],
  RareMurderousJewelEffect:['rare','murderous'],
  RareSearchingJewelEffect:['rare','searching'],
  RareHypnoticJewelEffect:['rare','hypnotic'],
  RareGhastlyJewelEffect:['rare','ghastly'],
};
function abyssJewelEffectScale(item,jewel){
  let scale=1;
  const darkness=uniqueLineValue(item,/increased Effect of Socketed Abyss Jewels/);
  if(darkness)scale+=darkness/100;
  for(const affix of [...(item.prefixes||[]),...(item.suffixes||[])]){
    const spec=EYE_EFFECT_MODS[affix.id];
    if(spec&&jewel.rarity===spec[0]&&jewel.base===spec[1])
      scale+=(affix.values?.[0]||0)/100;
  }
  return scale;
}
const addStat=(stats,key,value)=>{if(value)mergeStatValue(stats,key,value);};
function abyssEquipmentStats(s,skill,stats,treeJewelIds,env){
  const items=equippedAbyssItems(s);
  if(!items.length)return;
  const affecting=affectingAbyssJewels(s,treeJewelIds);
  const isAttack=skill?.tags?.includes('攻击');
  let spiritCap=0;
  for(const item of items){
    const socketed=socketedAbyssJewels(s,item).filter(Boolean);
    const eyeCount=base=>socketed.filter(jewel=>jewel.base===base).length;
    for(const jewel of socketed){
      const scale=abyssJewelEffectScale(item,jewel);
      implicitStats(jewel,stats,scale);
      if(jewel.rarity==='unique')uniqueJewelStatsInto(stats,jewel,env,scale);
      else for(const affix of jewel.affixes)affixStats(affix,stats,scale);
    }
    // Subsume the Source: retained modifiers scaled by explicit magnitudes.
    if(item.subsumedModifiers?.some(Boolean)){
      const magnitude=1+(uniqueLineValue(item,
        /increased Explicit Modifier magnitudes/)||0)/100;
      for(const affix of item.subsumedModifiers)
        if(affix)affixStats(affix,stats,magnitude);
    }
    // Lightpoacher / Hale Negator: spirit charge cap and sources.
    if(hasUniqueLine(item,/Maximum Spirit Charges per Abyss Jewel affecting you/))
      spiritCap+=affecting.length;
    if(hasUniqueLine(item,/Trigger Level 20 Spirit Burst/)){
      stats.spiritBurstTrigger=1;
      const charges=Math.min(s.spiritCharges?.count||0,spiritCap||Infinity);
      // Gain 5% of Physical Damage as Extra Damage of each Element per
      // Spirit Charge (current charges, capped by the cap computed so far;
      // the helmet is the only cap source that can coexist with itself).
      for(const key of ['extraPhysFire','extraPhysCold','extraPhysLightning'])
        addStat(stats,key,.05*charges);
    }
    if(hasUniqueLine(item,/^Gain a Spirit Charge on Kill$/))
      stats.spiritChargeOnKill=1;
    if(hasUniqueLine(item,/^Gain a Spirit Charge every second$/))
      stats.spiritChargePerSecond=1;
    if(hasUniqueLine(item,/lose all Spirit Charges when taking a Savage Hit/)){
      stats.loseSpiritChargesOnSavageHit=1;
      stats.spiritChargeLoseLifeRecoverPct=
        (uniqueLineValue(item,/Recover \(2-3\)% of Life when you lose a Spirit Charge/)||0)/100;
      stats.spiritChargeLoseEsRecoverPct=
        (uniqueLineValue(item,/Recover \(2-3\)% of Energy Shield when you lose a Spirit Charge/)||0)/100;
    }
    // Tombfist: attack-hit intimidate/maim with the matching eye socketed.
    if(isAttack&&hasUniqueLine(item,/Murderous Eye Jewel Socketed, Intimidate/)
      &&eyeCount('murderous'))stats.intimidateChance=Math.max(stats.intimidateChance||0,1);
    if(isAttack&&hasUniqueLine(item,/Searching Eye Jewel Socketed, Maim/)
      &&eyeCount('searching'))stats.maimChance=Math.max(stats.maimChance||0,1);
    // Command of the Pit.
    if(hasUniqueLine(item,/Hypnotic Eye Jewel Socketed, gain Arcane Surge/)
      &&eyeCount('hypnotic'))stats.arcaneSurgeOnSpellHit=1;
    if(hasUniqueLine(item,/Ghastly Eye Jewel Socketed, Minions have 25% chance to gain Unholy Might/)
      &&eyeCount('ghastly'))stats.minionUnholyMightOnSpellHitChance=.25;
    // Bubonic Trail: rarity of any affecting abyss jewel.
    if(hasUniqueLine(item,/Triggers Level 20 Death Walk/)){
      stats.deathWalk=1;
      if(affecting.some(jewel=>jewel.rarity==='rare'))
        addStat(stats,'elementalAilmentDurationTakenPct',
          -(uniqueLineValue(item,/reduced Duration of Elemental Ailments on You/)||0)/100);
      if(affecting.some(jewel=>jewel.rarity==='magic'))
        addStat(stats,'movementSpeed',
          (uniqueLineValue(item,/increased Movement Speed while affected by a Magic Abyss Jewel/)||0)/100);
      if(affecting.some(jewel=>jewel.rarity==='unique'))
        addStat(stats,'manaReservationEfficiency',
          (uniqueLineValue(item,/increased Reservation Efficiency of Skills while affected by a Unique Abyss Jewel/)||0)/100);
    }
    // Shroud of the Lightless: per affecting abyss jewel.
    if(hasUniqueLine(item,/Trigger Level 20 Shade Form/)){
      stats.shadeFormTrigger=1;
      addStat(stats,'hpPct',.03*affecting.length);
      addStat(stats,'manaPct',.03*affecting.length);
      addStat(stats,'elementalPenetration',.04*affecting.length);
    }
    // Spinesnatch: per socketed eye jewel in this item.
    if(hasUniqueLine(item,/per socketed Murderous Eye Jewel/)){
      addStat(stats,'physicalPct',
        (uniqueLineValue(item,/increased Physical Damage per socketed Murderous/)||0)/100*eyeCount('murderous'));
      addStat(stats,'attackSpeed',
        (uniqueLineValue(item,/increased Attack Speed per socketed Searching/)||0)/100*eyeCount('searching'));
      addStat(stats,'critChancePct',
        (uniqueLineValue(item,/increased Critical Strike Chance per socketed Hypnotic/)||0)/100*eyeCount('hypnotic'));
      addStat(stats,'minionImpaleChance',
        (uniqueLineValue(item,/chance to Impale on Attack Hit per socketed Ghastly/)||0)/100*eyeCount('ghastly'));
    }
    // Wraithlord.
    if(hasUniqueLine(item,/maximum number of Raised Spectres per Socketed Ghastly/)){
      addStat(stats,'minionSpectreLimit',eyeCount('ghastly'));
      stats.nonSpectreMinionsForbidden=1;
    }
  }
  if(spiritCap)stats.spiritChargeCap=(stats.spiritChargeCap||0)+spiritCap;
  if(s.spiritCharges?.count)
    stats.spiritCharges=Math.min(s.spiritCharges.count,spiritCap);
}
export function jewelStats(s,skill,baseStats){
  const stats={};
  const bag=new Map((s.jewelBag||[]).map(j=>[j.id,j]));
  const treeJewelIds=[];
  const treeEntries=[];
  for(const [key,id] of Object.entries(s.jewels||{})){
    if(!jewelSocketUnlocked(s,key))continue;
    const jewel=bag.get(id);
    if(!jewel)continue;
    if(jewel.kind==='cluster'&&!clusterSocketAllowed(key))continue;
    treeJewelIds.push(id);
    treeEntries.push({key,jewel});
  }
  const env=createUniqueJewelEnv(s,skill,baseStats,{
    treeJewels:treeEntries,
    affectingAbyss:affectingAbyssJewels(s,treeJewelIds),
  });
  const adornedScale=1+adornedEffectPct(treeEntries);
  for(const {key,jewel} of treeEntries){
    // The Adorned amplifies corrupted magic jewels in tree sockets.
    const scale=jewel.corrupted&&jewel.rarity==='magic'&&jewel.kind!=='cluster'
      ?adornedScale:1;
    implicitStats(jewel,stats,scale);
    if(jewel.kind!=='cluster'){
      if(jewel.rarity==='unique'){
        env.socketNodeId=sockets.get(key.split('/')[0])?.nodeId;
        env.socketBranch=key;
        uniqueJewelStatsInto(stats,jewel,env);
      }else for(const affix of jewel.affixes)affixStats(affix,stats,scale);
      continue;
    }
    const enchant=clusterEnchant(jewel);
    const effectScale=1+clusterEffectPct(jewel);
    const alsoGrant=(jewel.affixes||[])
      .filter(a=>clusterModById.get(a.id)?.lines[0]?.startsWith('Added Small Passive Skills also grant:'));
    for(const index of s.clusterAlloc?.[key]||[]){
      const node=clusterNodeList(jewel).find(n=>n.index===index);
      if(!node)continue;
      if(node.kind==='small'){
        if(enchant)mergeInto(stats,passiveStats(enchant,s,skill,baseStats),effectScale);
        for(const affix of alsoGrant){
          const def=clusterModDef(clusterModById.get(affix.id));
          for(const effect of def.effects){
            if(!effect.stats)continue;
            if(effect.tags&&!effect.tags.every(tag=>skill?.tags?.includes(tag)))continue;
            if(effect.anyTags&&!effect.anyTags.some(tag=>skill?.tags?.includes(tag)))continue;
            effect.stats.forEach((statKey,i)=>{
              const value=affix.values[effect.offset+(effect.pair?i:0)]/effect.scale;
              mergeStatValue(stats,statKey,value*effectScale);
            });
          }
        }
      }else if(node.kind==='notable'||node.kind==='keystone'){
        const rawDef=node.kind==='keystone'
          ?CLUSTER_KEYSTONES[node.name]:CLUSTER_NOTABLES[node.name];
        // Lines the data generation left unsupported but that now have
        // an engine channel (Master of Command banner effect/area)
        // map through the same passive-line rules as tree nodes.
        const def=rawDef?applyPassiveLineEffects(rawDef):null;
        if(def)mergeInto(stats,passiveStats(def,s,skill,baseStats));
        if(node.kind==='keystone')stats[`clusterKeystone:${node.name}`]=1;
      }
    }
  }
  forbiddenPairStats(s,treeEntries.map(e=>e.jewel),stats);
  env.socketNodeId=null;
  env.socketBranch=null;
  abyssEquipmentStats(s,skill,stats,treeJewelIds,env);
  return stats;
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
function validClusterAffix(jewel,affix,used){
  if(affix?.id?.startsWith('keystone:'))
    return jewel.enchant==='nothingness'
      &&!!CLUSTER_KEYSTONES[affix.id.slice(9)]&&Array.isArray(affix.values);
  if(affix?.id?.startsWith('notable:'))
    return jewel.unique==='megalomaniac'
      &&!!CLUSTER_NOTABLES[affix.id.slice(8)]&&Array.isArray(affix.values);
  const mod=clusterModById.get(affix?.id);
  if(!mod||mod.type==='Corrupted'||used.has(mod.group))return false;
  const side=mod.type==='Prefix'?'prefixes':'suffixes';
  if(affix.side!==side||mod.level>jewel.level)return false;
  const def=clusterModDef(mod);
  if(!Array.isArray(affix.values)||affix.values.length!==def.ranges.length)return false;
  used.add(mod.group);
  return affix.values.every((value,i)=>{
    const {min,max}=def.ranges[i];
    return Number.isFinite(value)&&value>=min&&value<=max;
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
      const maxSockets=jewel.unique==='voices'?3:jewel.size==='large'?2:jewel.size==='medium'?1:0;
      if(!spec||!Number.isInteger(jewel.nodes)
        ||jewel.nodes<(jewel.unique==='voices'?4:spec.minNodes)||jewel.nodes>(jewel.unique==='voices'?10:spec.maxNodes)
        ||!Number.isInteger(jewel.sockets)||jewel.sockets<0||jewel.sockets>maxSockets
        ||!(jewel.enchant==='nothingness'
          ||spec.enchants.some(e=>e.id===jewel.enchant))
        ||!['normal','magic','rare','unique'].includes(jewel.rarity)
        ||!Array.isArray(jewel.affixes))
        throw Error('星团珠宝数据无效。');
      const used=new Set();
      const prefixes=jewel.affixes.filter(a=>a.side==='prefixes').length;
      const suffixes=jewel.affixes.filter(a=>a.side==='suffixes').length;
      const cap=jewel.rarity==='rare'?2:jewel.rarity==='magic'?1:0;
      if(jewel.rarity!=='unique'&&(prefixes>cap||suffixes>cap))
        throw Error('星团珠宝词缀无效。');
      if(jewel.affixes.some(a=>!validClusterAffix(jewel,a,used)))
        throw Error('星团珠宝词缀无效。');
      if(clusterNodeList(jewel).length!==jewel.nodes)
        throw Error('星团珠宝节点无效。');
      if(jewel.rarity==='unique'&&jewel.unique!==undefined
        &&!['voices','megalomaniac',
          ...UNIQUE_CLUSTER_KEYSTONES.map(([id])=>id)].includes(jewel.unique))
        throw Error('传奇星团珠宝数据无效。');
    }else if(jewel.rarity==='unique'){
      if(!Array.isArray(jewel.affixes)||jewel.affixes.length||!validUniqueJewel(jewel))
        throw Error('传奇珠宝数据无效。');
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
    if(jewel.implicit!==undefined){
      const mod=clusterModById.get(jewel.implicit?.id);
      if(!mod||mod.type!=='Corrupted'||!Array.isArray(jewel.implicit.values))
        throw Error('珠宝腐化隐式无效。');
    }
  }
  if(s.jewels!==undefined){
    if(!s.jewels||typeof s.jewels!=='object'||Array.isArray(s.jewels))throw Error('珠宝数据无效。');
    const used=new Set();
    for(const [key,id] of Object.entries(s.jewels)){
      const jewel=bag.get(id);
      if(jewel?.kind==='cluster'&&!clusterSocketAllowed(key))
        throw Error(CLUSTER_SOCKET_MESSAGE);
      if(!jewel||used.has(id)||!jewelSocketUnlocked(s,key)
        ||!fitsSocket(jewel,socketSizeLimit(s,key)))
        throw Error('珠宝重复、不存在或插槽尚未解锁。');
      used.add(id);
    }
  }
  if(s.clusterAlloc!==undefined){
    if(!s.clusterAlloc||typeof s.clusterAlloc!=='object'||Array.isArray(s.clusterAlloc))throw Error('星团天赋数据无效。');
    for(const [key,list] of Object.entries(s.clusterAlloc)){
      const jewel=bag.get(s.jewels?.[key]);
      if(!jewel||jewel.kind!=='cluster'||!Array.isArray(list))
        throw Error('星团天赋数据无效。');
      const nodes=clusterNodeList(jewel);
      const allocated=new Set(list);
      if(allocated.size!==list.length
        ||list.some(index=>!nodes.some(n=>n.index===index))
        ||(list.length&&connectedToEntrance(nodes,allocated).size!==list.length))
        throw Error('星团天赋数据无效。');
    }
  }
  validateAbyssSockets(s,bag);
  validateAbyssState(s);
  for(const jewel of bag.values()){
    if(jewel.rarity!=='unique'||!jewel.unique)continue;
    const def=uniqueJewelDef(jewel.unique);
    if(def?.limit&&socketedUniqueJewelCount(s,def)>def.limit)
      throw Error('传奇珠宝超过镶嵌限制。');
  }
  for(const item of [...Object.values(s.equipment||{}),
    ...(s.inventory||[]),...(s.stash||[])].filter(Boolean)){
    for(const affix of item.subsumedModifiers||[])
      if(affix&&!validAffix('abyss',affix,new Set()))
        throw Error('被吞噬的深渊词缀无效。');
  }
}
