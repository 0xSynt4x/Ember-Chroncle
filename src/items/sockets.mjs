import {SUPPORTS} from '../core/data.mjs';
import {skillForId,skillWeaponReason,canSupport} from '../skills/skill-data.mjs';
import {baseDefinition,ITEM_BASES} from './item-bases.mjs';
import {itemSupportGems} from './pob-mods.mjs';
import {socketRules} from './unique-sockets.mjs';
import {POB_UNIQUES} from '../data/pob-unique-data.mjs';
import {GEM_LEVEL_DATA} from '../data/gem-level-data.mjs';
import {gemRequirementReason,resolveGemLevel} from '../skills/gem-levels.mjs';
import {resolvedEquipmentStats} from './equipment-requirements.mjs';
import {validateSocketLayout} from './socket-layout.mjs';
import {gemDefinition} from '../skills/gem-instances.mjs';
import {equippedGemGroups} from '../skills/gem-loadout.mjs';
import {isBannerId} from '../skills/trap-mine-banner.mjs';
import {pobSupportEligible} from '../skills/pob-support-eligibility.mjs';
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
const gems=new Map(SUPPORTS.map(g=>[g.id,g]));
const colorNames={red:'红',green:'绿',blue:'蓝'};
// A gem can carry several attribute colours (e.g. Multistrike is
// red/green); every colour in the array matches its socket colour.
export function gemColors(g){
  const colors=[...new Set((g?.attributeColors??[])
    .map(color=>colorNames[color]).filter(Boolean))];
  if(colors.length)return colors;
  const tags=g?.tags||[];
  if(tags.includes('intelligence')||tags.includes('法术')||tags.includes('闪电'))return ['蓝'];
  if(tags.includes('dexterity')||tags.includes('投射物')||tags.includes('中毒')||tags.includes('冰霜'))return ['绿'];
  return [tags.includes('strength')||tags.includes('攻击')||tags.includes('近战')||tags.includes('火焰')?'红':'蓝'];
}
// Explicit socket-colour match for the matched-socket mana discount:
// white sockets never match, multi-colour gems match any of theirs.
// Quality bonuses (Ashes/Dialla/unique lines) must not be read as a
// colour match, so callers pass the real socket colour here.
export const socketColorMatches=(color,definition)=>
  Boolean(color)&&color!=='白'&&gemColors(definition).includes(color);
const isActiveDefinition=definition=>Boolean(definition)&&(
  definition.roles?.includes('active')||definition.category==='active');
const isPersistentDefinition=definition=>Boolean(definition)&&(
  definition.roles?.includes('persistent')||definition.category==='persistent');
const isSupportDefinition=definition=>Boolean(definition)&&(
  definition.roles?.includes('support')||definition.category==='support'||
  definition.category==='support-hybrid');
