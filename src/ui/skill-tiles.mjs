// Active entries open a read-only preview. Support entries keep their link action.
import {SKILLS,SUPPORTS} from '../core/data.mjs';
import {skillWeaponReason} from '../skills/skill-data.mjs';
import {gemProgress,gemXpForLevel,gemTrainingCap,gemEquipmentStats,gemLevelInfo,effectiveGemLevel,supportSource} from '../core/systems.mjs';
import {socketInfo,socketHint} from '../items/sockets.mjs';
import {gemRequirementReason,gemRequirements} from '../skills/gem-levels.mjs';
import {equippedGemGroups} from '../skills/gem-loadout.mjs';
import {weaponNames} from '../core/class-rules.mjs';
import {GEM_LEVEL_DATA} from '../data/gem-level-data.mjs';
import {STAT_DESC_ZH} from '../data/stat-desc-zh.mjs';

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


const STAT_TOKEN={damage:'伤害',chaos:'混沌',fire:'火焰',cold:'冰霜',lightning:'闪电',physical:'物理',elemental:'元素',spell:'法术',melee:'近战',attack:'攻击',cast:'施法',speed:'速度',critical:'暴击',strike:'打击',chance:'几率',multiplier:'倍率',life:'生命',mana:'魔力',energy:'能量',shield:'护盾',maximum:'最大',minimum:'最小',added:'附加',global:'全局',base:'基础',skill:'技能',gem:'宝石',level:'等级',duration:'持续时间',effect:'效果',area:'范围',of:'',projectile:'投射物',minion:'召唤物',totem:'图腾',trap:'陷阱',mine:'地雷',ailment:'异常',bleeding:'流血',poison:'中毒',ignite:'点燃',burning:'燃烧',chilled:'冰缓',enemies:'敌人',vs:'对',against:'对',while:'时',on:'',full:'满血',hit:'击中',hits:'击中',kill:'击杀',killing:'击杀',blow:'',target:'目标',per:'每',charge:'充能',charges:'充能',resistance:'抗性',resistances:'抗性',accuracy:'命中',rating:'值',movement:'移动',throwing:'投掷',accuracy_rating:'命中值',leech:'偷取',gain:'获得',regen:'回复',recovery:'恢复',cooldown:'冷却',cost:'消耗',reservation:'保留',efficiency:'效率',aura:'光环',curse:'诅咒',hex:'诅咒',brand:'烙印',warcry:'战吼',slam:'重击',stun:'眩晕',knockback:'击退',chain:'连锁',fork:'分叉',pierce:'穿透',repeat:'重复',additional:'额外',number:'数量',allowed:'上限',radius:'半径',aggro:'仇恨',larger:'更大',defensive:'防御',stance:'姿态',taken:'承受',near:'附近',you:'你',recent:'新召唤',wakened:'觉醒',fury:'狂怒',ghost:'幻灵',ghosts:'幻灵',phantasm:'幻灵',grant:'赋予',to:'',from:'来自',support:'',final:'More',deal:'造成',no:'不',cannot:'无法',inflict:'施加',status:'状态',ailments:'异常',is:'',can:'可',own:'拥有',show:'显示',average:'平均',instead:'代替',dps:'DPS',quality:'品质',display:'显示',remote:'远程',mined:'地雷',by:'',disable:'禁用',if:'若',under:'低于',enemy:'敌人',all:'全部',non:'非',damaging:'伤害',over:'持续',time:'时间',rapid:'快速',decay:'衰减',better:'强化',unbound:'无拘',controlled:'受控',destruction:'毁灭',multicast:'多重施法',multiple:'多重',lesser:'次级',inspiration:'启迪',righteous:'正义',lose:'失去',threshold:'阈值',use:'使用',sentinels:'哨兵',have:'拥有',random:'随机',templar:'圣堂',puppet:'傀儡',master:'主人',buff:'增益',parent:'本体',ms:'毫秒',focussed:'专注',focused:'专注',focus:'专注',deathmark:'死亡印记',instability:'不稳定',per_minute:'每分钟',minute:'分钟',second:'秒',infernal:'炼狱',legion:'军团',minions:'召唤物',burning_effect:'燃烧效果',extra:'额外',stacks:'层',max:'最大',debilitate:'衰弱',chance_to:'几率',to_add_as:'额外转化为',add_as:'额外转化为',supported:'被辅助',elemental_damage:'元素伤害',global_chance:'几率',life_gain:'生命回复',per_target:'每目标',big:'重击',ruthless:'残暴',fortify:'护体',brutality:'残暴',void:'虚空',manipulation:'操纵',hypothermia:'低温',chance_to_bleed:'流血几率',chance_to_ignite:'点燃几率',better_ailments:'强化异常',unbound_ailments:'无拘异常',more_duration:'延长持续',reduced_duration:'缩短持续',controlled_destruction:'受控毁灭',minion_damage:'召唤物伤害',minion_maximum_life:'召唤物最大生命',trap_damage:'陷阱伤害',mine_damage:'地雷伤害',projectile_damage:'投射物伤害',melee_physical_damage:'近战物理伤害',attack_speed:'攻击速度',cast_speed:'施法速度',critical_strike_chance:'暴击率',critical_strike_multiplier:'暴击倍率',area_of_effect:'范围效果',skill_effect_duration:'技能效果持续时间',damage_over_time:'持续伤害',ailment_damage:'异常伤害',chaos_damage:'混沌伤害',fire_damage:'火焰伤害',cold_damage:'冰霜伤害',lightning_damage:'闪电伤害',physical_damage:'物理伤害',spell_damage:'法术伤害',elemental_resistance:'元素抗性',movement_speed:'移动速度',throwing_speed:'投掷速度',projectile_speed:'投射物速度',mana_cost:'魔力消耗',life_leech:'生命偷取',mana_leech:'魔力偷取',energy_shield:'能量护盾',maximum_life:'最大生命',maximum_mana:'最大魔力',maximum_energy_shield:'最大能量护盾',armour:'护甲',evasion:'闪避',block:'格挡',dodge:'躲避',suppress:'压制',exposure:'曝露',penetration:'穿透',conversion:'转化',converted:'转化',extra_damage:'额外伤害',increased:'提高',reduced:'降低',more:'More',less:'Less',faster:'更快',slower:'更慢',stronger:'更强',weaker:'更弱',higher:'更高',lower:'更低',greater:'更大',smaller:'更小',longer:'更长',shorter:'更短',warcries:'战吼',offering:'奉献',herald:'使者',banner:'旗帜',link:'链接',retaliation:'反击',vaal:'瓦尔',awakened:'觉醒',exceptional:'卓越',strength:'力量',dexterity:'敏捷',intelligence:'智慧',attribute:'属性',requirements:'需求',requirement:'需求',unlock:'解锁',available:'可用',usable:'可用',equipped:'已装备',socketed:'已镶嵌',linked:'已连接',active:'主动',passive:'被动',triggered:'触发',trigger:'触发',instant:'瞬发',channelling:'引导',channelled:'引导',blessing:'祝福',mark:'印记',arcane:'奥术',orb:'法球',blink:'闪现',travel:'位移',movement_skill:'位移技能',bow:'弓',wand:'法杖',weapon:'武器',shield_skill:'盾牌技能',dual:'双持',wielding:'持',two:'双',handed:'手',one:'单',unarmed:'空手',claw:'爪',dagger:'匕首',sword:'剑',axe:'斧',mace:'锤',staff:'长杖',sceptre:'短杖',spear:'矛',flail:'连枷',quarterstaff:'长棍',crossbow:'弩',gun:'枪',rifle:'步枪',pistol:'手枪',cannon:'炮',launcher:'发射器',grenade:'手榴弹',bomb:'炸弹',explosive:'爆炸物',arrow:'箭',bolt:'弩箭',bullet:'子弹',shell:'炮弹',missile:'导弹',rocket:'火箭',laser:'激光',beam:'光束',wave:'波',nova:'新星',blast:'爆炸',burst:'爆发',strike_skill:'打击技能',slam_skill:'重击技能',warcry_skill:'战吼技能',brand_skill:'烙印技能',totem_skill:'图腾技能',trap_skill:'陷阱技能',mine_skill:'地雷技能',minion_skill:'召唤技能',aura_skill:'光环技能',curse_skill:'诅咒技能',hex_skill:'诅咒技能',mark_skill:'印记技能',link_skill:'链接技能',banner_skill:'旗帜技能',herald_skill:'使者技能',offering_skill:'奉献技能',retaliation_skill:'反击技能',vaal_skill:'瓦尔技能',awakened_skill:'觉醒技能',exceptional_skill:'卓越技能'};
const statLabel=id=>{
  let t=id.replace(/_\+%_final$/,' More').replace(/_\+%$/,'').replace(/_%$/,'').replace(/_\+$/,'');
  const parts=t.split('_');const out=[];
  for(let i=0;i<parts.length;i++){
    const two=parts[i]+'_'+(parts[i+1]||'');
    if(STAT_TOKEN[two]!==undefined){if(STAT_TOKEN[two])out.push(STAT_TOKEN[two]);i++;}
    else if(STAT_TOKEN[parts[i]]!==undefined){if(STAT_TOKEN[parts[i]])out.push(STAT_TOKEN[parts[i]]);}
    else out.push(parts[i]);
  }
  return out.join('')||id;
};
const fmtVal=v=>String(Math.round(v*100)/100);
const pobStatLines=(gem,level)=>{
  const d=GEM_LEVEL_DATA[gem.id];if(!d?.levelRows?.length)return '';
  const row=d.levelRows[Math.min(level,d.levelRows.length)-1]||d.levelRows[0];
  const vals=row.statValues||{};const lines=[];const used=new Set();
  for(const [id,v] of Object.entries(vals)){
    if(used.has(id)||!v)continue;
    const tpl=STAT_DESC_ZH[id];
    if(tpl){
      let text=tpl.replace(/\{0(?::\+d)?\}/g,fmtVal(v));
      if(/\{1/.test(text)){
        const pair=Object.entries(vals).find(([k2])=>k2!==id&&STAT_DESC_ZH[k2]===tpl);
        if(pair){text=text.replace(/\{1(?::\+d)?\}/g,fmtVal(pair[1]));used.add(pair[0]);}
        else text=text.replace(/\{1(?::\+d)?\}/g,fmtVal(v));
      }
      lines.push(text);
    }else{
      const pct=/_\+%|_%$|permyriad/.test(id);
      lines.push(`${statLabel(id)} ${v>0?'+':''}${fmtVal(v)}${pct?'%':''}`);
    }
    used.add(id);
  }
  if(row.manaMultiplier)lines.push(`魔力倍率 ${row.manaMultiplier}%`);
  return lines.join('；');
};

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
  const status=reason&&!/^(角色 )?Lv\.\d+ 解锁$/.test(reason)&&!/^(角色 Lv\.|力量 |敏捷 |智慧 )/.test(reason)?reason
    :pauseReason?`已暂停：${pauseReason}`
    :inactive?`${selected?'已暂停':'连接后将暂停'} · ${socketHint(trial,layout)}`
    :selected?(main?'已装配':'已连接'):'';
  const rawEffect=main?gem.description
    :grant||!inactive?supportEffectLine(s,gem,stats):gem.description;
  let effect=/[A-Za-z]{4}/.test(rawEffect||'')?supportEffectLine(s,gem,stats):rawEffect;
  const pob=pobStatLines(gem,gem.level||1);
  if(pob&&!/^Lv\.\d+$/.test(effect||''))effect=[effect,pob].filter(Boolean).join(' ');
  if(/^Lv\.\d+$/.test(effect||''))effect=[gem.description,pobStatLines(gem,gem.level||1)].filter(Boolean).join(' ');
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
  const ariaReason=reason&&!/^(角色 )?Lv\.\d+ 解锁$/.test(reason)?reason:'';
  const status=kind==='skill'?(selected?'已装配':'未装配'):(selected?'已连接':'辅助宝石');
  return `<button class="gem-tile ${kind} ${selected?'selected':''} ${locked?'locked':''}" style="--skill-color:${color}" data-action="${kind==='skill'?'gem-preview':kind}" data-id="${gem.id}" data-gem-tile="${gem.id}" data-gem-tags="${esc(gem.tags.join('|'))}" ${kind==='skill'?`data-equipped="${selected}"`:''} aria-label="${label}，${status}，等级 ${level}${ariaReason?`，${ariaReason}`:''}${pauseReason?`，已装配实例暂停：${pauseReason}`:''}，点按查看详情" ${kind==='skill'?'':`aria-pressed="${selected}"`} ${preview?'aria-haspopup="dialog"':''}>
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
  return `    ${pausedNote}<details class="skill-catalog"><summary>技能目录（Wiki）</summary>${grants?`<p class="muted">装备词缀辅助 · ${grants}</p>`:''}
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
