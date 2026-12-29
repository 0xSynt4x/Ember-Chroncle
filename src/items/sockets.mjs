import {SUPPORTS} from '../core/data.mjs';
import {skillFor,skillForId,skillWeaponReason,canSupport} from '../skills/skill-data.mjs';
import {baseDefinition,ITEM_BASES} from './item-bases.mjs';
import {itemSupportGems} from './pob-mods.mjs';
import {socketRules} from './unique-sockets.mjs';
import {POB_UNIQUES} from '../data/pob-unique-data.mjs';
import {gemRequirementReason} from '../skills/gem-levels.mjs';
import {resolvedEquipmentStats} from './equipment-requirements.mjs';
import {createSocketLayout, socketGroups, validateSocketLayout, resizeSocketLayout} from './socket-layout.mjs';
import {gemDefinition} from '../skills/gem-instances.mjs';
import {itemSocketedLines, socketedSupportApplies, CRAB_TOTEM_DEFINITION} from '../skills/unique-socketed.mjs';

export const SOCKET_CAP = {};
for (const {slot, socketLimit} of ITEM_BASES) {
  if (socketLimit) SOCKET_CAP[slot] = Math.max(SOCKET_CAP[slot] ?? 0, socketLimit);
}
SOCKET_CAP.ring1 = SOCKET_CAP.ring ?? 0;
SOCKET_CAP.ring2 = SOCKET_CAP.ring ?? 0;
for (const unique of POB_UNIQUES) {
  if (!unique.socketRules) continue;
  const slot = unique.slot === 'ring' ? 'ring1' : unique.slot;
  const item = {uniqueId:unique.id,baseId:unique.baseId,slot};
  const limit = socketRules(item).limit;
  if (limit) SOCKET_CAP[slot] = Math.max(SOCKET_CAP[slot] ?? 0, limit);
}
export const socketLimit = item => item?.uniqueId ? socketRules(item).limit : baseDefinition(item)?.socketLimit ?? 0;
const palette=['红','绿','蓝'];
const gems=new Map(SUPPORTS.map(g=>[g.id,g]));
const colorNames={red:'红',green:'绿',blue:'蓝'};
export function gemColor(g){
  // PoB catalog rows carry the real attribute colour; hand-authored
  // supports get it merged in from their source row as well.
  for(const color of g?.attributeColors??[]){
    if(colorNames[color])return colorNames[color];
  }
  const tags=g?.tags||[];
  if(tags.includes('intelligence')||tags.includes('法术')||tags.includes('闪电'))return '蓝';
  if(tags.includes('dexterity')||tags.includes('投射物')||tags.includes('中毒')||tags.includes('冰霜'))return '绿';
  return tags.includes('strength')||tags.includes('攻击')||tags.includes('近战')||tags.includes('火焰')?'红':'蓝';
}
const isActiveDefinition=definition=>Boolean(definition)&&(
  definition.roles?.includes('active')||definition.category==='active');
const isPersistentDefinition=definition=>Boolean(definition)&&(
  definition.roles?.includes('persistent')||definition.category==='persistent');
const isSupportDefinition=definition=>Boolean(definition)&&(
  definition.roles?.includes('support')||definition.category==='support'||
  definition.category==='support-hybrid');
