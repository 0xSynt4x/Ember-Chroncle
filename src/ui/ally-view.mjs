import {SKILLS} from '../skills/skill-data.mjs';
import {MINION_GEM_DATA} from '../data/minion-gem-data.mjs';
import {allyMode,allyCapacity,allyClock,placementDelay} from '../combat/allies.mjs';
import {minionEquipmentFor} from '../skills/minion-equipment.mjs';
import {DEFAULT_SPECTRE_ID,SPECTRE_CATALOG} from '../data/spectre-catalog.mjs';

const modes={off:'关闭',pack:'侍从小队',totem:'代施图腾'};
const kindNames={
  totem:'图腾',golem:'魔像',skeleton:'骷髅',warrior:'骷髅战士','skeleton-warrior':'骷髅战士',
  mage:'骷髅法师','skeleton-mage':'骷髅法师','skeleton-archer':'骷髅弓手',zombie:'僵尸',spectre:'幽魂',
  'sentinel-of-dominance':'支配哨兵','sentinel-of-absolution':'赦罪哨兵','sentinel-of-purity':'纯净哨兵',
  'animated-guardian':'幻化守卫','animated-weapon':'幻化武器','raging-spirit':'愤怒狂灵',
  'agony-crawler':'苦痛爬行者','holy-relic':'圣物','holy-armament':'神圣武装',
  skitterbot:'探测机兽','bow-clone':'弓箭分身',reaper:'夺魂镰',phantasm:'幻灵'
};
const divineSentinelAuraNames={
  'physical-as-fire':'圣堂光环 · 物理伤害的 15% 额外获得火焰',
  'physical-as-lightning':'圣堂光环 · 物理伤害的 15% 额外获得闪电',
  'life-regen':'圣堂光环 · 每秒回复最大生命的 1.5%',
  'mana-regen':'圣堂光环 · 魔力回复 30%（召唤物没有魔力消耗）',
  'chaos-resistance':'圣堂光环 · 混沌抗性 +23%（当前敌人没有混沌伤害）',
  'reduced-curse-effect':'圣堂光环 · 受到的诅咒效果 -50%（召唤物当前没有诅咒状态）'
};
const familyNames={
  'raise-zombie':'召唤僵尸','raise-spectre':'召唤幽魂','summon-skeletons':'召唤骷髅',
  'dominating-blow':'霸气之击','animate-guardian':'幻化守卫','animate-weapon':'幻化武器',
  'summon-raging-spirit':'召唤愤怒狂灵','herald-of-agony':'苦痛之捷','herald-of-purity':'纯净之捷',
  'blink-arrow':'闪现射击','mirror-arrow':'魅影射击','summon-chaos-golem':'混沌魔像',
  'summon-ice-golem':'寒冰魔像','summon-flame-golem':'烈焰魔像','summon-lightning-golem':'闪电魔像',
  'summon-stone-golem':'巨石魔像','summon-carrion-golem':'食腐魔像',
  'summon-holy-relic':'召唤圣物','summon-skitterbots':'召唤探测机兽',absolution:'赦罪',
  'summon-reaper':'召唤夺魂镰','holy-strike':'神圣打击'
};
const variantNames={
  slamming:'猛击',falling:'坠落',transience:'无常',archers:'弓手',mages:'法师',vaal:'瓦尔',
  inspiring:'激励',smiting:'惩击','self-reflection':'自我映照','ranged-arms':'远程武器',
  enormity:'巨大',hordes:'军团',maelstrom:'涡流',shattering:'碎裂',meteor:'陨石',
  safeguarding:'守护',conviction:'信念',scavenging:'拾荒','bombarding-clones':'轰炸分身',
  'prismatic-clones':'棱彩分身',revenants:'亡魂',eviscerating:'开膛',fire:'火焰',cold:'冰霜',
  frost:'冰霜',ice:'冰霜',lightning:'闪电',chaos:'混沌',shock:'感电',chill:'冰缓',base:''
};
const triggerNames={
  cast:'主技能施放时自动召唤','vaal-cast':'消耗瓦尔灵魂后召唤',
  'debuffed-enemy-kill':'带减益的敌人阵亡时召唤',
  'reservation-and-virulence':'保留魔力并维持毒性层数',
  'reservation-and-eligible-kill':'保留魔力并满足击杀条件时召唤',
  'cast-and-resummon':'自动召唤，阵亡后补召',
  'cast-and-attack-hit-trigger':'自动维持，攻击命中时触发',
  reservation:'保留魔力后自动维持','attack-hit':'攻击命中时触发'
};
const requirementNames={
  corpse:'附近尸体',souls:'瓦尔灵魂','selected-monster':'选中的怪物类型',
  hit:'命中','debuffed-enemy-kill':'带减益的敌人阵亡','existing-minion':'已召唤的单位',
  'equipment-item':'可幻化装备','weapon-item-or-lingering-blade':'可用武器',
  'main-hand-weapon':'主手武器','ranged-weapon-item-or-lingering-blade':'远程武器',
  'weapon-items-or-lingering-blades':'武器',reservation:'魔力保留',virulence:'毒性层数',
  'eligible-kill':'符合条件的击杀',bow:'弓','attack-hit':'攻击命中',cooldown:'冷却就绪',
  'nearby-corpse':'附近尸体'
};
const sourceRows=new Map(MINION_GEM_DATA.map(gem=>[gem.id,gem]));
const skillRows=new Map(SKILLS.map(skill=>[skill.id,skill]));
const seconds=n=>Math.ceil(Math.max(0,n)*100)/100+' 秒';
const finite=n=>Number.isFinite(Number(n));
const offeringNames={
  'flesh-offering':'血肉祭献',
  'bone-offering':'骨制祭献',
  'spirit-offering':'灵体祭献'
};
const automaticActionNames={
  'dark-pact':'黑暗交易',
  'bodyswap-sacrifice':'祭献之尸术'
};

