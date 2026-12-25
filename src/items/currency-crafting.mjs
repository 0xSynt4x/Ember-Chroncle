import {grantCorruption,grantWhiteSockets} from './corruption.mjs';
import {applyElevation,elevateOffer} from './elevate.mjs';
import {conflictEldritch, eldritchRank, rollEldritch, validateEldritch} from './pob-eldritch.mjs';
import {affixes,usedAffixGroups} from './source-mods.mjs';
import {affixesHaveGroupConflict} from './affix-groups.mjs';
import {random,generateMap,storeMap} from '../core/systems.mjs';
import {baseDefinition,rollBase,applyBase} from './item-bases.mjs';
import {stepPobMod,pobSpecialModsForItem,rollPobMod,transferPobRoll,isPobRestrictionAffix} from './pob-mods.mjs';
import {pobUniquesFor,pobUniquesForSlot,applyPobUnique,validatePobUnique} from './pob-uniques.mjs';
import {resizeSocketLayout} from './socket-layout.mjs';
import {validateSockets} from './sockets.mjs';

const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const choose=(s,list)=>list[Math.floor(random(s)*list.length)];
const influences=['crusader','redeemer','hunter','warlord','shaper','elder'];
export function itemMetadata(item){
  item.corrupted??=false;item.mirrored??=false;item.influences??=[];item.eldritch??={};item.defenseRoll??=1;item.enchant??=0;item.insured??=false;
  return item;
}
function makeUnique(s,item,changeBase=false){
  const options=changeBase?pobUniquesForSlot(item.slot,item.level,item.weaponType):pobUniquesFor(item.baseId,item.level);
  if(!options.length)return false;
  const def=choose(s,options);
  if(def.baseId!==item.baseId){
    if(item.sockets!==undefined)validateSockets(item);
    applyBase(item,baseDefinition(def),()=>random(s));
    const limit=baseDefinition(def).socketLimit;
    if(item.sockets?.colors.length>limit){
      resizeSocketLayout(item,limit);
      if(limit===0)delete item.sockets;
    }
  }
  item.influences=[];
  item.eldritch={};
  applyPobUnique(item,def,()=>random(s));
  return true;
}
function artisanOptions(item,id){
  const fixed=affixes(item).filter(a=>a.fractured);
  return pobSpecialModsForItem(item,id,undefined,usedAffixGroups(fixed));
}
function artisanReplacements(item,id){
  const all=affixes(item);
  return all.filter(a=>!a.fractured).flatMap(affix=>{
    const side=item.prefixes.includes(affix)?'prefixes':'suffixes';
    const used=usedAffixGroups(all.filter(a=>a!==affix));
    const mods=pobSpecialModsForItem(item,id,side,used);
    return mods.length?[{affix,side,used,mods}]:[];
  });
}
function changeTier(s,item,a,direction){
  const next=stepPobMod(item,a,direction,()=>random(s));
  if(!next)return;
  Object.assign(a,next);
  if(!next.elevated)delete a.elevated;
}
export function extraCraftError(s,item,id,isMap,donorId){
  if(isMap)return null;
  if(['vaal','tainted-mythic'].includes(id)&&(item.insured||item.protected))return '受保护或有保险的装备不可冒险加工。';
  if(id==='chance'&&item.rarity!=='normal')return '需要普通装备。';
  if(id==='ancient'&&item.rarity!=='unique')return '远古石需要传奇装备。';
  if(id==='ancient'&&!pobUniquesForSlot(item.slot,item.level,item.weaponType).length)return '此部位与物等没有可重铸的常规传奇。';
  if(id==='tainted-mythic'&&!pobUniquesFor(item.baseId,item.level).length)return '此基底与物等没有可用传奇。';
  if(id==='mirror'&&(item.rarity!=='rare'||item.corrupted||item.mirrored))return '魔镜需要非腐化、非镜像稀有装备。';
  if(id==='mirror'&&s.inventory.length>=80)return '行囊已满，无法接收镜像副本。';
  if(id.startsWith('tainted-')&&!item.corrupted)return '污秽通货需要腐化装备。';
  if(['tainted-chaos','tainted-exalt','tainted-teardrop','tainted-mythic'].includes(id)&&item.rarity==='unique')return '传奇装备不能进行此加工。';
  if(['tainted-exalt','tainted-teardrop'].includes(id)&&item.rarity!=='rare')return '需要腐化稀有装备。';
  if(['sacred','tainted-armourer'].includes(id)&&!['armor','evasionRating','energyShield'].some(key=>item.base[key]>0))return '需要具有基底防御的部位。';
  if(['tempering','tainted-whetstone'].includes(id)&&item.slot!=='weapon')return '需要武器。';
  if(id==='tailoring'&&item.slot!=='body')return '需要胸甲。';
  if(['fracture','veiled','crusader','redeemer','hunter','warlord','awakener','dominance','eldritch-chaos','eldritch-exalt','eldritch-annul','lock'].includes(id)&&item.rarity!=='rare')return '需要稀有装备。';
  if(id==='fracture'&&(affixes(item).length<4||affixes(item).some(a=>a.fractured)||item.influences.length||Object.keys(item.eldritch).length))return '需要四条以上词缀，且没有分裂、势力或异能。';
  if(['crusader','redeemer','hunter','warlord'].includes(id)&&(item.influences.length||Object.keys(item.eldritch).length||affixes(item).some(a=>a.fractured)||affixes(item).length>=6))return '需要无势力、无异能、无分裂且有空位的稀有装备。';
  if(id==='awakener'&&!awakeningPlan(s,item,donorId))return '需要同部位、不同单势力的稀有装备，各有一条能在目标上共存的势力词缀。排除受保护的祭品及有保险、腐化、镜像或分裂的装备。';
  if(id==='dominance')return elevateOffer(s,item).reason||null;
  if(id==='essence'&&(item.rarity!=='rare'||affixes(item).some(a=>a.fractured&&a.artisan==='essence')))return '需要没有分裂精华词缀的稀有装备。';
  if(id==='essence'&&!artisanOptions(item,'essence').length)return '当前部位、物等和分裂词缀没有可添加的精华词缀。';
  if(id==='veiled'&&(affixes(item).some(a=>a.crafted||a.artisan==='veiled')||!affixes(item).some(a=>!a.fractured)))return '需要可替换的非分裂词缀，且不能已有工艺或隐匿。';
  if(id==='veiled'&&!artisanReplacements(item,'veiled').length)return '当前词缀没有可替换为的隐匿词缀。';
  if(id.endsWith('-ember')||id.endsWith('-ichor')){if(!['helmet','body','gloves','boots'].includes(item.slot)||item.influences.length||affixes(item).some(a=>a.fractured))return '异能仅适用于无势力、无分裂的头盔、胸甲、手套和鞋靴。';}
  if(id==='conflict'&&(!item.eldritch.ember||!item.eldritch.ichor))return '需要同时拥有两种异能基底词缀。';
  if(id==='conflict'&&eldritchRank(item,'ember')===6&&eldritchRank(item,'ichor')===6)return '两条异能基底词缀均已达到最高阶。';
  if(id.startsWith('eldritch-')){
    if(!Object.keys(item.eldritch).length)return '需要异能基底词缀。';
    if(eldritchRank(item,'ember')===eldritchRank(item,'ichor'))return '两种异能阶级相同，没有优势势力。';
    const list=dominantList(item);
    if(id==='eldritch-exalt'&&list.length>=3)return '优势势力对应的一侧已满。';
    if(id==='eldritch-annul'&&!list.some(a=>!a.fractured))return '该侧没有可移除词缀。';
  }
  if(id==='lock'&&item.insured)return '已有锻造保险。';
  return null;
}
function dominantList(item){return eldritchRank(item,'ember')>eldritchRank(item,'ichor')?item.prefixes:item.suffixes;}
function singleInfluenceRare(item){
  return item?.rarity==='rare'&&!item.corrupted&&!item.mirrored&&!item.insured&&
    item.influences.length===1&&influences.includes(item.influences[0])&&!affixes(item).some(a=>a.fractured);
}
function awakeningPairs(item,donor){
  if(!singleInfluenceRare(item)||!singleInfluenceRare(donor)||donor.protected||item.id===donor.id)return [];
  const ring=slot=>slot==='ring1'||slot==='ring2';
  if(item.slot!==donor.slot&&!(ring(item.slot)&&ring(donor.slot)))return [];
  if(item.influences[0]===donor.influences[0])return [];

  // Resolve both original rolls against the combined base before spending any currency or RNG.
  const target={...item,influences:[...item.influences,...donor.influences]};
  const transferable=source=>affixes(source)
    .filter(a=>a.influence===source.influences[0])
    .map(a=>transferPobRoll(target,a.id,a))
    .filter(a=>a?.influence===source.influences[0]);
  const left=transferable(item),right=transferable(donor);
  return left.flatMap(a=>right.filter(b=>!affixesHaveGroupConflict([a,b])).map(b=>[a,b]));
}
export function awakeningCandidates(s,item){
  return s.inventory.filter(donor=>awakeningPairs(item,donor).length);
}
function awakeningPlan(s,item,donorId){
  const donor=s.inventory.find(i=>i.id===donorId);
  const pairs=awakeningPairs(item,donor);
  return pairs.length?{donor,pairs}:null;
}
export function applyExtraCraft(s,item,id,isMap,ctx){
  const {rollRare,fillAffixes,rollAffix,add}=ctx;
  const remove=()=>{const choices=affixes(item).filter(a=>!a.fractured);if(!choices.length)return;const chosen=choose(s,choices);const list=item.prefixes.includes(chosen)?item.prefixes:item.suffixes;list.splice(list.indexOf(chosen),1);};
  const reroll=requiredSource=>{item.rarity='rare';rollRare(s,item,requiredSource);};
  if(id==='chance'){if(!isMap&&random(s)<.001&&makeUnique(s,item))return '机会石将此基底转化为传奇。';else if(random(s)<.2){if(isMap)ctx.rollMap(s,item,'rare');else reroll();}else if(isMap)ctx.rollMap(s,item,'magic');else{item.rarity='magic';fillAffixes(s,item,1,1);}}
  if(id==='horizon')item.layout=(item.layout+1+Math.floor(random(s)*11))%12;
  if(id==='harbinger'){item.tier=Math.min(16,item.tier+1);item.level=68+(item.tier-1)*2;if(random(s)<.2)storeMap(s,generateMap(s,item.tier));}
  if(id==='horizon'||id==='harbinger')item.name=ctx.zones[item.layout].name+'之图';
  if(id==='vaal'){
    item.corrupted=true;const outcome=Math.floor(random(s)*4);
    if(isMap){if(outcome===1){ctx.rollMap(s,item,'rare');while(item.mods.length<8)ctx.addMapMod(s,item);}else if(outcome===2){item.tier=Math.min(16,item.tier+1);item.level=68+(item.tier-1)*2;}}
    else if(outcome===1&&item.rarity!=='unique'){reroll();return '腐化：显式词缀已重铸，分裂保留。';}
    else if(outcome===2)return grantCorruption(s,item,1);
    else if(outcome===3)return grantWhiteSockets(s,item);
    else return '仅腐化，属性不变。';
  }
  if(id==='sacred'){item.base=rollBase(baseDefinition(item),()=>random(s));item.defenseRoll=1;}
  if(id==='ancient')makeUnique(s,item,true);
  if(id==='mirror'){
    const copy=structuredClone(item);
    s.sequence++;copy.id=`item-${s.sequence}`;copy.mirrored=true;copy.insured=false;copy.drop=false;
    if(copy.sockets)copy.sockets.gemIds.fill(null);
    s.inventory.push(copy);
  }
  if(id==='fracture')choose(s,affixes(item)).fractured=true;
  if(id==='essence')reroll(choose(s,artisanOptions(item,'essence')));
  if(id==='veiled'){
    const replacement=choose(s,artisanReplacements(item,'veiled'));
    if(replacement){
      const crafted=rollAffix(s,item,replacement.mods,replacement.used);
      if(crafted)item[replacement.side][item[replacement.side].indexOf(replacement.affix)]={...crafted,artisan:id};
    }
  }
  if(['crusader','redeemer','hunter','warlord'].includes(id)){ctx.addInfluence(s,item,id);item.influences=[id];}
  if(id==='awakener'){
    const {donor,pairs}=awakeningPlan(s,item,ctx.donorId);
    const retained=pairs.length===1?pairs[0]:choose(s,pairs);
    item.influences.push(donor.influences[0]);
    rollRare(s,item,undefined,retained);
    s.inventory.splice(s.inventory.indexOf(donor),1);
    return `已合并双势力，保留「${retained[0].name}」和「${retained[1].name}」的原掷值。`;
  }
  if(id==='dominance'){
    const {choices}=elevateOffer(s,item);
    return applyElevation(s,item,choices.length===1?choices[0]:choose(s,choices));
  }
  if(id.endsWith('-ember')||id.endsWith('-ichor')){
    const [grade,side]=id.split('-');
    const rank=['lesser','greater','grand','exceptional'].indexOf(grade)+1;
    item.eldritch[side]=rollEldritch(item,side,rank,()=>random(s));
  }
  if(id==='conflict')conflictEldritch(item,()=>random(s));
  if(id.startsWith('eldritch-')){
    const list=dominantList(item),side=list===item.prefixes?'prefixes':'suffixes',used=()=>usedAffixGroups(affixes(item));
    if(id==='eldritch-annul'){const a=choose(s,list.filter(a=>!a.fractured));list.splice(list.indexOf(a),1);}
    if(id==='eldritch-chaos'){const count=Math.max(1,list.length),fixed=list.filter(a=>a.fractured||isPobRestrictionAffix(a));list.splice(0,list.length,...fixed);while(list.length<count){const affix=rollPobMod(item,side,()=>random(s),used());if(!affix)break;list.push(affix);}}
    if(id==='eldritch-exalt'){const affix=rollPobMod(item,side,()=>random(s),used());if(affix)list.push(affix);}
  }
  if(id==='tainted-chaos'){if(random(s)<.5)reroll();else{item.rarity='normal';fillAffixes(s,item,0,0,[],false);if(affixes(item).length)item.rarity='magic';}}
  if(id==='tainted-exalt'){if(random(s)<.5&&affixes(item).length<6)add();else remove();}
  if(id==='tainted-whetstone'||id==='tainted-armourer')item.quality=clamp(item.quality+Math.floor(random(s)*11)-5,0,20);
  if(id==='tainted-teardrop')for(const a of affixes(item))if(!a.fractured&&!a.crafted)changeTier(s,item,a,random(s)<.5?-1:1);
  if(id==='tainted-mythic'){if(random(s)<.5)makeUnique(s,item);else{const i=s.inventory.indexOf(item);if(i>=0)s.inventory.splice(i,1);else{const equippedSlot=Object.keys(s.equipment||{}).find(slot=>s.equipment[slot]?.id===item.id);if(equippedSlot)s.equipment[equippedSlot]=ctx.generateItem(s,item.level,'normal',item.slot);}return '装备已被销毁。';}}
  if(id==='tempering'||id==='tailoring')item.enchant=+(.01+random(s)*.04).toFixed(3);
  if(id==='lock')item.insured=true;
  return null;
}