export function socketInfo(s,stats){
  stats??=resolvedEquipmentStats(s);
  const equipment=stats?.activeEquipment??s.equipment;
  const inactiveEquipment=stats?.inactiveEquipment??{};
  const slot=s.socketSlot,item=Object.hasOwn(SOCKET_CAP,slot)?equipment?.[slot]:null,skill=skillFor(s);
  const cap=socketLimit(item);
  if(item?.sockets!==undefined)validateSockets(item);
  const layout=cap&&item?.sockets?item.sockets:null;
  const colors=layout?.colors??[];
  const groups=layout?socketGroups(item):[];
  // The main gem is whichever active gem sits in a link group, at any
  // socket position -- a support in the first socket does not become
  // the main skill. Prefer the projected active instance / skill id,
  // then the first active (or persistent) gem on the item.
  const members=groups.flatMap(group=>group.indexes.map(index=>{
    const instanceId=layout.gemIds[index]??null;
    const instance=instanceId?s.gemInstances?.[instanceId]:null;
    return {group,index,instanceId,instance,
      definition:instance?gemDefinition(instance.definitionId):null};
  }));
  const mainMember=members.find(member=>member.instanceId&&
      member.instanceId===s.activeGemInstanceId&&
      (isActiveDefinition(member.definition)||isPersistentDefinition(member.definition)))
    ??members.find(member=>isActiveDefinition(member.definition)&&
      member.definition.id===s.skillId)
    ??members.find(member=>isActiveDefinition(member.definition))
    ??members.find(member=>isPersistentDefinition(member.definition))
    ??null;
  const mainGroup=mainMember?.group
    ??groups.find(group=>group.indexes.includes(0))??groups[0]??null;
  const linkedIndexes=mainGroup?.indexes??[];
  const links=linkedIndexes.length;
  const mainOK=true,active=[],inactive=[],activeSocketIndexes=[];
  const disabled=inactiveEquipment.weapon||inactiveEquipment[slot];
  const mainDefinition=mainMember?.definition??null;
  const selectedSkill=(mainDefinition?.id?skillForId(mainDefinition.id):null)??skill;
  const mainReason=!mainMember?(layout?'尚未镶嵌主技能':'')
    :disabled?'装备暂停：'+disabled.reason
    :skillWeaponReason(selectedSkill,equipment)
      ||gemRequirementReason(s,selectedSkill.id,stats,mainMember.instance?.level);
  const mainActive=Boolean(mainMember&&!mainReason);
  const inactiveReasons={};
  let matched=mainMember&&colors[mainMember.index]!=='白'?1:0;
  for(const member of members){
    if(member.group!==mainGroup||member===mainMember)continue;
    if(!isSupportDefinition(member.definition))continue;
    const id=member.definition.id;
    // PoB support ids (pob-support-*) resolve through the same SUPPORTS
    // catalog as hand-authored supports; fall back to the instance
    // definition so no socketed support is silently dropped.
    const gem=gems.get(id)??member.definition;
    const reason=!canSupport(gem,selectedSkill)?'不支持当前主技能'
      :!mainActive?'主技能暂停：'+mainReason
      :gemRequirementReason(s,id,stats,member.instance?.level);
    if(reason){inactive.push(id);inactiveReasons[id]=reason;continue;}
    if(colors[member.index]===gemColor(gem))matched++;
    activeSocketIndexes.push(member.index);
    active.push(id);
  }
  // A support granted by an affix needs the main socket only. Keep the
  // rejected grants so the socket panel can explain why they are inactive.
  const grants=[...itemSupportGems(item),
    ...(itemSocketedLines(item)?.supports ?? []).map(entry=>({
      id:entry.id,level:entry.level,source:entry.source,scope:entry.scope}))];
  for(const grant of grants){
    if(!colors.length)grant.reason='尚未开孔';
    else if(!mainActive)grant.reason='主技能暂停：'+mainReason;
    else if(!socketedSupportApplies(grant.scope,selectedSkill))grant.reason='不支持当前主技能';
    else if(!canSupport(gems.get(grant.id) ?? gemDefinition(grant.id) ?? CRAB_TOTEM_DEFINITION,selectedSkill))grant.reason='不支持当前主技能';
  }
  return {colors,links,linkedIndexes:[...linkedIndexes],activeSocketIndexes,
    mainSocketIndex:mainMember?.index??null,
    mainDefinitionId:mainDefinition?.id??null,
    mainOK,mainActive,mainReason,active,inactive,inactiveReasons,matched,grants};
}
export function effectiveSupports(s,layout=socketInfo(s)){
  const linked=[...layout.active];
  for(const {id,reason} of layout.grants){
    if(!reason&&!linked.includes(id))linked.push(id);
  }
  return linked;
}
export function socketHint(s,layout=socketInfo(s)){
  const item=s.equipment?.[s.socketSlot];
  if(!item)return '当前部位为空，请选择已装备的部位。';
  if(layout.mainReason?.startsWith('装备暂停：'))return '主技能暂停：'+layout.mainReason;
  if(!socketLimit(item))return '该装备无插槽，请切换连接部位。';
  if(!layout.colors.length)return item.corrupted||item.mirrored
    ?'该装备尚未开孔且无法改造，请切换连接部位。'
    :'该装备尚未开孔，使用工匠石开孔或切换连接部位。';
  if(!layout.mainActive)return '主技能暂停：'+layout.mainReason+'。';
  if(layout.inactive.length)return '请检查已连孔的数量、颜色和辅助与主技能的兼容性。';
  return '';
}
export function socketAction(s,id){
  const fail=message=>({ok:false,message}),ok=message=>({ok:true,message});
  if(typeof id!=='string')return fail('插槽操作无效。');
  if(id==='classic')return fail('该插槽来源已不可用。');
  if(Object.hasOwn(SOCKET_CAP,id)){
    if(!s.equipment?.[id])return fail('该部位没有装备。');
    if(!socketLimit(s.equipment[id]))return fail('该装备无插槽。');
    s.socketSlot=id;return ok('已切换连接部位，未匹配的辅助保留但暂停。');
  }
  const item=Object.hasOwn(SOCKET_CAP,s.socketSlot)?s.equipment?.[s.socketSlot]:null;
  if(!item||item.corrupted||item.mirrored)return fail('请选择未腐化、非镜像的装备。');
  const cap=socketLimit(item);
  if(!cap)return fail('该装备无插槽。');
  if(item.sockets!==undefined)validateSockets(item);
  if(!item.sockets&&id!=='add')return fail('请先使用工匠石开孔。');
  const {str=0,dex=0,int=0}=baseDefinition(item)?.requirements??{};
  const onColour=dex>=str&&dex>=int?'绿':int>=str?'蓝':'红';
  const candidate={...item,sockets:item.sockets?{
    colors:[...item.sockets.colors],
    gemIds:[...item.sockets.gemIds],
    linkGroups:item.sockets.linkGroups.map(indexes=>[...indexes]),
  }:createSocketLayout([onColour,onColour],[[0,1]])};
  const sockets=candidate.sockets;
  const colors=sockets.colors;
  const groups=socketGroups(candidate);
  const mainGroup=groups.find(group=>group.indexes.includes(0));
  const nextGroup=mainGroup&&groups.find(group=>group.indexes[0]===mainGroup.indexes.at(-1)+1);
  // Fixed-colour, white and locked unique sockets cannot be modified at
  // all (Tabula Rasa / Oni-Goroshi / Profane Proxy colours, Skin of the
  // Loyal "Sockets cannot be modified"); no-socket uniques already fail
  // the cap check above. Fixed-count sockets (Essence Worm etc.) may
  // still be painted, as in the original.
  const rule=socketRules(item);
  if(rule.locked)return fail('该传奇的插槽无法修改。');
  if(rule.colors||rule.white)return fail('该传奇的插槽颜色固定，无法修改。');
  let cost;
  if(id==='add'&&colors.length<cap)cost='jeweller';
  else if(id==='link'&&nextGroup)cost='fusing';
  else if(/^paint[0-5]$/.test(id)&&+id[5]<colors.length)cost='chromatic';
  else return fail('该操作不可用，请检查孔位与连接上限。');
  if(!(s.currency[cost]>=1))return fail('改造材料不足。');
  if(id==='add'){const addedIndex=colors.length;resizeSocketLayout(candidate,addedIndex+1);candidate.sockets.colors[addedIndex]=onColour;}
  else if(id==='link'){
    const linked=new Set([...mainGroup.indexes,...nextGroup.indexes]);
    candidate.sockets.linkGroups=groups
      .filter(group=>group!==mainGroup&&group!==nextGroup)
      .map(group=>group.indexes)
      .concat([[...linked].sort((left,right)=>left-right)])
      .sort((left,right)=>left[0]-right[0]);
  }
  else colors[id[5]]=palette[(palette.indexOf(colors[id[5]])+1)%palette.length]; // white (Vaal) paints to red; paint never creates white
  validateSockets(candidate);
  s.currency[cost]--;
  item.sockets=candidate.sockets;
  const linked=socketGroups(item).find(group=>group.indexes.includes(0));
  return ok(`当前装备 ${item.sockets.colors.length} 孔 · ${linked?.indexes.length??0} 连。`);
}
export function validateSockets(item){
  const v=item.sockets;if(v===undefined)return;
  // PoE uniques can have a single fixed socket. A one-socket item is a
  // valid skill source and may be painted, while linking/additional holes
  // remain governed by the base socket limit.
  if(!Object.hasOwn(SOCKET_CAP,item.slot)||!v||typeof v!=='object'||Array.isArray(v))throw Error('插槽或连接无效。');
  const fields=Object.keys(v).sort();
  if(fields.length!==3||fields[0]!=='colors'||fields[1]!=='gemIds'||fields[2]!=='linkGroups')throw Error('插槽或连接无效。');
  validateSocketLayout(v,socketLimit(item));
  const rule=socketRules(item);
  if(v.colors.length<1||rule.white&&v.colors.some(color=>color!=='白'))throw Error('插槽或连接无效。');
  if(rule.colors&&(v.colors.length!==rule.colors.length||v.colors.some((color,i)=>color!==rule.colors[i])))throw Error('插槽或连接无效。');
  if(rule.locked&&!(v.linkGroups.length===1&&v.linkGroups[0].length===v.colors.length))throw Error('插槽或连接无效。');
}