function selectedSource(s,stats={}){
  const a=s.allies||{};
  const rawId=a.sourceSkillId??a.sourceGemId??s.skillId;
  const id=rawId==='summon'?'summon-skeletons':rawId;
  const skill=skillRows.get(s.skillId)||skillRows.get(rawId);
  const effect=stats.minionSpec??skill?.effects?.minion??skill?.effect?.minion??skill?.minion;
  const fromUnits=a.units?.find(unit=>unit?.sourceSkillId||unit?.sourceGemId);
  const unitId=fromUnits?.sourceSkillId??fromUnits?.sourceGemId;
  const unitGem=sourceRows.get(unitId==='summon'?'summon-skeletons':unitId);
  const gem=sourceRows.get(id)||sourceRows.get(effect?.sourceId)||sourceRows.get(effect?.gemId)||sourceRows.get(effect?.levelDataId);
  const selected=gem||unitGem;
  const isMinion=!!(selected||effect||a.mode==='minion'||a.sourceSkillId||a.sourceGemId);
  return {
    id,
    gem:selected,
    skill,
    effect,
    isMinion,
    name:selected?.name||skill?.name||(isMinion?'召唤物技能':''),
    family:effect?.family||a.family||selected?.sourceFamily||'',
    kind:effect?.kind||a.kind||selected?.kind||'',
    variant:effect?.variant||a.variant||selected?.variant||''
  };
}

