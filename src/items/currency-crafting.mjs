import {MAP_CATALOG} from '../data/map-data.mjs';
import {grantCorruption,grantWhiteSockets} from './corruption.mjs';
import {conflictEldritch, eldritchRank, rollEldritch, validateEldritch} from './pob-eldritch.mjs';
import {affixes,usedAffixGroups} from './source-mods.mjs';
import {affixesHaveGroupConflict} from './affix-groups.mjs';
import {random,generateMap,storeMap} from '../core/systems.mjs';
import {baseDefinition,rollBase,applyBase} from './item-bases.mjs';
import {stepPobMod,pobSpecialModsForItem,rollPobMod,transferPobRoll,isPobRestrictionAffix,pobElevationFor,makePobMod,pobModText} from './pob-mods.mjs';
import {lockedSide} from './crafting-bench.mjs';
import {pobUniquesFor,pobUniquesForSlot,applyPobUnique,validatePobUnique} from './pob-uniques.mjs';
import {createSocketLayout,resizeSocketLayout} from './socket-layout.mjs';
import {validateSockets,socketLimit} from './sockets.mjs';
import {rollSocketCount,rollSocketColours,rollLinkGroups} from './socket-generation.mjs';
import {socketRules} from './unique-sockets.mjs';
import {pickUniqueByTier} from './unique-tiers.mjs';
import {effectiveBagLimit,locateItem,removeItem} from './grid-layout.mjs';
import {clamp} from '../core/util.mjs';
import {allocateEntityId} from '../core/entity-ids.mjs';
import {rollRareAffixCount} from './generation-shape.mjs';