const hasTag=(definition,...tags)=>tags.some(tag=>(definition?.tags??[]).includes(tag));
function isPrimaryCandidate(member){
  const definition=member?.definition;
  if(!member?.instance||!definition||!isActiveDefinition(definition))return false;
  if(hasTag(definition,'warcry','战吼','curse','诅咒'))return false;
  const skill=skillForId(definition.id);
  if(!skill)return false;
  // Persistent reservations only act as the main skill when they also
  // deploy something (minions, banners, deployment rules), matching
  // the engine's active-gem contexts. A deploying summon that also
  // carries the aura tag (Summon Skitterbots) is still a main skill;
  // a pure aura never stands in for one.
  const deploys=Boolean(skill.effects?.minion||
    definition.deploymentEffectRules?.length||isBannerId(definition.id));
  if(isPersistentDefinition(definition)&&!deploys)return false;
  if(hasTag(definition,'aura','光环')&&!deploys)return false;
  return true;
}
// Same-name supports are one effect: dedupe by PoB effect so a
// hand-authored gem and its PoB twin cannot double-count either.
export const supportEffectKey=id=>GEM_LEVEL_DATA[id]?.effect??id;
// Compatibility must match the runtime selection: PoB supports use
// PoB skill-type eligibility, hand-authored supports use canSupport.
function targetSkillTypes(targetDefinition){
  const skill=skillForId(targetDefinition?.id);
  const activeSource=skill?GEM_LEVEL_DATA[skill.id]?.sourceSkillDefinition:null;
  return {skill,activeSource,skillTypes:activeSource?.skillTypes??
    targetDefinition?.skillTypes??skill?.pob?.skillTypes??[]};
}
// Weapon-restricted supports (Close Combat, Nightblade, Ballista Totem...)
// check the weapons actually equipped, not just the skill's weapon table:
// pass both wielded weapons' PoB classes (base type, e.g. "One Handed
// Sword") plus Varunastra's counts-as-all-one-handed-melee flag.
function equippedWeaponInfo(equipment){
  const weapons=[equipment?.weapon,equipment?.offhand]
    .filter(item=>item?.weaponType);
  return {
    equippedWeaponTypes:weapons.map(item=>
      baseDefinition(item)?.type??item.weaponType),
    countsAsAll1H:weapons.some(item=>
      item.uniqueId?.endsWith('/Varunastra')),
  };
}
function supportCompatible(definition,targetDefinition,expandedTypes,equipment){
  const {skill,activeSource,skillTypes}=targetSkillTypes(targetDefinition);
  const source=GEM_LEVEL_DATA[definition?.id];
  if(source?.sourceSkillDefinition?.support&&skill)
    return pobSupportEligible(source,expandedTypes??skillTypes,
      {...activeSource,...equippedWeaponInfo(equipment)});
  return canSupport(gems.get(definition?.id)??definition,
    skill??targetDefinition);
}

