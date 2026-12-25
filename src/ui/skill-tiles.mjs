// Active entries open a read-only preview. Support entries keep their link action.
import {SKILLS,SUPPORTS} from '../core/data.mjs';
import {skillWeaponReason} from '../skills/skill-data.mjs';
import {gemProgress,gemXpForLevel,gemTrainingCap,gemEquipmentStats,gemLevelInfo,effectiveGemLevel,supportSource} from '../core/systems.mjs';
import {socketInfo,socketHint} from '../items/sockets.mjs';
import {gemRequirementReason,gemRequirements} from '../skills/gem-levels.mjs';
import {equippedGemGroups} from '../skills/gem-loadout.mjs';
import {weaponNames} from '../core/class-rules.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=n=>new Intl.NumberFormat('zh-CN',{maximumFractionDigits:1}).format(n);
const TAG_ZH={strength:'力量',dexterity:'敏捷',intelligence:'智慧',support:'辅助',critical:'暴击',slam:'重击',strike:'打击',movement:'位移',low_max_level:'低等级上限',exceptional:'卓越',grants_active_skill:'授予技能',totem:'图腾',bow:'弓',chaining:'连锁',hex:'诅咒',channelling:'引导',arcane:'奥术',awakened:'觉醒',brand:'烙印',warcry:'战吼',blessing:'祝福',mark:'印记',random_element:'随机元素',link:'链接',retaliation:'反击',vaal:'瓦尔',herald:'使者',banner:'旗帜'};
const tagZh=tag=>TAG_ZH[tag]||tag;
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
const skillReason=(s,skill,stats)=>s.level<skill.unlockLevel?'角色 Lv.'+skill.unlockLevel+' 解锁':skillWeaponReason(skill,{weapon:s.equipment.weapon})||gemRequirementReason(s,skill.id,stats);
const gemRequirementText=(gem,level,stats)=>{
  const required=gemRequirements(gem.id,level,stats);
  return '需求：Lv.'+(required.level||gem.unlockLevel)+' · 力量 '+required.strength+' / 敏捷 '+required.dexterity+' / 智慧 '+required.intelligence;
};

import {supportReasonFor,supportEffectLine,supportGrantText} from '../skills/support-effects.mjs';
export {supportReasonFor,supportEffectLine};

const socketedRoleIds=(s,role)=>new Set(equippedGemGroups(s).flatMap(group=>
  group[role==='support'?'supports':role].map(member=>member.definition?.id).filter(Boolean)));

// Structured gem card: header, tag chips, stat grid, effect, status.
// Design carries the information; prose is kept to the effect line only.

const DESC_ZH=[
 [/raise the level of supported gems/,'2 级起提高被辅助宝石等级'],
 [/raise the quality of supported gems/,'2 级起提高被辅助宝石品质'],
 [/cost & reservation multiplier/,'2 级起降低被辅助宝石消耗与保留'],
 [/leech life/,'击中偷取生命'],[/leech mana/,'击中偷取魔力'],[/leech energy shield/,'击中偷取能量护盾'],
 [/penetrate enemy fire/,'击中穿透火焰抗性'],[/penetrate enemy cold/,'击中穿透冰霜抗性'],
 [/penetrate enemy lightning/,'击中穿透闪电抗性'],[/penetrate enemy elemental/,'击中穿透元素抗性'],
 [/fork into two/,'投射物分叉'],[/splash damage/,'近战溅射伤害'],[/extra traps/,'额外陷阱'],
 [/summon a totem/,'召唤图腾施放'],[/ballista totem/,'召唤弩炮图腾'],
 [/throw a mine/,'改为投掷地雷'],[/trigger a spell when it critically/,'暴击触发法术'],
 [/trigger a spell when it kills/,'击杀触发法术'],[/when you die/,'死亡时触发法术'],
 [/damage you take/,'受伤累计触发法术'],[/when you are stunned/,'眩晕时触发法术'],
 [/while channelling/,'引导时周期触发法术'],[/hex will be applied/,'击中施加诅咒'],
 [/turning them into auras/,'诅咒变为光环'],[/Inspiration Charges/,'获得启迪充能'],
 [/bleeding enemies/,'对流血敌人增伤'],[/stun enemies/,'更容易眩晕敌人'],
 [/projectile skills/,'辅助投射物技能'],[/melee attack skills/,'辅助近战攻击'],
 [/melee strike skills/,'辅助近战打击'],[/attack skills/,'辅助攻击技能'],
 [/spell skills/,'辅助法术技能'],[/area of effect/,'辅助范围技能'],
 [/create Minions|create minions/,'辅助召唤技能'],[/summon totems/,'辅助图腾技能'],
 [/throw Traps or Mines/,'辅助陷阱与地雷'],[/throw mines/,'辅助地雷技能'],[/throw traps/,'辅助陷阱技能'],
 [/channelling skill/,'辅助引导技能'],[/slam skills/,'辅助重击技能'],[/brands/,'辅助烙印技能'],
 [/cooldowns/,'辅助冷却技能'],[/reservation/,'辅助保留技能'],[/hits enemies/,'辅助击中技能'],
 [/deals damage/,'辅助伤害技能'],[/duration/,'辅助持续技能'],
];
const descZh=desc=>{for(const [re,zh] of DESC_ZH)if(re.test(desc||''))return zh;return '辅助宝石';};