const choose=(s,list)=>list[Math.floor(random(s)*list.length)];
const influences=['crusader','redeemer','hunter','warlord','shaper','elder'];
export const INFLUENCE_EXALTS=[...influences];
export function itemMetadata(item){
  item.corrupted??=false;item.mirrored??=false;item.influences??=[];item.eldritch??={};item.defenseRoll??=1;item.enchant??=0;delete item.insured;
  return item;
}
function makeUnique(s,item,changeBase=false){
  const options=changeBase?pobUniquesForSlot(item.slot,item.level,item.weaponType):pobUniquesFor(item.baseId,item.level);
  if(!options.length)return false;
  const def=pickUniqueByTier(options,()=>random(s));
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
// Veiled modifiers are drawn by their original spawn weights
// (ModVeiled.lua via pobSpecialModsForItem), never uniformly.
function weightedVeiledDef(s,pool){
  let roll=random(s)*pool.reduce((sum,d)=>sum+d.weight,0);
  return pool.find(d=>(roll-=d.weight)<0)||pool.at(-1);
}
// Rare reforge affix count: original 4/5/6 at 8:3:1, same as a
// chaos reforge (generation-shape.mjs).
function weightedCount(s){
  return rollRareAffixCount(()=>random(s));
}
function stampVeiledSeed(s,item){
  const affix=affixes(item).find(a=>a.artisan==='veiled'&&!a.unveiled);
  if(affix)affix.unveilSeed=Math.floor(random(s)*0x100000000)>>>0;
  return affix;
}
// Affixes a veiled exalt may remove: never fractured, and never on the
// side protected by a prefixes/suffixes-cannot-be-changed craft.
function veiledRemovable(item){
  const locked=lockedSide(item);
  return affixes(item).filter(a=>!a.fractured&&
    (!locked||!item[locked].includes(a)));
}
// Veiled pool after `removed` leaves the item (null = nothing removed):
// groups still present stay occupied, full sides and the locked side
// cannot receive the veiled modifier. `locked` is the side protected
// before removal: the lock craft itself sits on the unprotected side
// and may be the random removal, but removing it must not unlock the
// protected side for the veiled modifier added by the same orb.
function veiledPoolAfter(item,removed,locked=lockedSide(item)){
  const kept=affixes(item).filter(a=>a!==removed);
  const count=side=>kept.filter(a=>item[side].includes(a)).length;
  return pobSpecialModsForItem(item,'veiled',undefined,usedAffixGroups(kept))
    .filter(d=>d.side!==locked&&count(d.side)<3);
}
function veiledChaosOptions(item){
  // A reroll keeps fractured mods (and the locked side, if any), so only
  // their groups stay occupied; the guaranteed veiled modifier lands on
  // the side being rerolled.
  const locked=lockedSide(item);
  const kept=affixes(item).filter(a=>a.fractured||isPobRestrictionAffix(a)||
    (locked&&item[locked].includes(a)));
  return pobSpecialModsForItem(item,'veiled',undefined,usedAffixGroups(kept))
    .filter(d=>d.side!==locked);
}
function dominancePlan(item){
  const pool=affixes(item).filter(a=>a.influence&&!a.fractured);
  const upgradeable=pool.filter(a=>!a.elevated&&pobElevationFor(item,a.id));
  const pairs=upgradeable.flatMap(a=>pool.filter(b=>b!==a).map(b=>[a,b]));
  return pairs.length?{pairs}:null;
}
const TAINTED_SOCKETS=['tainted-jeweller','tainted-fusing','tainted-chromatic'];
const SOCKET_ORBS=['jeweller','fusing','chromatic',...TAINTED_SOCKETS];
function socketOrbError(item,id){
  const rule=socketRules(item),limit=socketLimit(item);
  if(!limit)return '此装备没有插槽。';
  if(rule.locked)return '该传奇的插槽无法修改。';
  if(id.endsWith('jeweller')&&rule.fixed)return '该传奇的插槽数量固定，无法修改。';
  if(id.endsWith('fusing')&&rule.fixed)return '该传奇的插槽连接固定，无法修改。';
  if(id.endsWith('chromatic')&&(rule.colors||rule.white))return '该传奇的插槽颜色固定，无法修改。';
  if(!id.endsWith('jeweller')&&!item.sockets?.colors.length)
    return id.startsWith('tainted-')?'此装备尚无插槽，先用污秽工匠石重随机孔数。':'此装备尚无插槽，先用工匠石开孔。';
  return null;
}
function changeTier(s,item,a,direction){
  const next=stepPobMod(item,a,direction,()=>random(s));
  if(!next)return;
  Object.assign(a,next);
  if(!next.elevated)delete a.elevated;
}
export function extraCraftError(s,item,id,isMap,donorId){
  if(isMap)return null;
  if(['vaal','tainted-mythic'].includes(id)&&item.protected)return '受保护的装备不可冒险加工。';
  if(id==='chance'&&item.rarity!=='normal')return '需要普通装备。';
  if(id==='ancient'&&item.rarity!=='unique')return '远古石需要传奇装备。';
  if(id==='ancient'&&!pobUniquesForSlot(item.slot,item.level,item.weaponType).length)return '此部位与物等没有可重铸的常规传奇。';
  if(id==='tainted-mythic'&&!pobUniquesFor(item.baseId,item.level).length)return '此基底与物等没有可用传奇。';
  if(id==='mirror'&&(item.rarity!=='rare'||item.corrupted||item.mirrored))return '魔镜需要非腐化、非镜像稀有装备。';
  if(id==='mirror'&&s.inventory.length>=effectiveBagLimit(s))return '行囊已满，无法接收镜像副本。';
  if(id.startsWith('tainted-')&&!item.corrupted)return '污秽通货需要腐化装备。';
  if(['tainted-chaos','tainted-exalt','tainted-teardrop','tainted-mythic'].includes(id)&&item.rarity==='unique')return '传奇装备不能进行此加工。';
  if(['tainted-exalt','tainted-teardrop'].includes(id)&&item.rarity!=='rare')return '需要腐化稀有装备。';
  if(['sacred','tainted-armourer'].includes(id)&&!['armor','evasionRating','energyShield'].some(key=>item.base[key]>0))return '需要具有基底防御的部位。';
  if(id==='tainted-whetstone'&&item.slot!=='weapon')return '需要武器。';
  if(['fracture','veiled-chaos','veiled-exalt','dominance','awakener','eldritch-chaos','eldritch-exalt','eldritch-annul',...INFLUENCE_EXALTS].includes(id)&&item.rarity!=='rare')return '需要稀有装备。';
  if(id==='binding'&&item.rarity!=='normal')return '绑定石需要普通装备。';
  if(id==='fracture'&&(affixes(item).length<4||affixes(item).some(a=>a.fractured)||item.influences.length||Object.keys(item.eldritch).length))return '需要四条以上词缀，且没有分裂、势力或异能。';
  if(INFLUENCE_EXALTS.includes(id)&&(item.influences.length||Object.keys(item.eldritch).length||affixes(item).some(a=>a.fractured)||affixes(item).length>=6))return '需要无势力、无异能、无分裂且有空位的稀有装备。';
  if(id==='dominance'&&!dominancePlan(item))return '需要至少两条非分裂势力词缀，且其中一条可升为升华词缀。';
  if(id==='awakener'&&!awakeningPlan(s,item,donorId))return '需要同部位、不同单势力的稀有装备，各有一条能在目标上共存的势力词缀。排除受保护的祭品及腐化、镜像或分裂的装备。';
  // Only an existing veiled/unveiled modifier blocks it; crafted mods
  // (including cannot-be-changed locks) may be the random removal.
  if(id==='veiled-exalt'&&affixes(item).some(a=>a.artisan==='veiled'))return '已有隐匿或已揭露词缀，不能再添加隐匿词缀。';
  // Removes a random modifier first, so a full item is fine; it only
  // needs a removable modifier whose removal leaves a veiled pool. The
  // pool keeps the pre-removal lock even if the lock craft is removed.
  if(id==='veiled-exalt'&&!veiledRemovable(item)
    .some(a=>veiledPoolAfter(item,a,lockedSide(item)).length))
    return '没有可移除的词缀，或当前部位、物等和现有词缀没有可用的隐匿词缀。';
  if(id==='veiled-chaos'){
    // Cannot end up with two veiled modifiers: a fractured veiled mod, or
    // one kept by a cannot-be-changed craft, blocks the reroll.
    const locked=lockedSide(item);
    if(affixes(item).some(a=>a.artisan==='veiled'&&(a.fractured||locked&&item[locked].includes(a))))
      return '已有被分裂或工艺锁定保留的隐匿词缀，不能再获得一条。';
    if(!veiledChaosOptions(item).length)return '当前部位、物等和现有词缀没有可用的隐匿词缀。';
    if(locked){
      const other=locked==='prefixes'?'suffixes':'prefixes';
      if(item[other].filter(a=>a.fractured||isPobRestrictionAffix(a)).length>=3)
        return '未锁定的一侧已被分裂或限制词缀占满，没有隐匿词缀的位置。';
    }
  }
  if(SOCKET_ORBS.includes(id)){const error=socketOrbError(item,id);if(error)return error;}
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
  return null;
}
function dominantList(item){return eldritchRank(item,'ember')>eldritchRank(item,'ichor')?item.prefixes:item.suffixes;}
function singleInfluenceRare(item){
  return item?.rarity==='rare'&&!item.corrupted&&!item.mirrored&&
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
  const donor=locateItem(s,donorId,{containers:['bag']})?.item;
  const pairs=awakeningPairs(item,donor);
  return pairs.length?{donor,pairs}:null;
}
export function applyExtraCraft(s,item,id,isMap,ctx){
  const {rollRare,rollMagic,fillAffixes,rollAffix,add}=ctx;
  const remove=()=>{const choices=affixes(item).filter(a=>!a.fractured);if(!choices.length)return;const chosen=choose(s,choices);const list=item.prefixes.includes(chosen)?item.prefixes:item.suffixes;list.splice(list.indexOf(chosen),1);};
  const reroll=requiredSource=>{item.rarity='rare';rollRare(s,item,requiredSource);};
  if(id==='chance'){if(!isMap&&random(s)<.001&&makeUnique(s,item))return '机会石将此基底转化为传奇。';else if(random(s)<.2){if(isMap)ctx.rollMap(s,item,'rare');else reroll();}else if(isMap)ctx.rollMap(s,item,'magic');else{item.rarity='magic';rollMagic(s,item);}}
  if(id==='horizon'){const pool=MAP_CATALOG.map((m,i)=>i).filter(i=>MAP_CATALOG[i].tier===item.tier&&!MAP_CATALOG[i].special&&i!==item.layout);item.layout=pool[Math.floor(random(s)*pool.length)];item.boss=MAP_CATALOG[item.layout].boss;}
  if(id==='harbinger'){item.tier=Math.min(16,item.tier+1);item.level=67+item.tier;if(random(s)<.2)storeMap(s,generateMap(s,item.tier));}
  if(id==='horizon')item.name=MAP_CATALOG[item.layout].name;
  if(id==='vaal'){
    item.corrupted=true;const outcome=Math.floor(random(s)*4);
    if(isMap){
      // 3.19 瓦尔地图四结果各 25%：无变化 / 重铸稀有 4-6 词缀
      // （半数升一阶换基底）/ 八词缀 / 未鉴定（数量 +30%）。
      if(outcome===1){
        if(item.tier<16&&random(s)<.5){
          item.tier+=1;item.level=67+item.tier;
          const pool=MAP_CATALOG.map((m,i)=>i).filter(i=>MAP_CATALOG[i].tier===item.tier&&!MAP_CATALOG[i].special);
          item.layout=pool[Math.floor(random(s)*pool.length)];
          item.name=MAP_CATALOG[item.layout].name;item.boss=MAP_CATALOG[item.layout].boss;
        }
        ctx.rollMap(s,item,'rare');delete item.unidentified;
        return '腐化：地图已重铸为稀有。';
      }
      if(outcome===2){ctx.rollMap(s,item,'rare');while(item.mods.length<8&&ctx.addMapMod(s,item));delete item.unidentified;return '腐化：地图变为八词缀稀有。';}
      if(outcome===3){
        if(item.rarity==='normal')return '仅腐化，属性不变。';
        item.unidentified=true;return '腐化：地图变为未鉴定，物品数量 +30%。';
      }
      return '仅腐化，属性不变。';
    }
    else if(outcome===1&&item.rarity!=='unique'){reroll();return '腐化：显式词缀已重铸，分裂保留。';}
    else if(outcome===2)return grantCorruption(s,item,1);
    else if(outcome===3)return grantWhiteSockets(s,item);
    else return '仅腐化，属性不变。';
  }
  if(id==='sacred'){item.base=rollBase(baseDefinition(item),()=>random(s));item.defenseRoll=1;}
  if(id==='ancient')makeUnique(s,item,true);
  if(id==='mirror'){
    const copy=structuredClone(item);
    copy.id=allocateEntityId(s,'item');copy.mirrored=true;copy.drop=false;delete copy.pos;
    if(copy.sockets)copy.sockets.gemIds.fill(null);
    if(Array.isArray(copy.abyssJewels))copy.abyssJewels=copy.abyssJewels.map(()=>null);
    s.inventory.push(copy);
  }
  if(id==='fracture')choose(s,affixes(item)).fractured=true;
  if(id==='binding'){
    reroll();
    const limit=socketLimit(item);
    if(limit>0){
      const count=Math.min(4,limit);
      const gemIds=Array.from({length:count},(_,i)=>item.sockets?.gemIds[i]??null);
      const colors=rollSocketColours(count,baseDefinition(item)?.requirements,()=>random(s));
      item.sockets=createSocketLayout(colors,[Array.from({length:count},(_,i)=>i)]);item.sockets.gemIds=gemIds;
      return `已变为稀有装备，并获得 ${count} 连插槽。`;
    }
    return '已变为稀有装备。此部位没有插槽。';
  }
  if(id==='veiled-chaos'){
    const locked=lockedSide(item);
    if(!locked){
      reroll(weightedVeiledDef(s,veiledChaosOptions(item)));
    }else{
      // Prefixes/suffixes cannot be changed: the locked side is kept, the
      // other side is reforged (consuming the lock craft itself) with a
      // guaranteed veiled modifier, like a veiled chaos orb in the
      // original. Fractured mods on the rerolled side are kept.
      const other=locked==='prefixes'?'suffixes':'prefixes';
      const def=weightedVeiledDef(s,veiledChaosOptions(item));
      const fractured=item[other].filter(a=>a.fractured||isPobRestrictionAffix(a));
      item[other]=[...fractured];
      const veiled=makePobMod(item,def.id,()=>random(s));
      item[other].push(veiled);
      const total=weightedCount(s),keep=item[locked].length;
      const want=Math.max(item[other].length,Math.min(3,total-keep));
      while(item[other].length<want){
        const affix=rollPobMod(item,other,()=>random(s),usedAffixGroups(affixes(item)));
        if(!affix)break;
        item[other].push(affix);
      }
      item.rarity='rare';
    }
    stampVeiledSeed(s,item);
  }
  if(id==='veiled-exalt'){
    // Remove a random modifier first, then add a random veiled modifier.
    // Removal candidates are those whose removal leaves a veiled pool, so
    // the orb never fizzles after removing. The locked side is snapshotted
    // before removal: if the lock craft itself is removed, the side it
    // protected still cannot receive this orb's veiled modifier.
    const locked=lockedSide(item);
    const removable=veiledRemovable(item).filter(a=>veiledPoolAfter(item,a,locked).length);
    const removed=choose(s,removable);
    const list=item.prefixes.includes(removed)?item.prefixes:item.suffixes;
    list.splice(list.indexOf(removed),1);
    const def=weightedVeiledDef(s,veiledPoolAfter(item,null,locked));
    const affix=rollAffix(s,item,[def],usedAffixGroups(affixes(item)));
    if(affix)item[def.side].push(affix);
    stampVeiledSeed(s,item);
    return `随机移除了「${pobModText(removed)}」，并添加了一条隐匿词缀。`;
  }
  if(INFLUENCE_EXALTS.includes(id)){ctx.addInfluence(s,item,id);item.influences=[id];}
  if(id==='dominance'){
    const [upgrade,removeAffix]=choose(s,dominancePlan(item).pairs);
    const elevated=makePobMod(item,pobElevationFor(item,upgrade.id).id,()=>random(s));
    const removeList=item.prefixes.includes(removeAffix)?item.prefixes:item.suffixes;
    removeList.splice(removeList.indexOf(removeAffix),1);
    const upgradeList=item.prefixes.includes(upgrade)?item.prefixes:item.suffixes;
    upgradeList[upgradeList.indexOf(upgrade)]=elevated;
    return `「${upgrade.name}」已升为升华词缀，「${removeAffix.name}」已被移除。`;
  }
  if(SOCKET_ORBS.includes(id)){
    const limit=socketLimit(item),requirements=baseDefinition(item)?.requirements;
    if(id.endsWith('jeweller')){
      // Plain jeweller respects the item-level socket cap (original);
      // tainted ignores it on corrupted gear.
      const count=rollSocketCount(limit,id.startsWith('tainted-')?100:item.level,()=>random(s));
      if(!item.sockets){
        item.sockets=createSocketLayout(rollSocketColours(count,requirements,()=>random(s)),rollLinkGroups(count,limit,()=>random(s)));
      }else{
        const before=item.sockets.colors.length;
        resizeSocketLayout(item,count);
        for(let i=before;i<count;i++)item.sockets.colors[i]=rollSocketColours(1,requirements,()=>random(s))[0];
      }
      return `插槽数量已重随机为 ${item.sockets.colors.length} 孔。`;
    }
    if(id.endsWith('fusing')){
      item.sockets.linkGroups=rollLinkGroups(item.sockets.colors.length,limit,()=>random(s));
      return '插槽连接已重随机。';
    }
    item.sockets.colors=item.sockets.colors.map(()=>id.startsWith('tainted-')&&random(s)<.1?'白':rollSocketColours(1,requirements,()=>random(s))[0]);
    return '插槽颜色已重随机。';
  }
  if(id==='awakener'){
    const {donor,pairs}=awakeningPlan(s,item,ctx.donorId);
    const retained=pairs.length===1?pairs[0]:choose(s,pairs);
    item.influences.push(donor.influences[0]);
    rollRare(s,item,undefined,retained);
    removeItem(s,donor.id);
    return `已合并双势力，保留「${retained[0].name}」和「${retained[1].name}」的原掷值。`;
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
  if(id==='tainted-mythic'){if(random(s)<.5)makeUnique(s,item);else{const located=locateItem(s,item.id);if(located?.list)removeItem(s,item.id);else if(located?.container==='equip')s.equipment[located.slot]=ctx.generateItem(s,item.level,'normal',item.slot);}return '装备已被销毁。';}
  return null;
}

export function validateItemMetadata(item,finite){
  for(const key of ['corrupted','mirrored'])if(typeof item[key]!=='boolean')throw Error('装备特殊标记无效。');
  if(!Array.isArray(item.influences)||item.influences.length>2||new Set(item.influences).size!==item.influences.length||item.influences.some(id=>!influences.includes(id)))throw Error('装备势力无效。');
  validateEldritch(item);
  if(Object.keys(item.eldritch).length&&(!['helmet','body','gloves','boots'].includes(item.slot)||item.influences.length))throw Error('异能部位或势力互斥无效。');
  if(!finite(item.defenseRoll,.9,1.1)||item.enchant!==0)throw Error('基底防御或附魔无效。');
  const fractured=affixes(item).filter(a=>a.fractured);if(fractured.length>1||fractured.length&&(item.influences.length||Object.keys(item.eldritch).length)||affixes(item).some(a=>a.fractured!==undefined&&typeof a.fractured!=='boolean'))throw Error('分裂词缀无效。');
  if(item.rarity==='unique')validatePobUnique(item);
  else if(item.uniqueId!==undefined||item.uniqueValues!==undefined||item.huntId!==undefined||item.uniqueTemplate!==undefined)throw Error('传奇装备标记无效。');
}
