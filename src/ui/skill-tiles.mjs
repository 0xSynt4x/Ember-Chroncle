// Active entries open a read-only preview. Support entries keep their link action.
import {SKILLS,SUPPORTS} from '../core/data.mjs';
import {skillWeaponReason} from '../skills/skill-data.mjs';
import {gemProgress,gemXpForLevel,gemTrainingCap,gemEquipmentStats,gemLevelInfo,effectiveGemLevel,supportSource} from '../core/systems.mjs';
import {socketInfo,socketHint} from '../items/sockets.mjs';
import {gemRequirementReason,gemRequirements} from '../skills/gem-levels.mjs';
import {equippedGemGroups} from '../skills/gem-loadout.mjs';
import {gemDisplayModel,gemTagZh,requirementMetaHtml} from './gem-display.mjs';
import {gemIcon} from './poe-icon.mjs';
import {post319GemVersion} from '../data/version-exclusions.mjs';
import {isGemAvailable,isSealedGemVariant} from '../skills/gem-instances.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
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

import {supportReasonFor,supportEffectLine,supportGrantText} from '../skills/support-effects.mjs';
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
  const p=gemProgress(s,gem.id),q=s.gemQuality[gem.id]||0;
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
  const model=gemDisplayModel(gem.id,{level,quality:q,name:gem.name,description:gem.description,tags:gem.tags});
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
  const nextReason=p.level<trainingCap&&p.xp>=gemXpForLevel(p.level)-1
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
  </div>`;
}
function gemTile(s,gem,kind,icon,level,paused=false,stats){
  const p=gemProgress(s,gem.id),main=kind==='skill';
  const selected=socketedRoleIds(s,main?'active':'support').has(gem.id);
  const reason=kind==='skill'?skillReason(s,gem,stats):supportReasonFor(s,gem,undefined,stats),color=colorOf(gem,gemRequirements(gem.id,p.level,stats));
  const pauseReason=kind==='skill'&&selected&&!reason?skillWeaponReason(gem,s.equipment):'';
  // Linked supports stay clickable (to unlink); a skill with an unmet weapon
  // requirement is locked even if it is the currently equipped one.
  const locked=!!reason&&!(kind==='support'&&selected);
  const preview=kind==='skill'||locked||globalThis.matchMedia?.('(pointer:coarse)').matches;
  const label=esc(gem.name)+(paused?' · 暂停':'');
  const ariaReason=reason&&!/^(角色 )?等级\d+ 解锁$/.test(reason)?reason:'';
  const status=kind==='skill'?(selected?'已装配':'未装配'):(selected?'已连接':'辅助宝石');
  // Tile shows only the icon and the level number; name/status/effect
  // live in the hover tooltip (data-gem-name keeps codex search working).
  return `<button class="gem-tile ${kind} ${selected?'selected':''} ${locked?'locked':''}" style="--skill-color:${color}" data-action="${kind==='skill'?'gem-preview':kind}" data-id="${gem.id}" data-gem-tile="${gem.id}" data-gem-name="${esc(gem.name)}" data-gem-tags="${esc(gem.tags.join('|'))}" ${kind==='skill'?`data-equipped="${selected}"`:''} aria-label="${label}，${status}，等级 ${level}${ariaReason?`，${ariaReason}`:''}${pauseReason?`，已装配实例暂停：${pauseReason}`:''}，点按查看详情" ${kind==='skill'?'':`aria-pressed="${selected}"`} ${preview?'aria-haspopup="dialog"':''}>
    <span class="gem-tile-icon">${gemIcon(gem.id)||icon(gem.icon)}</span><span class="gem-tile-level" data-gem-level="${gem.id}">${level}</span>
  </button>`;
}
export function renderSkillTiles(s,{icon,stats=gemEquipmentStats(s)}){
  // Skill-gem boundary fixed at 3.19, never to change (2026-12-30):
  // transfigured/awakened/alternate-quality and 3.20+ gems are sealed
  // and hidden from the catalog; owned/socketed copies still work via
  // the warehouse. Unavailable (discarded movement etc.) gems hide too.
  const catalogVisible=g=>isGemAvailable(g.id)&&!isSealedGemVariant(g.id)&&!post319GemVersion(g.id);
  const catalogSkills=SKILLS.filter(catalogVisible);
  const catalogSupports=SUPPORTS.filter(catalogVisible);
  const layout=socketInfo(s,stats);
  const level=id=>effectiveGemLevel(s,id,stats,layout);
  const grants=layout.grants.map((grant,index)=>
    `<span data-support-grant="${index}">${esc(supportGrantText(s,grant,stats,layout))}</span>`
  ).join('、');
  const pausedCount=new Set((layout.instances??[]).filter(entry=>entry.role==='support'&&entry.status==='inactive').map(entry=>entry.instanceId??entry.definitionId+':'+entry.equipmentSlot)).size;
  const pausedNote=pausedCount?`<p class="notice">${pausedCount} 项辅助暂停。${socketHint(s,layout)}</p>`:'';
  const colorRank=gem=>{const r=gemRequirements(gem.id,1,stats);
    const top=Math.max(r.strength||0,r.dexterity||0,r.intelligence||0);
    if(top>0)return (r.strength||0)===top?0:(r.dexterity||0)===top?1:2;
    const t=gem.tags||[];
    return t.includes('strength')||t.includes('力量')?0:t.includes('dexterity')||t.includes('敏捷')?1:t.includes('intelligence')||t.includes('智慧')?2:3;};
  const sorted=items=>[...items].sort((a,b)=>colorRank(a)-colorRank(b)||(a.unlockLevel||0)-(b.unlockLevel||0)||a.name.localeCompare(b.name,'zh'));
  const categories=items=>[...new Set(items.flatMap(gem=>gem.tags))].sort();
  const categoryOptions=items=>categories(items).map(tag=>`<option value="${esc(tag)}">${esc(tagZh(tag))}</option>`).join('');
  // Stash skill tab catalog below the gem warehouse: always visible (no fold).
  return `    ${pausedNote}<section class="skilllayout-catalog" aria-label="技能目录"><h2 class="skilllayout-catalog-title">技能目录</h2>${grants?`<p class="muted">装备词缀辅助 · ${grants}</p>`:''}
    <div class="toolbar skill-codex-tools" data-codex-kind="skill"><h2>主动</h2><input id="skill-codex-search" class="codex-search" type="search" placeholder="搜索名称或标签" aria-label="搜索主动技能"><select id="skill-codex-category" class="codex-category" aria-label="主动技能分类"><option value="">全部分类</option>${categoryOptions(catalogSkills)}</select><span class="muted">${catalogSkills.length} 种</span></div>
    <div class="card-grid gem-grid gem-tiles">${sorted(catalogSkills).map(k=>gemTile(s,k,'skill',icon,level(k.id),false,stats)).join('')}</div>
    <div class="toolbar skill-codex-tools" data-codex-kind="support"><h2>辅助</h2><input id="support-codex-search" class="codex-search" type="search" placeholder="搜索名称或标签" aria-label="搜索辅助宝石"><select id="support-codex-category" class="codex-category" aria-label="辅助宝石分类"><option value="">全部分类</option>${categoryOptions(catalogSupports)}</select><span class="muted">已装配 ${socketedRoleIds(s,'support').size}</span></div>
    <div class="card-grid gem-grid gem-tiles">${sorted(catalogSupports).map(g=>gemTile(s,g,'support',icon,level(g.id),supportPaused(layout,g.id),stats)).join('')}</div></section>`;
}
export function filterSkillCodex(tools){
  const query=(tools.querySelector('.codex-search')?.value||'').trim().toLowerCase();
  const category=tools.querySelector('.codex-category')?.value||'';
  const grid=tools.nextElementSibling;
  if(!grid)return;
  grid.querySelectorAll('.gem-tile').forEach(tile=>{
    const text=(tile.dataset.gemName||tile.textContent).toLowerCase();
    const tags=tile.dataset.gemTags||'';
    tile.hidden=!!((query&&!text.includes(query)&&!tags.toLowerCase().includes(query))||(category&&!tags.split('|').includes(category)));
  });
}
export function bindSkillCodexFilters(root){
  root.addEventListener('input',event=>{
    if(event.target.matches('.codex-search'))filterSkillCodex(event.target.closest('.skill-codex-tools'));
  });
  root.addEventListener('change',event=>{
    if(event.target.matches('.codex-category'))filterSkillCodex(event.target.closest('.skill-codex-tools'));
  });
}
// A trained gem can catch up with an item grant during combat.
export function updateGemTileEffects(s,stats,layout=socketInfo(s)){
  if(!layout.grants.length)return;
  for(const node of document.querySelectorAll('[data-support-grant]')){
    const grant=layout.grants[node.dataset.supportGrant];
    if(!grant)continue;
    const label=supportGrantText(s,grant,stats,layout);
    if(node.textContent!==label)node.textContent=label;
  }
}