export function hasMinionSkill(s,stats={}){return selectedSource(s,stats).isMinion;}
function displayKind(kind){return kindNames[kind]||kindNames[String(kind).toLowerCase()]||'召唤物';}
function displayFamily(family){return familyNames[family]||familyNames[String(family).toLowerCase()]||'';}
function displayVariant(variant,gem){
  if(!variant)return '';
  if(gem&&gem.variant===variant&&gem.name===variant)return gem.name;
  return variantNames[variant]||'';
}
function currentCapacity(s,stats,source){
  const allies=s.allies||{},mode=allyMode(s);
  if(mode==='minion'&&source.effect)return allyCapacity('minion',{...stats,minionSpec:source.effect});
  const values=[allies.capacity,allies.cap,allies.maxUnits,source.effect?.capacity,stats.minionCapacity,stats.minionLimit,stats.minionsAllowed];
  const explicit=values.find(value=>Number.isSafeInteger(value)&&value>=0);
  if(explicit!==undefined)return explicit;
  if(mode==='pack'||mode==='totem')return allyCapacity(mode,stats);
  return null;
}
function castCooldown(allies,now){
  const explicit=allies.castCooldownRemaining??allies.cooldownRemaining;
  if(finite(explicit)&&Number(explicit)>0)return Number(explicit);
  return Math.max(0,(Number(allies.castReadyAt)||0)-now);
}
function vaalBaseFallback(s,source,now,stats){
  const effect=source.effect,allies=s.allies||{};
  if(effect?.trigger!=='vaal-cast'||allyMode(s)!=='minion'||stats.gemLayout?.mainActive===false)return null;
  const soulCost=Number(effect.soulCost??source.gem?.pob?.levelRows?.[0]?.cost?.Soul??50);
  const soulCharges=Number(allies.soulCharges||0);
  const readyAt=Number(allies.soulReadyAt||0);
  const soulCooldown=now+1e-9>=readyAt?0:Math.max(0,readyAt-now);
  if(soulCharges>=soulCost&&!soulCooldown)return null;
  if(!['spawn','upgrade'].includes(effect.operation))return null;
  const family=effect.family||source.gem?.sourceFamily;
  const baseGem=Array.from(sourceRows.values()).find(gem=>
    gem.sourceFamily===family&&gem.variant==='base'&&gem.operation!=='upgrade',
  );
  return baseGem?{operation:effect.operation,baseGem,soulCost,soulCharges,soulCooldown}:null;
}
function reservationLine(stats){
  const reservation=stats.minionReservation;
  const suspended=stats.suspendedMinionReservation;
  if(!reservation){return suspended?'召唤预留未生效':'';}
  const manaPercent=Number(reservation.manaPercent)||0,lifePercent=Number(reservation.lifePercent)||0;
  if(!manaPercent&&!lifePercent&&!suspended)return '';
  const active=reservation.active===true&&stats.minionReservationActive!==false;
  const costs=[];
  if(manaPercent)costs.push('魔力 '+manaPercent+'%（'+Math.ceil(Number(reservation.mana)||0)+'）');
  if(lifePercent)costs.push('生命 '+Math.round(lifePercent)+'%（'+Math.ceil((Number(reservation.life)||0)*100)+'%）');
  if(active)return '召唤预留已生效 · '+costs.join(' · ');
  const reason=typeof suspended==='string'?suspended:suspended?.message||suspended?.reason||reservation.reason||reservation.message;
  const unavailable=reservation.available===false||reservation.mainActive===false||stats.gemLayout?.mainActive===false;
  const insufficientMana=Number.isFinite(Number(reservation.mana))&&Number(stats.manaCap)-Number(reservation.mana)<Number(stats.manaCost);
  const lifeLimit=Number(stats.lifeReservedPct||0)+(Number(reservation.life)||0)>.900001||stats.chaosInoculation&&lifePercent>0;
  const inferred=unavailable?'主技能未启用':insufficientMana?'魔力不足以同时支付主技能并维持预留':lifeLimit?'生命预留超过当前可用上限':'';
  return '召唤预留未生效'+(costs.length?' · 需要 '+costs.join(' · '):'')+' · '+(reason||inferred||'当前条件不满足');
}
function actionProgress(unit){
  const direct=Number(unit.actionProgress);
  if(Number.isFinite(direct))return Math.max(0,Math.min(1,direct>1?direct/100:direct));
  const interval=Number(unit.interval),timer=Number(unit.timer);
  return Number.isFinite(interval)&&interval>0&&Number.isFinite(timer)?Math.max(0,Math.min(1,timer/interval)):null;
}
function summonPauseReason(s,stats){
  if(stats.gemLayout?.mainActive===false)return '主技能暂停 · '+(stats.gemLayout.mainReason||'当前条件不满足');
  if(stats.minionReservationActive===false){
    const reservation=stats.minionReservation,suspended=stats.suspendedMinionReservation;
    const reason=typeof suspended==='string'?suspended:suspended?.message||suspended?.reason||reservation?.reason||reservation?.message;
    return '召唤预留暂停'+(reason?' · '+reason:'');
  }
  return '';
}
function automaticActionStatus(allies,units){
  const action=allies.lastAutoAction;
  if(!action||!automaticActionNames[action.skillId])return '';
  const consumed=units.find(unit=>unit.id===action.consumedUnitId);
  const consumedName=action.consumedUnitName||consumed?.nameZh||
    (consumed?.name&&/[\u3400-\u9fff]/.test(consumed.name)?consumed.name:'')||
    (consumed?displayKind(consumed.kind||consumed.family):'')||
    (Number.isSafeInteger(action.consumedUnitId)?'单位 #'+action.consumedUnitId:'');
  let target='当前敌人';
  if(action.skillId==='dark-pact')target=action.target==='skeleton-chain'
    ?'骷髅连锁'+(consumedName?' · 献祭'+consumedName:'')
    :action.target==='player'?'自身生命':target;
  else if(action.target==='minion')target='献祭召唤物'+(consumedName?' · '+consumedName:'');
  else if(action.fallback==='enemy-target')target='未找到召唤物，命中当前敌人';
  return '最近自动施放 · '+automaticActionNames[action.skillId]+' · '+target;
}
function triggerLine(s,source,capacity,now,stats){
  const allies=s.allies||{},simulation=source.gem?.idleSimulation;
  const trigger=source.effect?.trigger||simulation?.trigger||allies.trigger;
  if(!trigger)return '';
  const explicit=allies.triggerStatus;
  if(typeof explicit==='string'&&explicit)return '触发状态：'+explicit;
  if(explicit?.message)return '触发状态：'+explicit.message;
  if(explicit?.reason)return '触发状态：'+explicit.reason;
  if(trigger.startsWith('reservation')&&stats.minionReservationActive===false)return summonPauseReason(s,stats);
  const vaalFallback=vaalBaseFallback(s,source,now,stats);
  const cooldown=castCooldown(allies,now);
  if(cooldown&&!vaalFallback)return (triggerNames[trigger]||'条件触发')+' · 召唤冷却 '+seconds(cooldown);
  if(explicit?.ready===false||allies.triggerReady===false||allies.eligible===false){
    const missing=explicit?.missing||allies.missingRequirements||[];
    const labels=Array.isArray(missing)?missing.map(item=>requirementNames[item]||item):[];
    return '等待触发条件'+(labels.length?' · '+labels.join('、'):'');
  }
  let requirements=simulation?.requirements||source.effect?.conditions?.sourceRequirements||[];
  if(vaalFallback)requirements=requirements.filter(item=>item!=='souls');
  if(trigger==='reservation-and-virulence'&&Number(allies.virulence||0)<=0)return '等待毒性层数';
  const missing=[];
  const soulCost=Number(source.effect?.soulCost??source.gem?.pob?.levelRows?.[0]?.cost?.Soul??50);
  const soulCharges=Number(allies.soulCharges||0);
  if(!vaalFallback&&trigger==='vaal-cast'&&soulCharges<soulCost)missing.push('瓦尔灵魂 '+soulCharges+'/'+soulCost);
  if((source.effect?.corpseProxy?.required||requirements.some(item=>item.includes('corpse')))&&Number(allies.corpses||0)<1)missing.push('附近尸体');
  const minionSpec=stats.minionSpec||source.effect;
  if(requirements.includes('equipment-item')&&!minionEquipmentFor(s,minionSpec,stats))missing.push('可幻化装备');
  const requiresRangedWeapon=requirements.includes('ranged-weapon-item-or-lingering-blade');
  if(requiresRangedWeapon&&!['bow','wand'].includes(s.equipment?.weapon?.weaponType))missing.push('弓或魔杖');
  else if(!requirements.includes('equipment-item')&&
      (source.effect?.weaponProxy?.required||requirements.some(item=>item.includes('weapon')))&&!s.equipment?.weapon)missing.push('可用武器');
  if(capacity!==null&&capacity>0&&(allies.units?.length||0)>=capacity)missing.push('召唤位已满');
  if(vaalFallback){
    const blockers=source.effect.operation==='upgrade'?missing.filter(item=>item!=='召唤位已满'):missing;
    if(blockers.length)return '等待触发条件 · '+blockers.join('、');
    const baseAction=source.effect.operation==='upgrade'
      ?`基础技能「${vaalFallback.baseGem.name}」自动攻击 · 带减益敌人阵亡时召唤${displayKind(source.kind)}`
      :source.effect.sourceId==='vaal-summon-skeletons'
        ?'普通骷髅自动召唤'
        :`基础技能「${vaalFallback.baseGem.name}」自动召唤`;
    const soulStatus='瓦尔灵魂 '+vaalFallback.soulCharges+'/'+vaalFallback.soulCost+
      (vaalFallback.soulCooldown?' · 灵魂冷却 '+seconds(vaalFallback.soulCooldown):'');
    const castStatus=source.effect.operation==='spawn'&&cooldown?' · 基础技能冷却 '+seconds(cooldown):'';
    const capacityStatus=missing.includes('召唤位已满')?' · 召唤位已满':'';
    return baseAction+' · '+soulStatus+castStatus+capacityStatus;
  }
  if(missing.length)return '等待触发条件 · '+missing.join('、');
  const condition=requirements.map(item=>requirementNames[item]||item);
  return (triggerNames[trigger]||'条件触发')+(condition.length?' · 需'+condition.join('、'):'');
}