export function socketInfo(s,stats,options={}){
  const rawEquipment=options.equipment??s.equipment??{};
  for(const item of Object.values(rawEquipment)){
    if(item?.sockets!==undefined&&Object.hasOwn(SOCKET_CAP,item.slot))validateSockets(item);
  }
  stats??=resolvedEquipmentStats(s);
  const inactiveEquipment=stats?.inactiveEquipment??{};
  const activeEquipment=stats?.activeEquipment??Object.fromEntries(
    Object.entries(rawEquipment).map(([slot,item])=>
      [slot,inactiveEquipment[slot]?null:item]));
  const groups=equippedGemGroups({...s,equipment:rawEquipment});
  // Primary derivation mirrors the engine: every equipped item, in
  // slot order, first real active gem wins. Dragging the main gem to
  // another item therefore moves the main link with it; the legacy
  // socketSlot field plays no part. A forced instance (runtime gem
  // context) reports that context's group instead.
  const candidates=groups.flatMap(group=>group.active
    .filter(member=>isPrimaryCandidate(member))
    .map(member=>({group,member})));
  const forced=options.mainInstanceId
    ?groups.flatMap(group=>group.members
      .filter(member=>member.instance?.id===options.mainInstanceId)
      .map(member=>({group,member})))[0]
    :null;
  const primary=forced
    ??candidates.find(({member})=>member.instance.id===s.activeGemInstanceId)
    ??candidates[0]??null;
  const mainGroup=primary?.group??null;
  const mainMember=primary?.member??null;
  const mainItem=mainGroup?rawEquipment[mainGroup.equipmentSlot]:null;
  const mainDefinition=mainMember?.definition??null;
  const mainSkill=mainDefinition?skillForId(mainDefinition.id):null;

  const equipmentReason=slot=>inactiveEquipment[slot]
    ?'装备暂停：'+inactiveEquipment[slot].reason:'';
  const memberReason=(group,member)=>{
    const paused=equipmentReason(group.equipmentSlot);
    if(paused)return paused;
    const skill=skillForId(member.definition?.id);
    const persistentStatus=stats?.persistentSkillStatus?.[member.instance?.id];
    if(persistentStatus&&!persistentStatus.active)
      return persistentStatus.pauseReason||'已停用';
    return (skill?skillWeaponReason(skill,activeEquipment):'')
      ||gemRequirementReason(s,member.definition.id,stats,member.instance?.level);
  };
  const mainReason=!mainMember?'尚未镶嵌主技能':memberReason(mainGroup,mainMember);
  const mainActive=Boolean(mainMember&&!mainReason);

  // Equipment-granted supports from every equipped item. Only the
  // main item's grants can apply to the main skill; the rest are
  // reported with their own status instead of silently vanishing.
  const grants=[];
  for(const [slot,item] of Object.entries(rawEquipment)){
    if(!item)continue;
    const entries=[...itemSupportGems(item).map(entry=>({...entry,sourceKind:'affix'})),
      ...(itemSocketedLines(item)?.supports??[]).map(entry=>({
        id:entry.id,level:entry.level,source:entry.source,scope:entry.scope,sourceKind:'unique'}))];
    for(const entry of entries){
      grants.push({...entry,equipmentSlot:slot,itemId:item.id,
        appliesToMain:Boolean(mainItem&&item.id===mainItem.id),reason:''});
    }
  }
  const grantOutcomes=new Map();

  const instances=[];
  const active=[],activeSocketIndexes=[];
  let matched=mainMember&&socketColorMatches(
    mainItem?.sockets?.colors?.[mainMember.socketIndex],mainDefinition)?1:0;

  for(const group of groups){
    const item=rawEquipment[group.equipmentSlot];
    const isMainGroup=group===mainGroup;
    const targets=[...group.active,...group.persistent]
      .filter(member=>member.instance&&member.definition);
    // Socketed actives/persistents: main, non-main, or truly paused.
    for(const member of group.members){
      if(!member.instance||!member.definition||isSupportDefinition(member.definition))continue;
      const isMain=isMainGroup&&member===mainMember;
      const reason=isMain?mainReason:memberReason(group,member);
      instances.push({
        instanceId:member.instance.id,definitionId:member.definition.id,
        equipmentSlot:group.equipmentSlot,itemId:group.itemId,
        socketIndex:member.socketIndex,linkGroupStart:group.start,
        role:isPersistentDefinition(member.definition)?'persistent':'active',
        isMainGroup,status:isMain?(mainActive?'main':'inactive')
          :reason?'inactive':'non-main',
        reason:isMain?(mainActive?'':mainReason):reason||'非主连组',
      });
    }
    // Support candidates: manual gems in the group, cross-item
    // supports (The Squire / Uul-Netol's Vow) and this item's grants.
    const rawCandidates=[];
    const candidatesForGroup=[];
    const addCandidate=(candidate)=>{
      const {definition}=candidate;
      let reason='';
      if(equipmentReason(group.equipmentSlot))reason=equipmentReason(group.equipmentSlot);
      else if(candidate.grant&&!item?.sockets?.colors?.length)reason='尚未开孔';
      else if(!targets.length)reason='未连接主动技能';
      else{
        const compatible=targets.filter(target=>
          (!candidate.grant||socketedSupportApplies(candidate.grant.scope,target.definition))&&
          supportCompatible(definition,target.definition,expandedTypes.get(target),activeEquipment));
        if(!compatible.length)
          reason=isMainGroup?'不支持当前主技能':'不支持连组技能';
        else if(isMainGroup&&!mainActive)reason='主技能暂停：'+mainReason;
        else if(!compatible.some(target=>!memberReason(group,target))){
          const targetReason=memberReason(group,compatible[0]);
          reason=(isMainGroup?'主技能暂停：':'连组技能暂停：')+targetReason;
        }
      }
      if(!reason&&(!candidate.grant||candidate.grant.sourceKind==='affix'))
        reason=gemRequirementReason(s,definition.id,stats,
          candidate.instance?.level??candidate.level);
      candidatesForGroup.push({...candidate,reason});
    };
    for(const member of group.members){
      if(member.instance&&isSupportDefinition(member.definition))
        rawCandidates.push({kind:'manual',member,definition:member.definition,
          instance:member.instance,level:resolveGemLevel(member.definition.id,member.instance.level+(member.levelBonus||0),stats??{},true).level,
          socketIndex:member.socketIndex,equipmentSlot:group.equipmentSlot});
    }
    for(const member of group.supports){
      if(member.sourceKind==='cross'&&member.instance&&member.definition)
        rawCandidates.push({kind:'cross',member,definition:member.definition,
          instance:member.instance,level:resolveGemLevel(member.definition.id,member.instance.level+(member.levelBonus||0),stats??{},true).level,
          socketIndex:member.socketIndex,equipmentSlot:member.equipmentSlot});
    }
    for(const grant of grants.filter(entry=>entry.itemId===group.itemId)){
      const definition=grant.id===CRAB_TOTEM_DEFINITION.id
        ?CRAB_TOTEM_DEFINITION:gemDefinition(grant.id)??gems.get(grant.id);
      if(definition)rawCandidates.push({kind:'grant',grant,definition,
        instance:null,level:grant.level,socketIndex:group.start,
        equipmentSlot:group.equipmentSlot});
    }
    // Type-adding supports chain: Blastchain Mine makes the skill
    // RemoteMined, which then admits Minefield. Expand each target's
    // skill types through eligible PoB supports in the group before
    // judging compatibility, mirroring the runtime resolver.
    const expandedTypes=new Map();
    for(const target of targets){
      const {skill,activeSource,skillTypes}=targetSkillTypes(target.definition);
      const types=new Set(skillTypes);
      if(skill){
        let grew=true;
        while(grew){
          grew=false;
          for(const candidate of rawCandidates){
            const source=GEM_LEVEL_DATA[candidate.definition.id];
            if(!source?.sourceSkillDefinition?.support)continue;
            if(!pobSupportEligible(source,[...types],
              {...activeSource,...equippedWeaponInfo(activeEquipment)}))continue;
            for(const type of source.addSkillTypes??[])
              if(!types.has(type)){types.add(type);grew=true;}
          }
        }
      }
      expandedTypes.set(target,[...types]);
    }
    for(const candidate of rawCandidates)addCandidate(candidate);
    // Dedupe eligible same-effect supports, highest level wins;
    // ties keep the manually socketed gem (and its quality).
    const kindRank={manual:0,cross:1,grant:2};
    const winners=new Map();
    for(const candidate of candidatesForGroup){
      if(candidate.reason)continue;
      const key=supportEffectKey(candidate.definition.id);
      const previous=winners.get(key);
      if(!previous||candidate.level>previous.level||
        (candidate.level===previous.level&&
          kindRank[candidate.kind]<kindRank[previous.kind]))
        winners.set(key,candidate);
    }
    for(const candidate of candidatesForGroup){
      const winner=winners.get(supportEffectKey(candidate.definition.id));
      let {reason}=candidate;
      if(!reason&&winner!==candidate){
        const winnerLabel={manual:'手动宝石',cross:'跨装备宝石',grant:'装备授予'}[winner.kind];
        reason=winner.level>candidate.level
          ?`同名辅助已由更高等级的${winnerLabel}生效（${winner.level} 级）`
          :`同名辅助已由${winnerLabel}生效`;
      }
      const isWinner=!reason&&winner===candidate;
      if(candidate.grant){
        const outcome=grantOutcomes.get(candidate.grant)??[];
        outcome.push({isMainGroup,isWinner,reason});
        grantOutcomes.set(candidate.grant,outcome);
        instances.push({
          instanceId:null,definitionId:candidate.definition.id,
          equipmentSlot:group.equipmentSlot,itemId:group.itemId,
          socketIndex:null,linkGroupStart:group.start,role:'support',
          sourceKind:'grant',isMainGroup,
          status:isWinner?(isMainGroup?'active':'non-main'):'inactive',
          reason:isWinner?(isMainGroup?'':'非主连组'):reason,
        });
        continue;
      }
      if(isWinner&&isMainGroup){
        active.push(candidate.definition.id);
        activeSocketIndexes.push(candidate.socketIndex);
        const color=rawEquipment[candidate.equipmentSlot]?.sockets?.colors?.[candidate.socketIndex];
        if(socketColorMatches(color,candidate.definition))matched++;
      }
      instances.push({
        instanceId:candidate.instance.id,definitionId:candidate.definition.id,
        equipmentSlot:candidate.equipmentSlot,itemId:candidate.member.itemId??group.itemId,
        socketIndex:candidate.socketIndex,linkGroupStart:group.start,
        role:'support',via:candidate.kind==='cross'?'cross':undefined,
        isMainGroup,status:isWinner?(isMainGroup?'active':'non-main'):'inactive',
        reason:isWinner?(isMainGroup?'':'非主连组'):reason,
      });
    }
  }
  // Grants on items with no socket group at all (unopened sockets)
  // still report why they cannot apply.
  for(const grant of grants){
    if(grantOutcomes.has(grant))continue;
    const item=rawEquipment[grant.equipmentSlot];
    grant.reason=equipmentReason(grant.equipmentSlot)
      ||(!item?.sockets?.colors?.length?'尚未开孔':'未连接主动技能');
    instances.push({
      instanceId:null,definitionId:grant.id,equipmentSlot:grant.equipmentSlot,
      itemId:grant.itemId,socketIndex:null,linkGroupStart:null,role:'support',
      sourceKind:'grant',isMainGroup:false,status:'inactive',reason:grant.reason,
    });
  }
  for(const [grant,outcomes] of grantOutcomes){
    const mainOutcome=outcomes.find(outcome=>outcome.isMainGroup);
    if(mainOutcome){
      grant.appliesToMain=true;
      grant.reason=mainOutcome.isWinner?'':mainOutcome.reason;
    }else{
      grant.appliesToMain=false;
      grant.reason=outcomes.some(outcome=>outcome.isWinner)
        ?'非主连组':outcomes[0].reason;
    }
  }
  const inactiveInstances=instances.filter(entry=>
    entry.role==='support'&&entry.status==='inactive');
  const inactive=[...new Set(inactiveInstances.map(entry=>entry.definitionId))];
  const inactiveReasons={};
  for(const entry of inactiveInstances)
    inactiveReasons[entry.definitionId]??=entry.reason;
  return {
    colors:mainItem?.sockets?.colors?[...mainItem.sockets.colors]:[],
    links:mainGroup?.indexes.length??0,
    linkedIndexes:mainGroup?[...mainGroup.indexes]:[],
    activeSocketIndexes,
    mainSocketIndex:mainMember?.socketIndex??null,
    mainDefinitionId:mainDefinition?.id??null,
    mainInstanceId:mainMember?.instance.id??null,
    mainEquipmentSlot:mainGroup?.equipmentSlot??null,
    mainItemId:mainGroup?.itemId??null,
    mainActive,mainReason,active,inactive,inactiveReasons,matched,grants,
    instances,
    groups:groups.map(group=>({
      equipmentSlot:group.equipmentSlot,itemId:group.itemId,start:group.start,
      indexes:[...group.indexes],isMainGroup:group===mainGroup,
      activeDefinitionIds:[...group.active,...group.persistent]
        .filter(member=>member.instance).map(member=>member.definition?.id),
    })),
  };
}
export function effectiveSupports(s,layout=socketInfo(s)){
  const linked=[];
  const seen=new Set();
  for(const id of layout.active){
    const key=supportEffectKey(id);
    if(seen.has(key))continue;
    seen.add(key);linked.push(id);
  }
  for(const grant of layout.grants){
    if(grant.reason||grant.appliesToMain===false)continue;
    const key=supportEffectKey(grant.id);
    if(seen.has(key))continue;
    seen.add(key);linked.push(grant.id);
  }
  return linked;
}
export function socketHint(s,layout=socketInfo(s)){
  if(!layout.mainDefinitionId)
    return '尚未镶嵌主技能，请把主动技能石装入任意装备的连孔组。';
  if(!layout.mainActive)return '主技能暂停：'+layout.mainReason+'。';
  if(layout.inactive.length)return '请检查已连孔的数量、颜色和辅助与主技能的兼容性。';
  return '';
}
// Socket count/link/colour changes go through currency crafting
// (jeweller/fusing/chromatic orbs on the forge page) only; there is
// no deterministic add/link/paint channel.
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
