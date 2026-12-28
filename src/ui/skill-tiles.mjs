// Active entries open a read-only preview. Support entries keep their link action.
import {SKILLS,SUPPORTS} from '../core/data.mjs';
import {skillWeaponReason} from '../skills/skill-data.mjs';
import {gemProgress,gemXpForLevel,gemTrainingCap,gemEquipmentStats,gemLevelInfo,effectiveGemLevel,supportSource} from '../core/systems.mjs';
import {socketInfo,socketHint} from '../items/sockets.mjs';
import {gemRequirementReason,gemRequirements} from '../skills/gem-levels.mjs';
import {equippedGemGroups} from '../skills/gem-loadout.mjs';
import {gemDisplayModel,gemTagZh,requirementLine} from './gem-display.mjs';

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

// Structured gem card: header, tag chips, requirement/cost meta,
// description, stat lines, quality effect, status. All numbers come
// from gem-display.mjs at the gem's effective level and quality.

export function gemTileTip(s,gem,kind,icon=()=>'',playerStats){
  const p=gemProgress(s,gem.id),q=s.gemQuality[gem.id]||0;
  const main=kind==='skill';
  const selected=main?socketedRoleIds(s,'active').has(gem.id):socketedRoleIds(s,'support').has(gem.id);
  const trial=main||selected?s:{...s,supports:[...s.supports,gem.id]};
  const stats=playerStats??gemEquipmentStats(trial),layout=socketInfo(trial,playerStats);
  const {level,bonus}=gemLevelInfo(trial,gem.id,stats,layout);
  const grant=main?null:supportSource(trial,gem.id,stats,layout)?.grant;
  const required=gemRequirements(gem.id,p.level,stats);
  // Persistent/definition-shaped gems may lack tags/unlockLevel; the
  // display model fills them from the level data.
  const model=gemDisplayModel(gem.id,{level,quality:q,name:gem.name,description:gem.description,tags:gem.tags});
  const normalized={...gem,tags:model?.tags?.length?model.tags:(gem.tags||[]),
    unlockLevel:gem.unlockLevel??model?.requirements.level??1};
  const reason=kind==='skill'?skillReason(s,normalized,playerStats):supportReasonFor(s,normalized,undefined,playerStats);
  const pauseReason=main&&selected&&!reason?skillWeaponReason(normalized,trial.equipment):'';
  const inactive=!main&&layout.inactive.includes(gem.id);
  const status=reason&&!/^(角色 )?等级\d+ 解锁$/.test(reason)&&!/^(角色 等级|力量 |敏捷 |智慧 )/.test(reason)?reason
    :pauseReason?`已暂停：${pauseReason}`
    :inactive?`${selected?'已暂停':'连接后将暂停'} · ${socketHint(trial,layout)}`
    :selected?(main?'已装配':'已连接'):'';
  const tags=model?.tags?.length?model.tags:['通用'];
  const chips=tags.map(tag=>`<span class="gem-chip">${esc(tagZh(tag))}</span>`).join('');
  const meta=model?[requirementLine(model.requirements),...model.metaLines].join(' · '):'';
  const description=model?.description||'';
  const statLines=model?.statLines||[];
  const qualityLines=model?.qualityLines||[];
  const trainingCap=gemTrainingCap(gem.id);
  const nextReason=p.level<trainingCap&&p.xp>=gemXpForLevel(p.level)-1
    ?gemRequirementReason(s,gem.id,playerStats,p.level+1):'';
  const unmet=[
    ['需求等级',(required.level||normalized.unlockLevel)>s.level?required.level||normalized.unlockLevel:0],
    ['力量',required.strength>(stats.strength??0)?required.strength:0],
    ['敏捷',required.dexterity>(stats.dexterity??0)?required.dexterity:0],
    ['智慧',required.intelligence>(stats.intelligence??0)?required.intelligence:0],
  ].filter(([,v])=>v>0);
  return `<div class="gem-card">
    <div class="hover-name" style="color:${colorOf(normalized,required)}">${icon(gem.icon)}${esc(gem.name)}<span class="gem-card-level">等级${level}${bonus?` (${p.level}${bonus>0?'+':''}${bonus})`:''}${q?` · 品质 ${q}%`:''}</span></div>
    <div class="gem-chips">${chips}</div>
    ${meta?`<div class="gem-card-note">${esc(meta)}</div>`:''}
    ${description?`<p class="gem-effect">${esc(description)}</p>`:''}
    ${statLines.length?`<p class="gem-effect">${statLines.map(esc).join('<br>')}</p>`:''}
    ${qualityLines.length?`<div class="gem-card-note">${qualityLines.map(esc).join('<br>')}</div>`:''}
    ${unmet.length?`<div class="gem-stats gem-stats-unmet">${unmet.map(([l,v])=>`<span><b>${v}</b><small>${l}</small></span>`).join('')}</div>`:''}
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
    <span class="gem-tile-icon">${icon(gem.icon)}</span><span class="gem-tile-level" data-gem-level="${gem.id}">${level}</span>
  </button>`;
}
export function renderSkillTiles(s,{icon,ruleChip,stats=gemEquipmentStats(s)}){
  const layout=socketInfo(s,stats);
  const level=id=>effectiveGemLevel(s,id,stats,layout);
  const detail=globalThis.matchMedia?.('(pointer:coarse)').matches?'点按看效果':'悬停看详情';
  const grants=layout.grants.map((grant,index)=>
    `<span data-support-grant="${index}">${esc(supportGrantText(s,grant,stats,layout))}</span>`
  ).join('、');
  const pausedNote=layout.inactive.length?`<p class="notice">${layout.inactive.length} 项辅助暂停。${socketHint(s,layout)}</p>`:'';
  const colorRank=gem=>{const r=gemRequirements(gem.id,1,stats);
    const top=Math.max(r.strength||0,r.dexterity||0,r.intelligence||0);
    if(top>0)return (r.strength||0)===top?0:(r.dexterity||0)===top?1:2;
    const t=gem.tags||[];
    return t.includes('strength')||t.includes('力量')?0:t.includes('dexterity')||t.includes('敏捷')?1:t.includes('intelligence')||t.includes('智慧')?2:3;};
  const sorted=items=>[...items].sort((a,b)=>colorRank(a)-colorRank(b)||(a.unlockLevel||0)-(b.unlockLevel||0)||a.name.localeCompare(b.name,'zh'));
  const categories=items=>[...new Set(items.flatMap(gem=>gem.tags))].sort();
  const categoryOptions=items=>categories(items).map(tag=>`<option value="${esc(tag)}">${esc(tagZh(tag))}</option>`).join('');
  return `    ${pausedNote}<details class="skill-catalog"><summary>技能目录（百科）</summary>${grants?`<p class="muted">装备词缀辅助 · ${grants}</p>`:''}
    <div class="toolbar skill-codex-tools" data-codex-kind="skill"><h2>主动技能目录</h2><input id="skill-codex-search" class="codex-search" type="search" placeholder="搜索名称或标签" aria-label="搜索主动技能"><select id="skill-codex-category" class="codex-category" aria-label="主动技能分类"><option value="">全部分类</option>${categoryOptions(SKILLS)}</select><span class="muted">${SKILLS.length} 种 · 武器限定 · 详情预览 · ${detail}</span></div>
    <div class="card-grid gem-grid gem-tiles">${sorted(SKILLS).map(k=>gemTile(s,k,'skill',icon,level(k.id),false,stats)).join('')}</div>
    <div class="toolbar skill-codex-tools" data-codex-kind="support"><h2>辅助宝石目录</h2><input id="support-codex-search" class="codex-search" type="search" placeholder="搜索名称或标签" aria-label="搜索辅助宝石"><select id="support-codex-category" class="codex-category" aria-label="辅助宝石分类"><option value="">全部分类</option>${categoryOptions(SUPPORTS)}</select><span class="muted">已装配 ${socketedRoleIds(s,'support').size} 种 · 点击连接或卸下 · ${detail}</span></div>
    <div class="card-grid gem-grid gem-tiles">${sorted(SUPPORTS).map(g=>gemTile(s,g,'support',icon,level(g.id),layout.inactive.includes(g.id),stats)).join('')}</div></details>`;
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