export function allyText(s,stats={}){
  const allies=s.allies||{};
  const units=Array.isArray(allies.units)?allies.units:[];
  const now=Number(s.elapsed)||0,mode=allyMode(s)||'off';
  const source=selectedSource(s,stats),capacity=currentCapacity(s,stats,source);
  const baseName=modes[mode]||'召唤队伍';
  const summaryName=source.isMinion?source.name:baseName;
  const formation=source.kind?displayKind(source.kind):source.family?displayFamily(source.family):baseName;
  const countLabel=capacity===null?units.length+' 名在场':'在场 '+units.length+'/'+capacity;
  const lines=[summaryName+' · '+formation+' · '+countLabel];
  if(source.family){
    const family=displayFamily(source.family);
    if(family&&family!==source.name)lines[0]+=' · '+family;
  }
  if(source.variant&&source.variant!=='base'){
    const variant=displayVariant(source.variant,source.gem);
    if(variant)lines[0]+=' · '+variant;
  }
  const pauseReason=mode==='minion'?summonPauseReason(s,stats):'';
  const vaalFallback=vaalBaseFallback(s,source,now,stats);
  const ready=mode==='minion'?Number(allies.castReadyAt):Number(allies.ready);
  if(pauseReason&&mode==='minion')lines[0]+=' · '+pauseReason;
  else if(capacity!==null&&units.length<capacity&&vaalFallback?.operation!=='upgrade'){
    const remaining=Number.isFinite(ready)?Math.max(0,ready-now):0;
    lines[0]+=remaining>0?' · '+seconds(remaining)+'后补召':' · 等待补召';
  }
  for(const [index,unit] of units.entries()){
    const unitGem=sourceRows.get(unit.sourceSkillId??unit.sourceGemId)||source.gem;
    const actor=String(unit.actor||'').toLowerCase();
    const kind=actor.includes('skeletonarcher')?'skeleton-archer':actor.includes('skeletoncaster')?'skeleton-mage':unit.kind||unit.type||source.kind||'skeleton';
    const localizedName=unit.nameZh||(unit.name&&/[\u3400-\u9fff]/.test(unit.name)?unit.name:'');
    const partyName=mode==='pack'&&unit.kind===undefined?(index===0?'战士侍从':'法师侍从'):'';
    const name=localizedName||partyName||displayKind(kind)||unitGem?.name;
    const variant=displayVariant(unit.variant,unitGem);
    const details=[name];
    if(variant&&variant!==name)details.push(variant);
    const equipmentItems=unit.equipmentSnapshot?.items||[];
    if(equipmentItems.length)details.push('装备 '+equipmentItems.map(item=>item.baseName).filter(Boolean).join('、'));
    if(unit.divineSentinelAura&&divineSentinelAuraNames[unit.divineSentinelAura])details.push(divineSentinelAuraNames[unit.divineSentinelAura]);
    details.push('生命 '+Math.ceil(Number(unit.hp)||0)+'/'+Math.ceil(Number(unit.maxHp)||0));
    if(unit.onslaughtUntil>now)details.push('猛攻剩余 '+seconds(unit.onslaughtUntil-now));
    const ttl=unit.ttl??unit.remainingDuration;
    if(ttl!==undefined&&ttl!==null&&finite(ttl))details.push('持续 '+seconds(Number(ttl)));
    let interval=Number(unit.interval),speed=Number(unit.actionSpeed||unit.speed)||1,travelTime=Number(unit.travelTime??unit.travel)||0;
    const approaching=travelTime>0;
    let movementSpeed=Math.max(0,1+(Number(stats.minionMovementSpeed)||0)+(Number(unit.movementSpeed)||0));
    if((mode==='pack'||mode==='totem')&&unit.interval===undefined){
      const clock=allyClock(s,stats,unit);
      interval=clock.interval;speed=clock.speed;movementSpeed=clock.movementSpeed;travelTime=Number.isFinite(clock.travelTime)?clock.travelTime:0;
    }
    const progress=actionProgress(unit);
    if(unit.attackMode==='none')details.push('自动维持');
    else if(Number.isFinite(interval)&&interval>0){
      const timer=Number(unit.timer)||0;
      const actionNames={move:'接敌',attack:'攻击',idle:'待命',cast:'施法',channel:'引导'};
      const action=mode==='totem'?'代施':unit.actionName||actionNames[unit.action]||(mode==='pack'?(index===0?'攻击':'施法'):'行动');
      if(approaching&&movementSpeed<=0)details.push('接敌暂停 · 移动速度为 0');
      else{const wait=travelTime+Math.max(0,interval-timer)/speed;details.push((progress===null?'':Math.round(progress*100)+'% · ')+seconds(wait)+'后'+action);}
    }
    if(travelTime>0&&unit.action!=='move')details.push('接敌 '+seconds(travelTime));
    lines.push(details.join(' · '));
  }
  const trigger=triggerLine(s,source,capacity,now,stats);
  if(trigger)lines.push(trigger);
  const offering=allies.offering;
  const offeringName=offering&&offering.expiresAt>now?offeringNames[offering.skillId]:'';
  if(offeringName)lines.push(offeringName+'生效中 · 剩余 '+seconds(offering.expiresAt-now));
  const actionStatus=automaticActionStatus(allies,units);
  if(actionStatus)lines.push(actionStatus);
  const reservation=reservationLine(stats);
  if(reservation)lines[0]+=' · '+reservation;
  if(stats.ancestralBond)lines.push('先祖魂约 · 图腾代施，返还天赋后可换阵');
  if(mode==='pack'&&stats.necromanticAegis)lines.push('灵能神盾 · '+(stats.minionShield?'侍从继承盾牌属性':'未装备盾牌'));
  if(units.length&&stats.allyAuraCoverage&&Object.keys(stats.allyAura??{}).length)lines.push('友军光环覆盖 '+Math.round(stats.allyAuraCoverage*100)+'%');
  const recallAt=Number(allies.recallAt)||0;
  if(recallAt>now)lines.push('召回冷却 '+seconds(recallAt-now));
  else if(units.length)lines.push('召回就绪');
  const hits=Number(allies.hits)||0,damage=Number(allies.damage)||0;
  const deaths=Number(allies.deaths)||0,sacrifices=Number(allies.sacrifices)||0;
  if(source.isMinion||units.length||mode!=='off')lines.push('累计命中 '+hits+' 次 · 伤害 '+Math.round(damage)+' · 阵亡 '+deaths+' · 献祭 '+sacrifices);
  return lines.join('\n');
}