export function validateItemMetadata(item,finite){
  for(const key of ['corrupted','mirrored','insured'])if(typeof item[key]!=='boolean')throw Error('装备特殊标记无效。');
  if(!Array.isArray(item.influences)||item.influences.length>2||new Set(item.influences).size!==item.influences.length||item.influences.some(id=>!influences.includes(id)))throw Error('装备势力无效。');
  validateEldritch(item);
  if(Object.keys(item.eldritch).length&&(!['helmet','body','gloves','boots'].includes(item.slot)||item.influences.length))throw Error('异能部位或势力互斥无效。');
  if(!finite(item.defenseRoll,.9,1.1)||!finite(item.enchant,0,.05)||(item.enchant&&!['weapon','body'].includes(item.slot)))throw Error('基底防御或附魔无效。');
  const fractured=affixes(item).filter(a=>a.fractured);if(fractured.length>1||fractured.length&&(item.influences.length||Object.keys(item.eldritch).length)||affixes(item).some(a=>a.fractured!==undefined&&typeof a.fractured!=='boolean'))throw Error('分裂词缀无效。');
  if(item.rarity==='unique')validatePobUnique(item);
  else if(item.uniqueId!==undefined||item.uniqueValues!==undefined||item.huntId!==undefined||item.uniqueTemplate!==undefined)throw Error('传奇装备标记无效。');
}
