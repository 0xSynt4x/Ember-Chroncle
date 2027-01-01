import {generateItem,perform} from '../src/core/engine.mjs';
import {ITEM_BASES,applyBase} from '../src/items/item-bases.mjs';
import {makePobMod} from '../src/items/pob-mods.mjs';
import {createGemInstance,gemInventory} from '../src/skills/gem-instances.mjs';
import {GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {SKILLS,SUPPORTS,canSupport} from '../src/skills/skill-data.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {resolvePobSupportCandidates} from '../src/skills/pob-support-eligibility.mjs';
import {socketLayoutWithMainLink} from './socket-fixtures.mjs';

// Build a single active gem group from the same instance and socket contract
// used by runtime and save tests.
const supportSocketSlot=(maxSupports,preferredSlot)=>preferredSlot??(maxSupports<=2?'weapon':'body');
export function prepareSupportSockets(s,maxSupports=2,preferredSlot){
  const slot=supportSocketSlot(maxSupports,preferredSlot);
  if(!s.equipment[slot]){
    s.equipment[slot]=generateItem(s,1,'normal',slot);
  }
  const count=Math.max(2,maxSupports+1);
  const main=Object.values(s.gemInstances).find(instance=>instance.definitionId===s.skillId)
    ??createGemInstance(s,s.skillId);
  for(const item of Object.values(s.equipment)){
    if(item?.sockets?.gemIds)item.sockets.gemIds=item.sockets.gemIds.map(()=>null);
  }
  s.equipment[slot].sockets=socketLayoutWithMainLink(Array(count).fill('白'));
  s.socketSlot=slot;
  const placed=perform(s,'gem-socket',{slot,index:0,id:main.id});
  if(!placed.ok)throw Error(placed.message);
  return s;
}

export function linkSupports(s,ids){
  // A reservation/curse host is not a primary attack, so its first socket
  // may clear state.socketSlot. Keep the actual group location we prepared.
  const slot=supportSocketSlot(ids.length);
  prepareSupportSockets(s,ids.length,slot);
  for(const [offset,id] of ids.entries()){
    const instance=gemInventory(s).find(candidate=>candidate.definitionId===id)
      ??createGemInstance(s,id);
    const result=perform(s,'gem-socket',{slot,index:offset+1,id:instance.id});
    if(!result.ok)throw Error(result.message);
  }
  return s;
}

export function setGemInstanceProgress(s,definitionId,{level,xp,quality}={}){
  const instance=Object.values(s.gemInstances).find(candidate=>candidate.definitionId===definitionId);
  if(!instance)throw Error('Missing test gem instance: '+definitionId);
  if(level!==undefined)instance.level=level;
  if(xp!==undefined)instance.xp=xp;
  if(quality!==undefined)instance.quality=quality;
  const member=equippedGemGroups(s).flatMap(group=>group.members)
    .find(candidate=>candidate.instance?.id===instance.id);
  if(member){
    const result=perform(s,'gem-socket',{
      slot:member.equipmentSlot,index:member.socketIndex,id:instance.id,
    });
    if(!result.ok)throw Error(result.message);
  }
  return instance;
}

export function compatibleSkillFor(supportIds,preferredSkillId){
  const candidates=[preferredSkillId,...SKILLS.map(skill=>skill.id)].filter(Boolean);
  const unique=[...new Set(candidates)];
  const sourced=supportIds.filter(id=>GEM_LEVEL_DATA[id]?.sourceSkillDefinition?.support);
  const custom=supportIds.filter(id=>!sourced.includes(id));
  return unique.find(skillId=>{
    const levelData=GEM_LEVEL_DATA[skillId];
    const skill=SKILLS.find(candidate=>candidate.id===skillId);
    if(!levelData||!skill)return false;
    const sourceTypes=levelData.sourceSkillDefinition?.skillTypes??[];
    const resolved=resolvePobSupportCandidates(sourceTypes,sourced.map((definitionId,index)=>({
      definitionId,instanceId:'test-'+index,effectiveLevel:1,order:[index],
    })),levelData.sourceSkillDefinition);
    return resolved.length===sourced.length&&custom.every(id=>canSupport(
      SUPPORTS.find(support=>support.id===id),skill,
    ));
  })??preferredSkillId??SKILLS[0].id;
}

// High-level gem combat fixtures need legal attributes so gem requirements do
// not silently disable the build under test. Use real PoB suffixes and an
// Onyx Amulet implicit instead of bypassing the production stat calculation.
export function equipTestAttributes(s){
  const seed=s.seed;
  for(const [slot,english] of [['ring1','Iron Ring'],['ring2','Iron Ring'],['amulet','Onyx Amulet']]){
    const base=ITEM_BASES.find(entry=>entry.english===english);
    const item=generateItem(s,100,'normal',slot);
    applyBase(item,base,()=>0);
    item.rarity='rare';
    item.prefixes=[];
    item.suffixes=['Strength6','Dexterity6','Intelligence6'].map(id=>{
      const mod=makePobMod(item,id,()=>.99999);
      if(!mod)throw new Error(`Test attribute modifier unavailable: ${id} on ${english}`);
      return mod;
    });
    s.equipment[slot]=item;
  }
  s.seed=seed;
  return s;
}