export function allyView(s,access={},stats={}){
  const allies=s.allies||{},mode=allyMode(s)||'off',source=selectedSource(s,stats);
  const escape=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const status=escape(allyText(s,stats));
  const recallRemaining=Math.max(0,(Number(allies.recallAt)||0)-(Number(s.elapsed)||0));
  const recallDisabled=!allies.units?.length||recallRemaining>0;
  const buttons='<button type="button" class="btn small" style="min-height:44px;min-width:44px" data-action="ally" data-id="recall"'+(recallDisabled?' disabled':'')+'>'+ (recallRemaining>0?'召回 · '+seconds(recallRemaining):'召回')+'</button>';
  const sourceLine=source.isMinion?'<p>召唤来源 · '+escape(source.name)+(source.family?' · '+escape(displayFamily(source.family)):'')+(source.kind?' · '+escape(displayKind(source.kind)):'')+(source.variant&&source.variant!=='base'?' · '+escape(displayVariant(source.variant,source.gem)):'')+'</p>':'';
  const mechanicSources=stats.mechanicAccess?.sources??[];
  const totemNames=mechanicSources.filter(entry=>entry.type==='ally'&&entry.id==='totem').map(entry=>entry.name);
  if(stats.ancestralBond)totemNames.push('先祖魂约天赋');
  const sourceStates=[];
  if(access.pack)sourceStates.push('侍从小队 · 主技能「灵魂侍从」');
  if(access.minion&&source.isMinion)sourceStates.push('召唤技能 · '+(source.name||'当前主技能'));
  if(access.totem)sourceStates.push('代施图腾 · '+(totemNames.join('、')||'有效图腾来源'));
  const sourceStatus=sourceStates.length
    ?'<p>有效来源 · '+sourceStates.map(escape).join('；')+'</p>'
    :'<p>当前没有有效召唤或图腾来源。来源恢复后按自动调度规则运行。</p>';
  const spectreId=SPECTRE_CATALOG.some(entry=>entry.id===allies.selectedSpectreId)?allies.selectedSpectreId:DEFAULT_SPECTRE_ID;
  const spectreControl=source.family==='raise-spectre'
    ?'<label for="ally-spectre">幽魂类型</label><select id="ally-spectre" class="select" style="max-width:100%">'+
      SPECTRE_CATALOG.map(entry=>'<option value="'+escape(entry.id)+'"'+(entry.id===spectreId?' selected':'')+'>'+escape(entry.name)+' · '+escape(entry.id.split('/').at(-1))+'</option>').join('')+
      '</select><p class="muted">从本地 PoB 怪物目录选择幽魂，挂机时会自动按该怪物的生命、抗性与技能配置召唤。</p>'
    :'';
  const details=source.gem?.idleSimulation?.proxies?.join('；');
  const instructions=source.gem
    ? '<p>'+(details?escape(details)+'。':'')+'触发、冷却和召唤数量按当前技能状态显示。</p>'
    : '<p>本作挂机调度器会使用已装配的召唤技能；图腾按有效来源自动代施。来源失效后停止新施放或补召，已生成单位按自身生命周期结算。</p>';
  return '<details class="guide" id="ally-panel">'+
    '<summary style="cursor:pointer;color:var(--gold)">召唤物 · '+escape(source.name||modes[mode]||'待机')+'</summary>'+ 
    '<p id="ally-status" style="white-space:pre-line;overflow-wrap:anywhere;font-variant-numeric:tabular-nums">'+status+'</p>'+sourceLine+
    sourceStatus+'<div style="display:flex;gap:8px;flex-wrap:wrap">'+buttons+'</div>'+spectreControl+instructions+
    (mode==='pack'?'<p><strong>侍从小队</strong> · 战士在前排攻击，法师在后排施法。基础间隔各 1 秒，每次造成主技能基础直击伤害的 22%。发现新目标、召回或号召后会自动接敌。基础行走用时为战士 0.5 秒、法师 0.25 秒，召唤物移动速度缩短行走用时。</p>':'')+
    (mode==='totem'?'<p><strong>代施图腾</strong> · 最多 '+allyCapacity('totem',stats)+' 座，每座基础代施间隔 1.5 秒，造成主技能基础直击伤害的 65%，沿用其伤害类型。</p>':'')+
    (stats.convocationLevel&&['pack','minion'].includes(mode)?'<p><strong>自动号召</strong>由装备授予。召唤物受伤时消耗 6 点魔力，使存活召唤物每秒回复 2% 最大生命，持续 2 秒。冷却 3 秒，与手动召回分别计时。</p>':'')+
    (mode==='pack'||mode==='totem'?'<p>敌人对你造成有效伤害时，前排额外承受该伤害的 40%。侍从生命不高于 25% 时自动献祭，为你回复最大生命的 8%。出战和减员补齐耗时为侍从 4 秒、图腾 '+seconds(placementDelay('totem',stats))+'。</p>':'')+
    '</details>';
}