export function gemTileTip(s,gem,kind,icon=()=>'',playerStats){
  const p=gemProgress(s,gem.id),q=s.gemQuality[gem.id]||0;
  const main=kind==='skill';
  const selected=main?socketedRoleIds(s,'active').has(gem.id):socketedRoleIds(s,'support').has(gem.id);
  const trial=main||selected?s:{...s,supports:[...s.supports,gem.id]};
  const stats=playerStats??gemEquipmentStats(trial),layout=socketInfo(trial,playerStats);
  const {level,bonus,cap}=gemLevelInfo(trial,gem.id,stats,layout);
  const grant=main?null:supportSource(trial,gem.id,stats,layout)?.grant;
  const required=gemRequirements(gem.id,p.level,stats);
  const reason=kind==='skill'?skillReason(s,gem,playerStats):supportReasonFor(s,gem,undefined,playerStats);
  const pauseReason=main&&selected&&!reason?skillWeaponReason(gem,trial.equipment):'';
  const inactive=!main&&layout.inactive.includes(gem.id);
  const status=reason&&reason!==`角色 Lv.${gem.unlockLevel} 解锁`&&!/^(角色 Lv\.|力量 |敏捷 |智慧 )/.test(reason)?reason
    :pauseReason?`已暂停：${pauseReason}`
    :inactive?`${selected?'已暂停':'连接后将暂停'} · ${socketHint(trial,layout)}`
    :selected?(main?'已装配':'已连接'):'';
  const rawEffect=main?gem.description
    :grant||!inactive?supportEffectLine(s,gem,stats):gem.description;
  let effect=/[A-Za-z]{4}/.test(rawEffect||'')?supportEffectLine(s,gem,stats):rawEffect;
  if(/^Lv\.\d+$/.test(effect||''))effect=gem.description||descZh(gem.description);
  const chips=(gem.tags.length?gem.tags:['通用']).map(tag=>`<span class="gem-chip">${esc(tagZh(tag))}</span>`).join('');
  const attr=(label,value)=>value?`<span class="gem-stat"><b>${value}</b><small>${label}</small></span>`:'';
  const trainingCap=gemTrainingCap(gem.id);
  const nextReason=p.level<trainingCap&&p.xp>=gemXpForLevel(p.level)-1
    ?gemRequirementReason(s,gem.id,playerStats,p.level+1):'';
  return `<div class="gem-card">
    <div class="hover-name" style="color:${colorOf(gem,required)}">${icon(gem.icon)}${esc(gem.name)}<span class="gem-card-level">Lv.${level}${bonus?` (${p.level}${bonus>0?'+':''}${bonus})`:''}</span></div>
    <div class="gem-chips">${chips}</div>
    <p class="gem-effect">${esc(effect)}</p>
    ${(()=>{const unmet=[
      ['需求等级',(required.level||gem.unlockLevel)>s.level?required.level||gem.unlockLevel:0],
      ['力量',required.strength>(stats.strength??0)?required.strength:0],
      ['敏捷',required.dexterity>(stats.dexterity??0)?required.dexterity:0],
      ['智慧',required.intelligence>(stats.intelligence??0)?required.intelligence:0],
    ].filter(([,v])=>v>0);
    return unmet.length?`<div class="gem-stats gem-stats-unmet">${unmet.map(([l,v])=>`<span><b>${v}</b><small>${l}</small></span>`).join('')}</div>`:'';})()}
    ${grant?`<div class="gem-card-note">装备词缀 ${esc(grant.source)} · 固定 Lv.${grant.level}</div>`:''}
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
  const status=kind==='skill'?(selected?'已装配':'未装配'):(selected?'已连接':'辅助宝石');
  return `<button class="gem-tile ${kind} ${selected?'selected':''} ${locked?'locked':''}" style="--skill-color:${color}" data-action="${kind==='skill'?'gem-preview':kind}" data-id="${gem.id}" data-gem-tile="${gem.id}" data-gem-tags="${esc(gem.tags.join('|'))}" ${kind==='skill'?`data-equipped="${selected}"`:''} aria-label="${label}，${status}，等级 ${level}${reason?`，${reason}`:''}${pauseReason?`，已装配实例暂停：${pauseReason}`:''}，点按查看详情" ${kind==='skill'?'':`aria-pressed="${selected}"`} ${preview?'aria-haspopup="dialog"':''}>
    <span class="gem-tile-icon">${icon(gem.icon)}</span><span class="gem-tile-name">${label}</span>
    <span class="gem-tile-meta">${status} · Lv.<span data-gem-level="${gem.id}">${level}</span></span>
    <progress data-gem-bar="${gem.id}" value="${p.level===gemTrainingCap(gem.id)?1:p.xp}" max="${gemXpForLevel(p.level)||1}"></progress>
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
  return `    ${pausedNote}${grants?`<p class="muted">装备词缀辅助 · ${grants}</p>`:''}
    <div class="toolbar skill-codex-tools" data-codex-kind="skill"><h2>主动技能目录</h2><input id="skill-codex-search" class="codex-search" type="search" placeholder="搜索名称或标签" aria-label="搜索主动技能"><select id="skill-codex-category" class="codex-category" aria-label="主动技能分类"><option value="">全部分类</option>${categoryOptions(SKILLS)}</select><span class="muted">${SKILLS.length} 种 · 武器限定 · 详情预览 · ${detail}</span></div>
    <div class="card-grid gem-grid gem-tiles">${sorted(SKILLS).map(k=>gemTile(s,k,'skill',icon,level(k.id),false,stats)).join('')}</div>
    <div class="toolbar skill-codex-tools" data-codex-kind="support"><h2>辅助宝石目录</h2><input id="support-codex-search" class="codex-search" type="search" placeholder="搜索名称或标签" aria-label="搜索辅助宝石"><select id="support-codex-category" class="codex-category" aria-label="辅助宝石分类"><option value="">全部分类</option>${categoryOptions(SUPPORTS)}</select><span class="muted">已装配 ${socketedRoleIds(s,'support').size} 种 · 点击连接或卸下 · ${detail}</span></div>
    <div class="card-grid gem-grid gem-tiles">${sorted(SUPPORTS).map(g=>gemTile(s,g,'support',icon,level(g.id),layout.inactive.includes(g.id),stats)).join('')}</div>`;
}
export function filterSkillCodex(tools){
  const query=(tools.querySelector('.codex-search')?.value||'').trim().toLowerCase();
  const category=tools.querySelector('.codex-category')?.value||'';
  const grid=tools.nextElementSibling;
  if(!grid)return;
  grid.querySelectorAll('.gem-tile').forEach(tile=>{
    const text=tile.textContent.toLowerCase();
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
