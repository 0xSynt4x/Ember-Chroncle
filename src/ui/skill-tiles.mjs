// Gem card tooltip shared by hover/shop; the skill catalog is deleted
// (2026-12-30), the stash skill tab keeps only the gem warehouse.
import {skillWeaponReason} from '../skills/skill-data.mjs';
import {gemProgress,gemXpForLevel,gemTrainingCap,gemEquipmentStats,gemLevelInfo,supportSource} from '../core/systems.mjs';
import {socketInfo,socketHint} from '../items/sockets.mjs';
import {gemBodyLevel,gemRequirementReason,gemRequirements} from '../skills/gem-levels.mjs';
import {equippedGemGroups} from '../skills/gem-loadout.mjs';
import {gemDisplayModel,gemTagZh,requirementMetaHtml,gemXpBarHtml} from './gem-display.mjs';
import {gemIcon} from './poe-icon.mjs';
import {escHtml as esc} from '../core/util.mjs';

const tagZh=gemTagZh;
const ATTR_COLORS={strength:'#e05252',dexterity:'#4caf6d',intelligence:'#4a7fd4'};
const colorOf=(gem,required)=>{
  const req=required??{};
  const top=[['strength',req.strength||0],['dexterity',req.dexterity||0],['intelligence',req.intelligence||0]]
    .sort((a,b)=>b[1]-a[1])[0];
  if(top[1]>0)return ATTR_COLORS[top[0]];
  const tags=gem.tags||[];
  if(tags.includes('力量')||tags.includes('strength'))return ATTR_COLORS.strength;
  if(tags.includes('敏捷')||tags.includes('dexterity'))return ATTR_COLORS.dexterity;
  if(tags.includes('智慧')||tags.includes('intelligence'))return ATTR_COLORS.intelligence;
  return '#cfc8b4';
};
const skillReason=(s,skill,stats)=>s.level<skill.unlockLevel?'角色 等级'+skill.unlockLevel+' 解锁':skillWeaponReason(skill,{weapon:s.equipment.weapon})||gemRequirementReason(s,skill.id,stats);

import {supportReasonFor,supportEffectLine} from '../skills/support-effects.mjs';
export {supportReasonFor,supportEffectLine};

const socketedRoleIds=(s,role)=>new Set(equippedGemGroups(s).flatMap(group=>
  group[role==='support'?'supports':role].map(member=>member.definition?.id).filter(Boolean)));
// Instance-level pause: a support is paused only when every socketed
// instance of it is inactive (a duplicate loser beside a winner, or a
// copy supporting another skill, does not pause the tile).
export const supportPaused=(layout,id)=>{
  const entries=(layout.instances??[]).filter(entry=>
    entry.role==='support'&&entry.definitionId===id&&entry.instanceId);
  return entries.length?entries.every(entry=>entry.status==='inactive')
    :layout.inactive.includes(id);
};

// Structured gem card: header, tag chips, requirement/cost meta,
// description, stat lines, quality effect, status. All numbers come
// from gem-display.mjs at the gem's effective level and quality.

export function gemTileTip(s,gem,kind,icon=()=>'',playerStats){
  const projection=gemProgress(s,gem.id),q=s.gemQuality[gem.id]||0;
  const p={level:gemBodyLevel(s,gem.id),xp:projection.xp};
  const main=kind==='skill';
  const selected=main?socketedRoleIds(s,'active').has(gem.id):socketedRoleIds(s,'support').has(gem.id);
  const trial=main||selected?s:{...s,supports:[...s.supports,gem.id]};
  const stats=playerStats??gemEquipmentStats(trial),layout=socketInfo(trial,playerStats);
  const info=gemLevelInfo(trial,gem.id,stats,layout);
  const source=main?null:supportSource(trial,gem.id,stats,layout);
  const grant=source?.grant;
  // An equipment grant that wins over the manual gem sets the level
  // the card describes; the manual gem's own level would mislead.
  const level=grant?source.level:info.level;
  const bonus=grant?0:info.bonus;
  const required=gemRequirements(gem.id,p.level,stats);
  // Persistent/definition-shaped gems may lack tags/unlockLevel; the
  // display model fills them from the level data.
  const model=gemDisplayModel(gem.id,{level,requirementLevel:grant?level:p.level,quality:q,name:gem.name,description:gem.description,tags:gem.tags});
  const normalized={...gem,tags:model?.tags?.length?model.tags:(gem.tags||[]),
    unlockLevel:gem.unlockLevel??model?.requirements.level??1};
  const reason=kind==='skill'?skillReason(s,normalized,playerStats):supportReasonFor(s,normalized,undefined,playerStats);
  const pauseReason=main&&selected&&!reason?skillWeaponReason(normalized,trial.equipment):'';
  const inactive=!main&&supportPaused(layout,gem.id);
  const status=reason&&!/^(角色 )?等级\d+ 解锁$/.test(reason)&&!/^(角色 等级|力量 |敏捷 |智慧 )/.test(reason)?reason
    :pauseReason?`已暂停：${pauseReason}`
    :inactive?`${selected?'已暂停':'连接后将暂停'} · ${socketHint(trial,layout)}`
    :selected?(main?'已装配':'已连接'):'';
  const tags=model?.tags?.length?model.tags:['通用'];
  const chips=tags.map(tag=>`<span class="gem-chip">${esc(tagZh(tag))}</span>`).join('');
  const meta=requirementMetaHtml(model,{level:s.level,strength:stats.strength,dexterity:stats.dexterity,intelligence:stats.intelligence},esc);
  const description=model?.description||'';
  const statLines=model?.statLines||[];
  const qualityLines=model?.qualityLines||[];
  const trainingCap=gemTrainingCap(gem.id);
  const nextReason=p.level<trainingCap&&p.xp>=gemXpForLevel(p.level)
    ?gemRequirementReason(s,gem.id,playerStats,p.level+1):'';
  return `<div class="gem-card">
    <div class="hover-name" style="color:${colorOf(normalized,required)}">${gemIcon(gem.id)||icon(gem.icon)}${esc(gem.name)}<span class="gem-card-level">等级${level}${bonus?` (${p.level}${bonus>0?'+':''}${bonus})`:''}${q?` · 品质 ${q}%`:''}</span></div>
    <div class="gem-chips">${chips}</div>
    ${meta}
    ${description?`<p class="gem-effect">${esc(description)}</p>`:''}
    ${statLines.length?`<p class="gem-effect">${statLines.map(esc).join('<br>')}</p>`:''}
    ${qualityLines.length?`<div class="gem-card-note">${qualityLines.map(esc).join('<br>')}</div>`:''}
    ${grant?`<div class="gem-card-note">装备词缀授予 · 固定等级${grant.level}</div>`:''}
    ${nextReason?`<div class="gem-card-note">暂缓升级：${esc(nextReason)}</div>`:''}
    ${status?`<div class="gem-card-status">${esc(status)}</div>`:''}
    ${grant?'':gemXpBarHtml(p,trainingCap)}
  </div>`;
}
