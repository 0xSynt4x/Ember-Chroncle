import {strike as outgoing,enemyHitTypedParts} from './defense.mjs';
import {monsterModEffects} from './monster-mods.mjs';
import {monsterAilmentMagnitude,monsterShockMagnitude,applyMonsterFreeze} from './monster-ailments-319.mjs';
import {monsterCullingImmune} from './monster-dynamic-319.mjs';
import {skillFor,SKILLS} from '../skills/skill-data.mjs';
import {mitigateDamage} from './mitigation.mjs';
import {MINION_GEM_DATA} from '../data/minion-gem-data.mjs';
import {GEM_LEVEL_DATA} from '../data/gem-level-data.mjs';
import {actorLife} from '../data/actor-life.mjs';
import {equippedGemGroups} from '../skills/gem-loadout.mjs';
import {currentArea,effectiveGemLevel,effectiveGemQuality} from '../core/systems.mjs';
import {monsterStats} from '../core/engine.mjs';
import {monsterBaseAccuracy,hitChanceVsEvasion} from '../data/monster-data.mjs';
import {gearStats} from '../items/equipment-stats.mjs';
import {minionFamilyRulesFor} from '../skills/minion-family-rules.mjs';
import {minionGrantProfile,signalPrey} from '../skills/minion-granted-effects.mjs';
import {advancePobSupportEvent} from '../skills/pob-support-events.mjs';
import {MINION_ACTION_DATA} from '../data/minion-action-data.mjs';
import {minionActionDotPayloads,minionActionSourceStatsAtLevel} from '../data/minion-action-dots.mjs';
import {applyMinionCorruptedBlood,minionActionCorruptedBloodPayload} from '../data/minion-action-corrupted-blood.mjs';
import {minionEquipmentFor, wieldedWeaponSnapshot} from '../skills/minion-equipment.mjs';
import {calculateAilmentRates,convertHit,dotMultiplier,igniteBaseDuration,resolveConversions} from './conversion.mjs';
import {DEFAULT_SPECTRE_ID, SPECTRE_CATALOG} from '../data/spectre-catalog.mjs';
import {paymentPool,paySkillCost,recoverLifeOnIgnite} from './survival.mjs';
import {rollBleedingHitCharge,grantSkillCharge} from './charges.mjs';
import {applyMinionWither,impaleHit} from '../skills/marks.mjs';
import {gemRuntimeFor,vaalSkillProfile} from '../skills/gem-runtime.mjs';
import {applyTaunt} from './threat.mjs';
import {linkBuffs} from '../skills/link-gems.mjs';
import {enemyCursed,curseCritBonus,curseEnemyAccuracyReduced} from '../skills/curse-gems.mjs';
import {flaskChargesUse,flaskDuration} from '../items/flasks.mjs';
import {totemLimitFor} from '../skills/trigger-totem-rules.mjs';
import {addCorpses,consumeCorpses as consumeCorpsePool,hasDesecrateGem,syncCorpsePool} from './corpses.mjs';

const MINION_DAMAGE_TYPES=['physical','fire','cold','lightning','chaos'];
// Minions from herald skills (Agony crawler, Purity sentinels) are the
// herald skills' own damage dealers; herald-skill damage/crit passives
// apply to them (the elemental heralds' secondary hits have no target
// in the single-enemy model).
const isHeraldMinion=unit=>unit?.family==='herald-of-agony'||unit?.family==='herald-of-purity';
const isSentinel=unit=>unit?.family==='herald-of-purity'||unit?.family==='absolution';
const createdRecently=(s,unit)=>unit?.spawnedAt!==undefined&&s.elapsed-unit.spawnedAt<4;
// Minion hits are the minion's own: player penetration / ignore-resistance
// / overwhelm never leak into them (batch 4 isolation). Only minion-scoped
// riders apply (mastery overwhelm, cursed-enemy penetration). Totems use
// the player's skills, so they keep the player's stats untouched.
function minionOutgoingStats(s,r,unit){
  if(unit?.kind==='totem')return r;
  return {...r,
    overwhelmPct:r.minionOverwhelmPct||0,
    impaleOverwhelmActive:0,
    elementalPenetration:enemyCursed(s,s.enemy)?r.minionPenetrateCursedPct||0:0,
    firePenetration:0,coldPenetration:0,lightningPenetration:0,
    chaosPenetration:0,
    ignoreFireResistance:0,ignoreColdResistance:0,
    ignoreLightningResistance:0,ignoreChaosResistance:0};
}
function minionKillUnholyMight(s,r){
  if(!r.minionUnholyMightOnKillChance||randomDraw(s)>=r.minionUnholyMightOnKillChance)return;
  for(const unit of s.allies.units)
    if(unit.hp>0&&unit.kind!=='totem')unit.unholyMightUntil=s.elapsed+4;
}
const minionRecoveryFactor=r=>Math.max(0,1+(r.minionLifeRecoveryRatePct||0));
const divineSentinelAuraPool=GEM_LEVEL_DATA['divine-sentinel'].divineSentinelAuras;
const divineSentinelAuraById=new Map(divineSentinelAuraPool.map(aura=>[aura.id,aura]));

// PoB Data/Misc.lua monster ally tables, indexed by actor level minus one.
const actorDamageTable=[5.62,6.03,6.46,6.92,7.41,7.93,8.48,9.06,9.68,10.33,11.03,11.76,12.54,13.37,14.25,15.17,16.16,17.2,18.3,19.46,20.7,22,23.39,24.85,26.39,28.03,29.76,31.58,33.52,35.56,37.72,40,42.41,44.96,47.64,50.49,53.49,56.66,60,63.53,67.26,71.2,75.36,79.74,84.37,89.25,94.4,99.84,105.57,111.62,118,124.73,131.83,139.31,147.2,155.52,164.28,173.53,183.27,193.54,204.37,215.78,227.8,240.46,253.81,267.87,282.69,298.29,314.73,332.05,350.29,369.5,389.73,411.04,433.47,457.09,481.97,508.15,535.72,564.75,595.3,627.46,661.31,696.95,734.45,773.91,815.45,859.16,905.15,953.54,1004.47,1058.04,1114.41,1173.71,1236.1,1301.73,1370.76,1443.38,1519.76,1600.09];
const actorLevelIndex=level=>Math.max(0,Math.min(99,Math.trunc(level||1)-1));
const actorLevelScale=(table,level,reference)=>table[actorLevelIndex(level)]/table[actorLevelIndex(reference)];

/*
 * Active gem contract for skill.effects.minion:
 * {
 *   family: string, kind: string, actor?: string, variant?: string,
 *   limit: integer, count?: integer | {min,max}, duration?: seconds,
 *   interval?: unit action seconds, castInterval?: player cast seconds,
 *   baseLife?: scalar, baseDamage?: scalar, damageType?: string | parts,
 *   attackMode?: 'melee'|'ranged'|'spell'|'weapon'|'none',
 *   retarget?: boolean, corpseProxy?: object | boolean,
 *   weaponProxy?: object | boolean, conditions?: object
 * }
 * actor names an entry in PoB Data/Minions.lua. kind and variant are stable
 * UI values. baseLife scales the current fullLife * 0.3 reference and
 * baseDamage scales the current triggerBase * 0.22 reference. A missing
 * value uses 1, while an explicit 0 supports utility and weapon-only actors.
 *
 * Live minion units expose id, family, kind, actor, variant, hp, maxHp, ttl,
 * duration, cooldown, actionProgress, action, travel, interval, damageType,
 * attackMode, lastAttackAt and lastHitAt. The army state exposes castCooldown and
 * lastAllyHit {id, family, kind, actor, variant, at, damage} for the field UI.
 */
export const newAllies=()=>({mode:'off',units:[],deaths:0,sacrifices:0,hits:0,damage:0,ready:0,recallAt:0,targetAt:null,
  sourceSkillId:null,nextUnitId:1,castReadyAt:0,castCooldown:0,soulCharges:0,soulReadyAt:0,corpses:0,
  corpsesProduced:0,corpsesConsumed:0,offering:null,lastAutoAction:null,holyRelicBoonUntil:0,
  corpseProfile:null,selectedSpectreId:DEFAULT_SPECTRE_ID,virulence:0,virulenceUntil:0,virulenceDecayAt:0,lastAllyHit:null});
// A triggered support can field minions while the selected skill has no army.
export const allyMode=s=>s.allies.mode==='off'&&hasGrantedMinions(s)?'minion':s.allies.mode;
// Ally Frenzy Charges (Shackles of the Wretched death grant): minions cap
// at 3 by default, 4s shared timer refreshed on gain, each charge grants
// 4% more damage and 4% increased attack/cast speed (PoE charge values).
export const allyFrenzyCount=(s,unit)=>
  unit?.frenzyCharges?.until>s.elapsed?unit.frenzyCharges.count:0;
export function grantAllyFrenzyCharges(s,count,{excludeId=null}={}){
  const n=Math.max(0,Math.round(count||0));if(!n)return 0;
  let granted=0;
  for(const unit of s.allies?.units||[]){
    if(unit.hp<=0||unit.kind==='totem'||unit.id===excludeId)continue;
    const current=allyFrenzyCount(s,unit);
    unit.frenzyCharges={count:Math.min(3,current+n),until:s.elapsed+4};
    granted++;
  }
  return granted;
}
const limit={off:0,pack:2,totem:1,minion:0};
const actionInterval={pack:1,totem:1.5};

const rawMinionConfigFor=s=>skillFor(s)?.effects?.minion||null;
const hasEquippedMinionSource=(s,skillId)=>Boolean(skillId)&&equippedGemGroups(s).some(group=>
  group.active.some(member=>member.definition?.id===skillId));
export const minionConfigFor=(s,stats)=>{
  const raw=rawMinionConfigFor(s);if(!raw)return null;
  const source=sourceFor(s,raw),levelId=raw.levelDataId||raw.gemId||source?.id||s.skillId;
  const level=effectiveGemLevel(s,levelId,stats,stats?.gemLayout);
  const row=source?.pob?.levelRows?.[Math.min(level,source.pob.levelRows.length)-1]||null;
  const familyRules=minionFamilyRulesFor(source?.id||raw.sourceId||s.skillId,{level,quality:effectiveGemQuality(s,s.skillId,stats,stats?.gemLayout)});
  // CalcTools.lua adds constant stats to the level row, including Revenants' base limit.
  const values={...source?.pob?.constantStats};
  for(const [stat,value] of Object.entries(row?.statValues||{}))values[stat]=(values[stat]||0)+value;
  for(const [stat,value] of Object.entries(familyRules?.qualityStats||{})){
    values[stat]=(values[stat]||0)+value;
  }
  const capStats={
    'raise-zombie':'base_number_of_zombies_allowed','summon-zombie':'base_number_of_zombies_allowed',
    'summon-skeletons':'base_number_of_skeletons_allowed','raise-spectre':'base_number_of_spectres_allowed',
    'summon-golem':'base_number_of_golems_allowed','summon-holy-relic':'base_number_of_relics_allowed',
    'summon-raging-spirit':'base_number_of_raging_spirits_allowed','summon-phantasm':'base_number_of_phantasms_allowed',
    'animate-weapon':'base_number_of_animated_weapons_allowed',
    'herald-of-agony':'base_number_of_herald_scorpions_allowed','herald-of-purity':'base_number_of_champions_of_light_allowed',
    'absolution':'base_max_number_of_absolution_sentinels','dominating-blow':'base_max_number_of_dominated_normal_monsters',
    'summon-reaper':'base_number_of_reapers_allowed','summon-skitterbots':'display_skitterbot_limit_per_type',
    'holy-strike':'base_holy_strike_maximum_number_of_animated_weapons',
  };
  const limitStats=raw.limitStats?.length?raw.limitStats:[raw.limitStat||capStats[raw.family]].filter(Boolean);
  let count=raw.count;
  const countStat=raw.countStat||({
    'summon-skeletons':raw.kind==='skeleton-archer'?'number_of_archer_skeletons_to_summon':
      raw.kind==='skeleton-mage'?'number_of_mage_skeletons_to_summon':'number_of_melee_skeletons_to_summon',
  }[raw.family]);
  if(countStat&&Number.isFinite(values[countStat]))count=values[countStat];
  if(Array.isArray(raw.countStats)&&raw.countStats.length)count=raw.countStats.reduce((sum,key)=>sum+(values[key]||0),0);
  if(raw.countStats&&typeof raw.countStats==='object'&&!Array.isArray(raw.countStats)){
    count=Object.fromEntries(Object.entries(raw.countStats).map(([actor,key])=>[actor,values[key]||0]));
  }
  if(values.vaal_animate_weapon_raise_up_to_X_weapons_as_uniques!==undefined){
    count=values.vaal_animate_weapon_raise_up_to_X_weapons_as_uniques;
  }
  if(source?.id==='vaal-summon-skeletons'){
    count={RaisedSkeleton:source.pob.constantStats.number_of_leader_skeletons_to_summon||0,
      RaisedSkeletonMeleeVaal:values.number_of_melee_skeletons_to_summon||0,
      RaisedSkeletonArcherVaal:values.number_of_archer_skeletons_to_summon||0,
      RaisedSkeletonCaster:values.number_of_mage_skeletons_to_summon||0};
    if(!Object.values(count).some(Boolean))count=raw.count;
  }
  const sourceLimit=limitStats.filter(key=>raw.operation==='upgrade'||!key.includes('_vaal_'))
    .reduce((sum,key)=>sum+(values[key]||0),0);
  let limit=values[raw.cloneActionCountStat]??(sourceLimit||raw.limit);
  const cooldown=sourceCooldown(row?.cooldown??raw.cooldown,values,stats);
  if(raw.kind==='bow-clone'&&!raw.cloneActionCountStat&&cooldown>0){
    limit=Math.ceil(minionDuration(raw,stats||{})/cooldown);
  }
  if(raw.family==='dominating-blow'&&raw.operation!=='upgrade')limit=values.base_max_number_of_dominated_normal_monsters||raw.limit;
  if(!limit){
    const key=capStats[raw.family]||((raw.kind==='golem')?'base_number_of_golems_allowed':null);
    limit=values[key]||1;
  }
  if(raw.family==='summon-skitterbots'){limit=2;count=2;}
  let armyLimit=limit;
  let limitsByRarity=raw.limitsByRarity;
  if(raw.operation==='upgrade'){
    const baseSkill=SKILLS.find(skill=>skill.effects?.minion?.family===raw.family&&skill.effects.minion.variant==='base');
    if(baseSkill){
      const baseRaw=baseSkill.effects.minion;
      armyLimit=baseRaw.limit;
      limitsByRarity=baseRaw.limitsByRarity;
    }
  }
  if(limitsByRarity)armyLimit=limitsByRarity.normal+limitsByRarity.magic+limitsByRarity.rare;
  const duration=Number.isFinite(values[raw.durationStat])?values[raw.durationStat]/1000:
    raw.duration??(Number.isFinite(values.base_skill_effect_duration)?values.base_skill_effect_duration/1000:null);
  const infiniteDuration=raw.infiniteDuration||source?.pob?.stats?.includes('infinite_minion_duration');
  const requirements=raw.conditions?.sourceRequirements||[];
  const weaponProxy=raw.weaponProxy||(requirements.some(x=>/weapon|equipment|bow/.test(x))?{required:true,automatic:true}:undefined);
  const conditions={...raw.conditions,
    invulnerable:raw.conditions?.invulnerable||raw.family==='summon-skitterbots'||raw.kind==='holy-armament',
    cannotTaunt:source?.pob.stats.includes('minions_cannot_taunt_enemies'),
    attackHitTrigger:raw.trigger==='cast-and-attack-hit-trigger',
    requiresBow:requirements.includes('bow'),
    virulence:raw.family==='herald-of-agony'?{max:values.maximum_virulence_stacks||40,
      addedPhysicalPerStack:(familyRules.sourceStats.scorpion_minion_minimum_added_physical_damage+
        familyRules.sourceStats.scorpion_minion_maximum_added_physical_damage)/2,
      damagePerStack:(values['scorpion_minion_physical_damage_+%']||0)/100,
      attackSpeedPerStack:(values['scorpion_minion_attack_speed_+%']||0)/100}:undefined};
  return {...raw,sourceId:source?.id||raw.sourceId,level,sourceStats:values,
    familyRules,actorRules:familyRules?.actorRules,special:familyRules?.special,
    damageConversion:familyRules?.damageConversion,damageParts:familyRules?.damageParts,
    actorLevel:values[raw.actorLevelStat]||values.base_display_minion_actor_level||values.raised_spectre_level||row?.levelRequirement||s.level,
    limit,armyLimit,limitsByRarity,count:count??1,duration,infiniteDuration,
    castInterval:raw.castInterval??(source?.pob?.castTime>0?source.pob.castTime:undefined),
    cooldown,
    soulCost:raw.soulCost??row?.cost?.Soul,
    soulCooldown:raw.soulCooldown??row?.soulPreventionDuration,
    attackMode:raw.family==='summon-carrion-golem'?'melee':
      raw.attackMode||(source?.idleSimulation?.trigger==='reservation'?'none':undefined),
    weaponProxy,conditions,
  };
};
const sourceFor=(s,spec=rawMinionConfigFor(s))=>{
  const sourceId=spec?.sourceId||spec?.gemId||spec?.levelDataId||s.skillId;
  return MINION_GEM_DATA.find(gem=>gem.id===sourceId||gem.grantedEffect===sourceId)||
    (sourceId==='summon'?MINION_GEM_DATA.find(gem=>gem.sourceFamily==='summon-skeletons'&&gem.variant==='base'):null);
};

const CONVOCATION='pob-convocation';
const grantedFamilies=new Set(['pob-support-hiveborn','pob-support-living-lightning']);
const isGrantedMinion=unit=>grantedFamilies.has(unit?.family)
  ||String(unit?.family||'').startsWith('unique-summon-');
const isSupportMinion=unit=>unit?.family==='support-phantasm'||isGrantedMinion(unit);
export const hasGrantedMinions=s=>s.allies.units.some(isGrantedMinion);
const AUTOMATIC_MINION_ACTIONS=new Set(['flesh-offering','bone-offering','spirit-offering','dark-pact','bodyswap-sacrifice',CONVOCATION]);
const automaticActionFor=s=>{
  if(!AUTOMATIC_MINION_ACTIONS.has(s.skillId))return null;
  return skillFor(s);
};
export const supportsMinionRuntime=s=>{
  if(rawMinionConfigFor(s))return true;
  if(s.allies?.mode!=='minion'||!s.allies.sourceSkillId)return false;
  return Boolean(rawMinionConfigFor({...s,skillId:s.allies.sourceSkillId}));
};
export function minionArmyConfigFor(s,stats){
  const selected=minionConfigFor(s,stats);if(selected)return selected;
  if(s.allies?.mode!=='minion'||!s.allies.sourceSkillId)return null;
  return minionConfigFor({...s,skillId:s.allies.sourceSkillId},stats);
}
function sourceCooldown(seconds,values,stats){
  if(!seconds)return seconds;
  return seconds/Math.max(.01,1+(stats?.globalCooldownRecovery||0)+(values['base_cooldown_speed_+%']||0)/100);
}
function automaticActionData(s,r){
  const skill=automaticActionFor(s);if(!skill)return null;
  const level=r.gemLevel??effectiveGemLevel(s,skill.id,r),source=GEM_LEVEL_DATA[skill.id];
  const index=Math.max(0,Math.min(source.cap-1,level-1));
  const values={...source.constantStats,...source.levelRows[index].statValues};
  for(const [stat,perQuality] of Object.entries(source.qualityStats||{})){
    values[stat]=(values[stat]||0)+Math.trunc(perQuality*effectiveGemQuality(s,skill.id,r,r?.gemLayout));
  }
  const kind=skill.id===CONVOCATION?'convocation':skill.effects.automaticUse.kind;
  return {skill,source,index,values,kind};
}
const activeOffering=(s)=>s.allies.offering&&s.allies.offering.expiresAt>s.elapsed?s.allies.offering:null;
// Leash of Oblation: one Offering of each type. Without it the newest
// offering replaces the rest (single slot kept for compatibility).
const activeOfferings=(s,r)=>r?.offeringEachType&&s.allies.offerings
  ?Object.values(s.allies.offerings).filter(o=>o&&o.expiresAt>s.elapsed)
  :(activeOffering(s)?[activeOffering(s)]:[]);
const livingAllies=s=>s.allies.units.filter(unit=>unit?.hp>0&&unit.kind!=='totem');
const damageableMinion=unit=>!unit.conditions?.invulnerable;
const isSkeletonUnit=unit=>unit.family==='summon-skeletons'||unit.kind==='skeleton'||
  typeof unit.actor==='string'&&unit.actor.startsWith('RaisedSkeleton');
function skeletonTarget(s){
  return livingAllies(s).find(isSkeletonUnit)||null;
}
export function isAutomaticMinionAction(s){return Boolean(automaticActionFor(s));}
export function automaticMinionActionCanUse(s,r){
  const data=automaticActionData(s,r);if(!data||r.gemLayout?.mainActive===false||!(s.enemy?.hp>0))return false;
  const requiredLevel=data.source.requirements?.[data.index]||0;
  const requiredAttributes=data.source.attributeRequirements?.[data.index]||{};
  if(s.level<requiredLevel||['strength','dexterity','intelligence'].some(key=>(r[key]||0)<(requiredAttributes[key]||0)))return false;
  const {kind,values}=data;
  if(kind==='convocation')return livingAllies(s).some(unit=>unit.travel>0||unit.hp<unit.maxHp);
  if(kind==='offering'){
    if(!hasDesecrateGem(s))return false;
    const current=r.offeringEachType
      ?s.allies.offerings?.[data.skill.id]&&s.allies.offerings[data.skill.id].expiresAt>s.elapsed
        ?s.allies.offerings[data.skill.id]:null
      :activeOffering(s);
    const canSummon=r.minionActionSupport?.trigger?.hiveborn>0;
    return (canSummon||livingAllies(s).length>0)&&(!current||current.skillId!==data.skill.id||current.expiresAt-s.elapsed<=Math.max(.25,r.interval));
  }
  if(kind==='sacrifice-spell'&&!skeletonTarget(s)){
    const lifeCost=paymentPool(s,r,false)==='playerHp'?r.manaCost:0;
    return s.playerHp-lifeCost>r.fullLife*values['skeletal_chains_aoe_%_health_dealt_as_chaos_damage']/100;
  }
  return kind==='sacrifice-spell'||kind==='sacrifice-movement-spell';
}

export function applyMinionOfferingBuffsToStats(s,r){
  // The engine schedules cooldowns per socket. Apply source recovery before it snapshots the timer.
  if(s.skillId===CONVOCATION){
    const {source,index,values}=automaticActionData(s,r);
    r.cooldown=sourceCooldown(source.cooldowns[index],values,r)
      /(1+(r.convocationCooldownRecoveryPct||0));
  }else if(rawMinionConfigFor(s)&&r.cooldown>0){
    const spec=minionConfigFor(s,r);
    if(spec.cooldown>0)r.cooldown=spec.cooldown;
  }
  const offerings=activeOfferings(s,r);
  r.minionOfferingUntil=Math.max(0,...offerings.map(o=>o.expiresAt));
  if(!offerings.length)return;
  for(const offering of offerings){
    if(offering.skillId==='flesh-offering'){
      r.minionAttackSpeed=(r.minionAttackSpeed||0)+offering.attackSpeedPct/100;
      r.minionCastSpeed=(r.minionCastSpeed||0)+offering.castSpeedPct/100;
      r.minionMovementSpeed=(r.minionMovementSpeed||0)+offering.movementSpeedPct/100;
    }else if(offering.skillId==='spirit-offering'){
      r.minionCritChancePct=(r.minionCritChancePct||0)+offering.criticalStrikeChancePct/100;
      r.minionCritMulti=(r.minionCritMulti||0)+offering.criticalStrikeMultiplier/100;
    }else if(offering.skillId==='bone-offering'){
      r.minionBlock=(r.minionBlock||0)+offering.blockChancePct/100;
      r.minionSpellBlock=(r.minionSpellBlock||0)+offering.spellBlockChancePct/100;
    }
  }
  r.minionOffering=offerings.at(-1);
  r.minionOfferings=offerings;
}

function applySacrificeAilments(s,r,data,hit,critical,more){
  const support=r.minionActionSupport||{};
  const rates=calculateAilmentRates({packets:hit.basePackets,skill:data.skill,support,result:r,
    genericIncrease:(r.globalIncrease??1)-1-(r.spellDamagePct||0)-(support.increased?.spell||0)-
      (support.increased?.all||0)-(r.areaPct||0)-(r.damageWithHitsPct||0)});
  const ailmentCrit=critical&&!r.elementalOverload;
  const canAilment=true;
  const scale=more*(support.damage??1)*(1+(data.values['active_skill_ailment_damage_+%_final']||0)/100)*
    (ailmentCrit?1.5:1);
  // Perfect Agony (3.19): crit ailments gain 50% of crit-multiplier
  // modifiers as DoT multiplier (ratio against the panel rate).
  const critDotStats={...r,ailmentDotMultiplierFromCrit:
    (r.ailmentDotMultiplierFromCrit||0)+(support.criticalAilmentDotMultiplier||0)};
  const agonyRatio=(type,kind)=>ailmentCrit&&(r.perfectAgony||critDotStats.ailmentDotMultiplierFromCrit)
    ?dotMultiplier(critDotStats,type,kind,true)/dotMultiplier(critDotStats,type,kind):1;
  const enemy=s.enemy;
  const duration=support.ailmentDuration??1;
  const poisonChance=(r.poisonChance||0)+(support.poisonChance||0);
  if(canAilment&&rates.poison>0&&poisonChance>0&&randomDraw(s)<poisonChance){
    const remaining=2*duration*(1+(r.poisonDurationPct||0))/(1+(r.poisonFaster||0));
    if(remaining>0)enemy.ailments.push({kind:'poison',rate:rates.poison*scale*agonyRatio('chaos','poison'),remaining});
  }
  const igniteChance=(r.igniteChance||0)+(support.igniteChance||0);
  if(canAilment&&rates.ignite>0&&(ailmentCrit||igniteChance>0&&randomDraw(s)<igniteChance)){
    const remaining=igniteBaseDuration(r)*duration*(1+(r.igniteDurationPct||0)+(r.elementalAilmentDurationPct||0))/(1+(r.igniteFaster||0));
    if(remaining<=0)return;
    const alreadyIgnited=enemy.ailments.some(effect=>effect.kind==='ignite'&&effect.remaining>0);
    const ignite={kind:'ignite',rate:rates.ignite*scale*agonyRatio('fire','ignite'),remaining};
    if(support.combustionFireResist)ignite.combustionFireResist=support.combustionFireResist;
    enemy.ailments.push(ignite);
    s.recent.igniteEnemy=s.elapsed;
    recoverLifeOnIgnite(s,r,alreadyIgnited);
  }
}

function sacrificeHit(s,r,record,data,base,{secondary=false,more=1}={}){
  const e=s.enemy;
  if(e.hp<=0||base<=0)return 0;
  const {skill,source,index}=data;
  const support=r.minionActionSupport||{};
  const sourceCrit=source.sourceLevelRows[index].sourceFields.critChance/100;
  const flat=secondary?0:r.spellCritFlat||0;
  const increased=(r.critChancePct||0)-(secondary?r.spellCritChancePct||0:0);
  // 3.19 has no 60% crit cap (batch 4): natural cap is 100%.
  const chance=r.noCrit?0:Math.max(0,Math.min(1,(sourceCrit+flat)*(1+increased)*(support.critMore??1)));
  const critical=randomDraw(s)<chance;
  const spellIncrease=(r.spellDamagePct||0)+(support.increased?.spell||0);
  const globalIncrease=(r.globalIncrease??1)-(secondary?spellIncrease:0);
  const hit=convertHit({
    skill:secondary?{tags:['范围','火焰']}:skill,result:r,globalIncrease,
    support:secondary?{...support,addedCold:null,addedLightning:null,addedChaos:null}:support,
    fireBase:data.kind==='sacrifice-movement-spell'?base:0,
    chaosBase:data.kind==='sacrifice-spell'?base:0,
  });
  const total=Object.values(hit.parts).reduce((sum,value)=>sum+value,0);
  if(total<=0)return 0;
  const parts=Object.fromEntries(Object.entries(hit.parts).map(([type,value])=>[type,value/total]));
  const scaled=total*(support.damage??1)*(support.hitMore??1)*more*(critical?(r.critMulti||1.5):1)*(r.perfectAgony?.7:1);
  const actual=Math.min(e.hp,outgoing(s,e,scaled,parts,undefined,r));
  if(actual>0){
    rollBleedingHitCharge(s.charges,e,r,()=>randomDraw(s));
    e.hp=Math.max(0,e.hp-actual);
    record(e,'direct',actual);
    s.allies.damage+=actual;
    s.allies.hits++;
    applySacrificeAilments(s,r,data,hit,critical,more);
  }
  return actual;
}

// Desecrate-gated corpses (2026-12-31): no socketed Desecrate, no
// corpses and nothing consumed (combat/corpses.mjs).
function consumeCorpses(s,count,additional=0){
  return consumeCorpsePool(s,count,additional);
}

function applyOffering(s,r,{skill,values}){
  const army=s.allies;
  const count=syncCorpsePool(s,r.additionalCorpses||0);
  if(!count)return {target:'all-minions',corpsesConsumed:0,damage:0};
  consumeCorpses(s,count,r.additionalCorpses||0);
  const duration=(values.base_skill_effect_duration+values.offering_skill_effect_duration_per_corpse*count)/1000*
    (1+(r.skillDurationPct||0)+(r.offeringDurationPct||0))*(r.minionActionSupport?.duration??1)
    *(r.skillDurationFactor??1);
  // offeringEffectPct is the reserved channel for "increased Effect of
  // Offering Skills" sources; it adds to the gem's own effect pool.
  const effect=1+(values['offering_spells_effect_+%']||0)/100+(r.offeringEffectPct||0);
  army.offering={skillId:skill.id,startedAt:s.elapsed,expiresAt:s.elapsed+duration,corpseCount:count,
    attackSpeedPct:(values['attack_speed_+%_granted_from_skill']||0)*effect,
    castSpeedPct:(values['cast_speed_+%_granted_from_skill']||0)*effect,
    movementSpeedPct:(values['base_movement_velocity_+%']||0)*effect,
    blockChancePct:(values['monster_base_block_%']||0)*effect,
    spellBlockChancePct:(values['base_spell_block_%']||0)*effect,
    blockedRegenPctPerSecond:(values['minion_life_regeneration_rate_per_minute_%_if_blocked_recently']||0)*effect/6000,
    criticalStrikeChancePct:(values['spirit_offering_critical_strike_chance_+%']||0)*effect,
    criticalStrikeMultiplier:(values['spirit_offering_critical_strike_multiplier_+']||0)*effect};
  if(r.offeringEachType){
    army.offerings??={};
    army.offerings[skill.id]=army.offering;
  }else army.offerings={[skill.id]:army.offering};
  grantMinionsForEvent(s,r,r.minionActionSupport,{type:'offering'});
  return {target:'all-minions',corpsesConsumed:count,damage:0};
}

function applyConvocation(s,r,{values}){
  const duration=values.base_skill_effect_duration/1000*
    (1+(r.skillDurationPct||0)+values['skill_effect_duration_+%']/100)*(r.minionActionSupport?.duration??1)
    *(r.skillDurationFactor??1);
  for(const unit of livingAllies(s)){
    unit.travel=0;
    unit.targetAt=s.enemy.startedAt;
    unit.convocationUntil=s.elapsed+duration;
    unit.convocationRegenPerMinute=values['life_regeneration_rate_per_minute_%']||0;
    if(unit.interval)setMinionProgress(unit);
  }
  return {target:'all-minions',damage:0};
}

function castDarkPact(s,r,record,data){
  const {source,index,values}=data;
  const fraction=values['skeletal_chains_aoe_%_health_dealt_as_chaos_damage']/100;
  const base=source.power[index];
  const skeletons=livingAllies(s).filter(isSkeletonUnit).slice(0,1+values.number_of_chains);
  if(!skeletons.length){
    const sacrificed=r.fullLife*fraction;
    s.playerHp-=sacrificed;
    const more=1+values['skeletal_chains_no_minions_damage_+%_final']/100;
    const damage=sacrificeHit(s,r,record,data,base+sacrificed,{more});
    return {target:'player',fallback:'player-life',damage};
  }
  let damage=0,consumedUnitId;
  for(const unit of skeletons){
    if(s.enemy.hp<=0)break;
    const sacrificed=unit.maxHp*fraction;
    unit.hp=Math.max(0,unit.hp-sacrificed);
    damage+=sacrificeHit(s,r,record,data,base+sacrificed);
    if(!unit.hp){
      s.allies.units.splice(s.allies.units.indexOf(unit),1);
      recordMinionDeath(s,r,record,unit);
    }
    consumedUnitId=unit.id;
  }
  return {target:'skeleton-chain',consumedUnitId,damage};
}

function castBodyswapSacrifice(s,r,record,data){
  const {source,index,values}=data;
  const minion=livingAllies(s).find(damageableMinion);
  const spellBase=source.power[index]+r.fullLife*values['spell_base_fire_damage_%_maximum_life']/100;
  // Both locations cover the current encounter. The two spell hits belong to a single cast.
  let damage=sacrificeHit(s,r,record,data,spellBase);
  damage+=sacrificeHit(s,r,record,data,spellBase);
  if(!minion)return {target:'enemy',fallback:'enemy-target',damage};
  const explosion=minion.maxHp*values['skill_minion_explosion_life_%']/100;
  damage+=sacrificeHit(s,r,record,data,explosion,{secondary:true});
  s.allies.units.splice(s.allies.units.indexOf(minion),1);
  minion.hp=0;
  recordMinionDeath(s,r,record,minion);
  s.allies.sacrifices++;
  return {target:'minion',consumedUnitId:minion.id,damage};
}

export function castAutomaticMinionAction(s,r,record){
  if(!automaticMinionActionCanUse(s,r))return false;
  const data=automaticActionData(s,r);
  const {skill,source,index,kind}=data;
  const manaCost=r.manaCost??source.manaCosts[index];
  const costStats={...r,manaCost},pool=paymentPool(s,costStats,false);
  if(!pool||!paySkillCost(s,costStats,pool,{mainSkill:true}))return false;
  s.actionCount++;
  s.enemy.actions=(s.enemy.actions||0)+1;
  let outcome;
  if(kind==='convocation')outcome=applyConvocation(s,r,data);
  else if(kind==='offering')outcome=applyOffering(s,r,data);
  else if(kind==='sacrifice-spell')outcome=castDarkPact(s,r,record,data);
  else outcome=castBodyswapSacrifice(s,r,record,data);
  s.allies.lastAutoAction={skillId:skill.id,at:s.elapsed,manaCost,...outcome};
  s.recent.minionSkill=s.elapsed;
  return true;
}

function minionProfile(spec,s){
  const source=sourceFor(s);
  let actor=spec.actorData||spec.profile;
  if(!actor&&source?.pob?.actors){
    const actors=source.pob.actors;
    actor=typeof spec.actor==='string'?actors[spec.actor]:Object.values(actors)[0];
  }
  actor||={};
  return {
    actorId:actor.id||actor.actor||(typeof spec.actor==='string'?spec.actor:null),
    life:actor.life??spec.baseLife??1,
    damage:actor.damage??spec.baseDamage??1,
    interval:actor.attackTime>0?actor.attackTime:spec.interval>0?spec.interval:1,
    range:spec.range??actor.attackRange??0,
    accuracy:actor.accuracy??spec.accuracy??1,
    resistances:spec.resistances??{
      fire:(actor.fireResist||0)/100,cold:(actor.coldResist||0)/100,
      lightning:(actor.lightningResist||0)/100,chaos:(actor.chaosResist||0)/100,
    },
  };
}

function minionDamageParts(spec){
  const types=['physical','fire','cold','lightning','chaos'];
  const actorRule=spec.actorRules?.[spec.actor];
  if(actorRule?.damageParts&&typeof actorRule.damageParts==='object')return actorRule.damageParts;
  if(spec.damageParts&&typeof spec.damageParts==='object')return spec.damageParts;
  if(typeof spec.damageType==='string')return Object.fromEntries(types.map(type=>[type,type===spec.damageType?1:0]));
  if(spec.damageType&&typeof spec.damageType==='object')return spec.damageType;
  if(spec.family==='summon-raging-spirit'||spec.family==='summon-flame-golem')return {fire:1};
  if(spec.family==='herald-of-agony')return {physical:.6,chaos:.4};
  if(spec.family==='absolution'||spec.family==='holy-strike')return {physical:.5,lightning:.5};
  if(spec.kind==='skeleton-mage')return {fire:1/3,cold:1/3,lightning:1/3};
  if(spec.actor==='RaisedSkeletonCaster'||spec.actor==='RaisedSkeletonCasterVaal')return {fire:1/3,cold:1/3,lightning:1/3};
  return {physical:1};
}

function minionFamilyLimit(spec,r){
  const key={
    zombie:'minionZombieLimit',skeleton:'minionSkeletonLimit','skeleton-archer':'minionSkeletonLimit',
    'skeleton-mage':'minionSkeletonLimit',spectre:'minionSpectreLimit',golem:'minionGolemLimit',
    phantasm:'minionPhantasmLimit',
    'raise-zombie':'minionZombieLimit','summon-zombie':'minionZombieLimit',
    'summon-skeletons':'minionSkeletonLimit','raise-spectre':'minionSpectreLimit',
    'summon-chaos-golem':'minionGolemLimit','summon-ice-golem':'minionGolemLimit',
    'summon-flame-golem':'minionGolemLimit','summon-lightning-golem':'minionGolemLimit',
    'summon-stone-golem':'minionGolemLimit','summon-carrion-golem':'minionGolemLimit',
    'summon-phantasm':'minionPhantasmLimit',
  }[spec?.family]||{zombie:'minionZombieLimit'}[spec?.kind];
  return key?(r[key]||0):0;
}

function minionCapacity(spec,r={}){
  // Wraithlord: you cannot have Non-Spectre Minions.
  if(r.nonSpectreMinionsForbidden
    &&!['spectre','raise-spectre'].includes(spec?.family))return 0;
  // Chains of Command / Primordial Chain restrictions (B8).
  const family=spec?.family||'';
  if(r.nonAnimatedMinionsForbidden
    &&!/animate|manifest|dancing|guardian/.test(family))return 0;
  if(r.nonGolemMinionsForbidden&&spec?.kind!=='golem'
    &&!/golem/.test(family))return 0;
  let limit=(spec?.armyLimit||spec?.limit||0)+minionFamilyLimit(spec,r);
  if(/zombie/.test(family))limit=Math.floor(limit*(r.minionZombieCapFactor??1));
  if(/raging-spirit/.test(family))limit=Math.floor(limit*(r.minionSrsCapFactor??1));
  if(/holy-relic/.test(family))limit+=r.minionHolyRelicLimit||0;
  if(/skeleton/.test(family)&&r.skeletonWarriorCapOne)limit=Math.min(limit,1);
  return Number.isSafeInteger(limit)&&limit>0?Math.min(limit,100):0;
}

function minionMaxLife(r,baseLife=1,support={},levelScale=1,isGolem=false,family=''){
  const minion=support.minionSupport||{};
  // No rounding here: spawn and sync must round once at the end, otherwise
  // baseLife*lifeMore re-rounding drifts maxHp by 1 on reload.
  return Math.max(1,r.fullLife*.3*baseLife*levelScale*
    (1+(r.minionLifePct||0)+(minion.lifePct||0)+(isGolem?r.minionGolemLifePct||0:0))*(minion.lifeMore||1)
    +(r.minionLifeFlat||0)+(/zombie/.test(family)?r.minionZombieLifeFlat||0:0));
}

function minionMaxEnergyShield(unit,r,maxHp=unit.maxHp){
  return (unit.energyShieldFromOwnerLifePct||0)*r.fullLife+(unit.energyShieldFlat||0)+
    maxHp*((r.minionLifeAsExtraES||0)+(unit.kind==='golem'?(r.golemLifeAsExtraES||0):0));
}

// Fleshcrafter: minions convert 2% of maximum Life to maximum Energy
// Shield per 1% Chaos Resistance they have (fraction capped at 100%).
function lifeToEsFraction(chaosResistance,r){
  if(!r.minionLifeToEsPerChaosRes)return 0;
  return Math.min(1,Math.max(0,chaosResistance*2));
}
function syncMinionVitals(unit,r,maxHp){
  const fraction=lifeToEsFraction(
    (unit.resistances?.chaos||0)+(r.minionResistance||0),r);
  const converted=Math.round(maxHp*fraction);
  const effectiveMaxHp=Math.max(1,maxHp-converted);
  if(unit.maxHp!==effectiveMaxHp){
    unit.hp=unit.hp/unit.maxHp*effectiveMaxHp;unit.maxHp=effectiveMaxHp;
  }
  const maxEnergyShield=minionMaxEnergyShield(unit,r,maxHp)+converted;
  if(unit.maxEnergyShield!==maxEnergyShield){
    unit.energyShield=Math.min(unit.energyShield,maxEnergyShield);
    unit.maxEnergyShield=maxEnergyShield;
  }
}

function minionCount(spec,draw){
  const count=spec.count??1;
  if(Number.isSafeInteger(count))return Math.max(1,count);
  if(Number.isSafeInteger(count?.min)&&Number.isSafeInteger(count?.max)&&count.min>0&&count.max>=count.min){
    return count.min+Math.floor(draw()*(count.max-count.min+1));
  }
  if(count&&typeof count==='object'){
    const total=Object.values(count).reduce((sum,value)=>sum+(Number.isSafeInteger(value)&&value>0?value:0),0);
    if(total)return total;
  }
  return 1;
}

function minionActors(spec,s){
  const source=sourceFor(s,spec);
  const sourceActors=source?.pob?.actors||{};
  const withActorRules=(actor,id=actor.id||actor.actor)=>({...actor,...(sourceActors[id]||{}),
    ...spec.actorRules?.[id]?.profile,actor:id,
    actorRule:spec.actorRules?.[id]||null,actionRules:spec.actorRules?.[id]?.actions||[]});
  if(spec.family==='summon-skeletons'&&spec.variant==='vaal'){
    return Object.entries(sourceActors).map(([actor,data])=>withActorRules(data,actor));
  }
  const configured=spec.actors||spec.variants;
  if(Array.isArray(configured)&&configured.length){
    if(spec.family==='summon-skitterbots')return configured.filter(actor=>['SkitterbotCold','SkitterbotLightning'].includes(actor.id||actor.actor)).map(actor=>withActorRules(actor));
    if(spec.operation==='upgrade')return configured.filter(actor=>(actor.id||actor.actor)?.includes('Vaal')).map(actor=>withActorRules(actor));
    if(spec.actor&&typeof spec.count!=='object')return configured.filter(actor=>(actor.id||actor.actor)===spec.actor).map(actor=>withActorRules(actor));
    return configured.map(actor=>withActorRules(actor));
  }
  if(spec.kind==='spectre'&&s.allies.corpseProfile)return [s.allies.corpseProfile];
  if(spec.actorData||spec.profile)return [spec.actorData||spec.profile];
  if(typeof spec.actor==='string'&&sourceActors[spec.actor])return [{...sourceActors[spec.actor],actor:spec.actor}];
  if(typeof spec.actor==='string')return [{actor:spec.actor}];
  return Object.entries(sourceActors).map(([actor,data])=>withActorRules(data,actor));
}

function actorForSpawn(spec,s,unitIndex,draw){
  const actors=minionActors(spec,s);
  if(!actors.length)return {};
  if(spec.count&&typeof spec.count==='object'&&!Number.isSafeInteger(spec.count.min)){
    let at=unitIndex;
    for(const [actorId,count] of Object.entries(spec.count)){
      if(!Number.isSafeInteger(count)||count<=0)continue;
      if(at<count){
        return actors.find(actor=>actor.actor===actorId||actor.id===actorId||actor.kind===actorId)||
          actors.find(actor=>actor.actor?.includes(actorId)||actor.id?.includes(actorId))||actors[unitIndex%actors.length];
      }
      at-=count;
    }
  }
  const actor=actors[unitIndex%actors.length];
  if(Array.isArray(spec.actorWeights)&&spec.actorWeights.length===actors.length){
    const total=spec.actorWeights.reduce((sum,value)=>sum+Math.max(0,value),0);
    if(total>0){let roll=draw()*total;for(let i=0;i<actors.length;i++){roll-=Math.max(0,spec.actorWeights[i]);if(roll<0)return actors[i];}}
  }
  return actor;
}

function minionAction(unit,id){
  return unit.actionRules?.find(action=>action.id===id)||null;
}

function minionActionMultiplier(action){
  return action?.damageEffectiveness||action?.baseEffectiveness||action?.baseMultiplier||1;
}

export function minionDuration(spec,r){
  if(/spectre/.test(spec.family||'')&&r.spectreBaseDuration)
    return r.spectreBaseDuration*(1+(r.minionDurationPct||0)+(r.skillDurationPct||0))
      *(r.skillDurationFactor??1);
  if(spec.duration===null||spec.infiniteDuration)return null;
  const duration=Number.isFinite(spec.duration)?spec.duration:0;
  // Jorrhast's Blacksteel: less Animate Weapon duration (multiplicative).
  const less=spec.family==='animate-weapon'
    ?1-(r.animateWeaponDurationLessPct||0):1;
  return duration>0?duration*(1+(r.minionDurationPct||0)+(r.skillDurationPct||0))*(r.minionActionSupport?.duration??1)*less*(r.skillDurationFactor??1):null;
}


function minionSourceDamage(profile,spec,s){
  // PoB's actor table uses the RaisedSkeleton base scale of 2.45 as the
  // reference for translating monster damage to this game's combat scale.
  return profile.damage/2.45*actorLevelScale(actorDamageTable,spec.actorLevel,s.level);
}

function minionTravel(attackMode){
  return attackMode==='melee'||attackMode==='weapon' ? .5 : attackMode==='none' ? 0 : .15;
}

function minionActionMode(attackMode){
  return attackMode==='none'?'idle':'attack';
}

function setMinionProgress(unit){
  unit.actionProgress=unit.interval?Math.max(0,Math.min(1,unit.timer/unit.interval)):0;
  unit.cooldown=unit.interval?Math.max(0,unit.interval-unit.timer):0;
  unit.action=unit.travel>0?'move':minionActionMode(unit.attackMode);
}
export function placementDelay(mode,r={}){
  return mode==='totem' ? 4/(1+(r.totemPlacementSpeed||0)) : 4;
}

export function allyCapacity(mode,r={}){
  if(mode==='off')return r.minionSupport?.phantasm?.limit||0;
  if(mode==='minion'){
    const spec=r.minionArmySpec||r.minionSpec;
    return minionCapacity(spec,r)+(r.minionSupport?.phantasm?.limit||0);
  }
  if(mode!=='totem')return limit[mode];
  return totemLimitFor(r);
}

function vaalResource(s,spec){
  const instanceId=s.activeGemInstanceId;
  const profile=typeof instanceId==='string'&&s.gemInstances?.[instanceId]
    ? vaalSkillProfile(s,instanceId) : null;
  if(profile){
    const runtime=gemRuntimeFor(s,instanceId);
    const soulCharges=runtime.storedUses*profile.soulCost+runtime.vaalSouls;
    const soulReadyAt=s.elapsed+(runtime.soulPreventionRemaining||0);
    s.allies.soulCharges=soulCharges;
    s.allies.soulReadyAt=soulReadyAt;
    return {cost:profile.soulCost,soulCharges,soulReadyAt,runtime:true};
  }
  return {cost:spec?.soulCost||50,soulCharges:s.allies.soulCharges,soulReadyAt:s.allies.soulReadyAt,runtime:false};
}

function forceVaalCast(s){
  return typeof s.activeGemInstanceId==='string'&&s.vaalCastInstanceId===s.activeGemInstanceId;
}

function vaalSpawnCastReady(s,spec){
  const resource=vaalResource(s,spec);
  return s.elapsed+1e-9>=resource.soulReadyAt&&resource.soulCharges>=resource.cost;
}

function vaalSpawnBaseFallback(s,spec){
  return !forceVaalCast(s)&&spec?.trigger==='vaal-cast'&&spec.operation==='spawn'&&!vaalSpawnCastReady(s,spec)&&
    SKILLS.some(skill=>skill.effects?.minion?.family===spec.family&&skill.effects.minion.variant==='base');
}

function vaalUpgradeBaseFallback(s,spec){
  if(forceVaalCast(s)||spec?.trigger!=='vaal-cast'||spec.operation!=='upgrade')return false;
  const hasBaseMinion=s.allies.units.some(unit=>unit.family===spec.family&&unit.variant!=='vaal');
  return (!vaalSpawnCastReady(s,spec)||!hasBaseMinion)&&
    SKILLS.some(skill=>skill.effects?.minion?.family===spec.family&&skill.effects.minion.variant==='base');
}

export function minionMainCastAction(s,stats){
  const spec=minionConfigFor(s,stats);
  const resource=vaalResource(s,spec);
  if(forceVaalCast(s)&&spec?.trigger==='vaal-cast')return true;
  const hasBaseUpgrade=spec?.operation==='upgrade'&&
    s.allies.units.some(unit=>unit.family===spec.family&&unit.variant!=='vaal');
  if(vaalSpawnBaseFallback(s,spec))return true;
  if(vaalUpgradeBaseFallback(s,spec))return false;
  if(spec?.operation==='upgrade'&&!hasBaseUpgrade)return true;
  if(spec?.trigger==='vaal-cast'&&s.elapsed+1e-9<resource.soulReadyAt)return false;
  if(spec?.trigger==='vaal-cast'&&resource.soulCharges<resource.cost)return false;
  if(spec?.operation==='upgrade')return resource.soulCharges>=resource.cost&&
    s.allies.units.some(unit=>unit.family===spec.family&&unit.variant!=='vaal');
  if(spec?.trigger==='cast-and-attack-hit-trigger'&&
      s.allies.units.filter(unit=>unit.family===spec.family).length>=minionCapacity(spec,stats))return false;
  return Boolean(spec&&['cast','vaal-cast','cast-and-attack-hit-trigger','cast-and-resummon'].includes(spec.trigger||'cast'));
}

export function minionUsesBasicAttack(s,stats){
  const spec=minionConfigFor(s,stats);
  return Boolean(spec&&(spec.trigger?.startsWith('reservation')||
    spec.trigger==='cast-and-attack-hit-trigger'&&!minionMainCastAction(s,stats)||
    vaalUpgradeBaseFallback(s,spec)));
}

function withSpectreActionSupport(s,r,action){
  if(minionConfigFor(s,r)?.family!=='raise-spectre'||!action||s.supports?.includes('swift-affliction'))return r;
  const source=GEM_LEVEL_DATA['swift-affliction'];
  const required=source?.sourceSkillDefinition?.requireSkillTypes||[];
  const actionTypes=new Set(action.skillTypes||[]);
  if(action.sourceStats?.base_skill_effect_duration>0)actionTypes.add('Duration');
  if(action.damageOverTime)actionTypes.add('Damage');
  if(!required.some(type=>actionTypes.has(type)))return r;
  const group=equippedGemGroups(s).find(candidate=>candidate.active.some(member=>
    member.definition?.id==='raise-spectre'&&member.instance?.id===s.activeGemInstanceId))||
    equippedGemGroups(s).find(candidate=>candidate.active.some(member=>member.definition?.id==='raise-spectre'));
  const member=group?.supports.find(candidate=>candidate.instance?.definitionId==='swift-affliction');
  if(!member?.instance)return r;
  const level=Math.max(1,Math.min(source.values?.[0]?.length||1,member.instance.level));
  const percent=(source.values?.[0]?.[level-1]||0)/100;
  const qualityIncrease=Math.trunc(.5*(member.instance.quality||0))/100;
  const current=r.minionActionSupport||{};
  return {...r,minionActionSupport:{...current,
    dotMore:(current.dotMore??1)*(1+percent),
    duration:(current.duration??1)*.75,
    ailmentDuration:(current.ailmentDuration??1)*.75,
    increased:{...(current.increased||{}),dot:(current.increased?.dot||0)+qualityIncrease},
  }};
}

function baseUpgradeSpec(s,spec,stats){
  const skill=SKILLS.find(skill=>skill.effects?.minion?.family===spec.family&&skill.effects.minion.variant==='base');
  if(!skill)return spec;
  const baseState={...s,skillId:skill.id,
    gems:{...s.gems,[skill.id]:s.gems?.[s.skillId]},gemQuality:{...s.gemQuality,[skill.id]:s.gemQuality?.[s.skillId]}};
  const base=minionConfigFor(baseState,stats);
  return {...base,armyLimit:Math.min(base.armyLimit,spec.armyLimit)};
}

function requiresCorpse(spec){
  return spec.conditions?.sourceRequirements?.includes('corpse')||spec.conditions?.requiresCorpse;
}

function prepareMinionProxies(s,spec){
  if(spec.family==='raise-spectre'){
    const spectre=SPECTRE_CATALOG.find(entry=>entry.id===s.allies.selectedSpectreId)||
      SPECTRE_CATALOG.find(entry=>entry.id===DEFAULT_SPECTRE_ID);
    const actions=spectre.actions||[];
    const primary=actions.find(action=>action.actionMode!=='none'&&action.trigger==='actor-ai');
    const tags=spectre.monsterTags||[];
    const attackMode=primary?.actionMode||
      (tags.includes('caster')?'spell':tags.includes('ranged')?'ranged':'melee');
    s.allies.corpseProfile={...spectre,actor:spectre.id,id:spectre.id,nameZh:spectre.name,
      actorRule:{attackMode,primaryAction:primary?.id||null,damageParts:primary?.damageParts},
      actionRules:actions};
    return;
  }
  if(requiresCorpse(spec)&&spec.corpseProxy?.automatic){
    const zone=currentArea(s);
    const normal=monsterStats(zone,false,s.activeMap?0:s.riftTier);
    s.allies.corpseProfile={id:'corpse:'+zone.id,name:zone.name,life:normal.maxHp};
  }
}

export function minionCanCast(s,r){
  const selectedSpec=minionConfigFor(s,r);
  if(!selectedSpec||r.minionSkillActive===false||!minionMainCastAction(s,r)||s.allies.mode!=='minion'||
      s.elapsed+1e-9<s.allies.castReadyAt)return false;
  const spec=vaalSpawnBaseFallback(s,selectedSpec)?baseUpgradeSpec(s,selectedSpec,r):selectedSpec;
  const resource=vaalResource(s,spec);
  const force=forceVaalCast(s);
  const baseUpgrade=spec.operation==='upgrade'&&
    !s.allies.units.some(unit=>unit.family===spec.family&&unit.variant!=='vaal');
  if(spec.trigger==='vaal-cast'&&!baseUpgrade&&!force&&s.elapsed+1e-9<resource.soulReadyAt)return false;
  const capacity=minionCapacity(spec,r);
  if(!capacity)return false;
  if(spec.trigger==='vaal-cast'&&!baseUpgrade&&!force&&resource.soulCharges<resource.cost)return false;
  // Corpse-requiring summons need a socketed Desecrate for corpses
  // (Raise Zombie exempt with its no-corpse unique line).
  if(requiresCorpse(spec)){
    if(!hasDesecrateGem(s)&&!(spec.family==='raise-zombie'&&r.raiseZombieNoCorpse))
      return false;
    syncCorpsePool(s,r.additionalCorpses||0);
  }
  const requiresEquipmentItem=spec.conditions?.sourceRequirements?.includes('equipment-item');
  if((spec.weaponProxy===true||spec.weaponProxy?.required||spec.conditions?.requiresWeapon)&&!s.equipment.weapon&&!requiresEquipmentItem)return false;
  if(['animate-weapon','animate-guardian','blink-arrow','mirror-arrow','holy-strike'].includes(spec.family)&&!minionEquipmentFor(s,spec,r))return false;
  const requiresRangedWeaponItem=spec.conditions?.sourceRequirements?.includes('ranged-weapon-item-or-lingering-blade');
  if(requiresRangedWeaponItem&&!['bow','wand'].includes(s.equipment.weapon?.weaponType))return false;
  if(spec.conditions?.requiresBow&&s.equipment.weapon?.weaponType!=='bow')return false;
  const units=s.allies.units.filter(unit=>unit.family===spec.family);
  if(spec.operation==='upgrade')return !units.some(unit=>unit.variant!=='vaal')||
    units.filter(unit=>unit.variant==='vaal').length<(spec.limit||0)+minionFamilyLimit(spec,r);
  if(units.length<capacity)return true;
  if(spec.trigger==='vaal-cast'&&spec.operation==='spawn'&&units.some(unit=>unit.variant!=='vaal'))return true;
  if(spec.family==='summon-reaper')return Boolean(spec.special?.reaper?.recastAction);
  const refreshBefore=Number.isFinite(spec.refreshBefore)?spec.refreshBefore:Math.max(.5,(spec.castInterval||1)*2);
  return units.some(unit=>unit.ttl!==null&&unit.ttl<=refreshBefore);
}

function spawnMinionUnits(s,r,support={},countOverride,config){
  const spec=config||minionConfigFor(s,r);if(!spec)return 0;
  const equipmentSnapshot=minionEquipmentFor(s,spec,r);
  if(['animate-weapon','animate-guardian','blink-arrow','mirror-arrow','holy-strike'].includes(spec.family)&&!equipmentSnapshot)return 0;
  const a=s.allies,capacity=minionCapacity(spec,r),units=a.units.filter(unit=>unit.family===spec.family);
  const room=Math.max(0,capacity-units.length);
  let requested=countOverride??minionCount(spec,()=>randomDraw(s));
  const extraChance=spec.family==='summon-raging-spirit'?(spec.special?.ragingSpirit?.additionalMinionChancePct||0)/100:0;
  if(extraChance>0&&randomDraw(s)<extraChance)requested++;
  const count=Math.min(room,requested,100-a.units.length);
  if(!count)return 0;
  const duration=minionDuration(spec,r);
  const frenzy=support.minionSupport?.freshMeat;
  const sentinelAuraPool=support.divineSentinel?.auraPool||support.minionSupport?.divineSentinel?.auraPool||
    r.minionSupport?.divineSentinel?.auraPool;
  for(let index=0;index<count;index++){
    const actor=actorForSpawn(spec,s,index,()=>randomDraw(s));
    const profile=minionProfile({...spec,actorData:actor},s);
    const snapshot=(r.skeletonWieldWeapon&&['RaisedSkeleton','RaisedSkeletonMeleeVaal'].includes(profile.actorId||actor.id||actor.actor)?wieldedWeaponSnapshot(s):null)||equipmentSnapshot;
    const baseLife=actor.life??spec.baseLife??profile.life;
    const levelScale=actorLife(spec.actorLevel)/actorLife(s.level);
    const maxHp=minionMaxLife(r,baseLife,support,levelScale,spec.kind==='golem',spec.family);
    const interval=(snapshot?.interval||(profile.interval>0?profile.interval:1))/(spec.kind==='golem'?1+(r.golemCooldownRecoveryPct||0):1)/(r.minionAttackTimeYours&&spec.kind!=='spectre'?Math.max(.2,(profile.interval>0?profile.interval:1)):1);
    const id=a.nextUnitId++;
    const divineSentinelAura=Array.isArray(sentinelAuraPool)&&sentinelAuraPool.length
      ?structuredClone(sentinelAuraPool[Math.floor(randomDraw(s)*sentinelAuraPool.length)]):null;
    // ManaRegen and CurseEffectOnSelf remain in this source snapshot, but idle minions
    // have no mana pool or curse state. Their values must not create a player effect.
    const ttl=duration;
    const actorId=actor.id||actor.actor;
    const parts=snapshot?.damageParts||actor.actorRule?.damageParts||minionDamageParts({...spec,actor:actorId});
    const actorMode=actor.actorRule?.attackMode||actor.attackMode||
      (actor.skillList?.some(skill=>/Projectile/.test(skill))?'spell':
        actor.skillList?.some(skill=>/Bow|Arrow/.test(skill))||profile.range>15?'ranged':'melee');
    const rangedWeapon=snapshot?.items.some(item=>['bow','wand'].includes(item.weaponType));
    const attackMode=spec.family==='summon-skitterbots'?spec.attackMode:
      rangedWeapon?'ranged':spec.weaponProxy?.required?'weapon':actorMode;
    const weapon=spec.weaponProxy?.required||spec.attackMode==='weapon';
    const sourceStats=spec.sourceStats||{};
    const lifeMore=1+(sourceStats['active_skill_minion_life_+%_final']||0)/100;
    const sourceDamageMore=1+(sourceStats['active_skill_minion_damage_+%_final']||0)/100;
    const equippedWeapon=s.equipment.weapon;
    const weaponDamage=snapshot?Math.max(0,snapshot.damage):weapon?Math.max(0,r.mainHandDamage?.damage||
      (equippedWeapon?gearStats(equippedWeapon,s,true).weapon?.damage:0)||
      (spec.conditions?.sourceRequirements?.includes('equipment-item')?r.triggerBase*.22:0)):0;
    const damageScale=weapon?weaponDamage/Math.max(1,r.triggerBase*.22):minionSourceDamage(profile,spec,s);
    const actorDamage=spec.conditions?.grantedEffect?actorDamageTable[actorLevelIndex(spec.actorLevel)]*profile.damage:
      r.triggerBase*.22*damageScale*minionBaseDamageScale(r);
    const sourceBaseDamage=weapon?weaponDamage:Math.max(0,actorDamage);
    const qualityLifePct=((sourceStats['minion_maximum_life_+%']||0)+(sourceStats['maximum_life_+%']||0))/100;
    let life=spec.kind==='living-lightning'?1:Math.max(1,Math.round((maxHp*lifeMore*(1+qualityLifePct)+(snapshot?.life||0))*(1+(snapshot?.hpPct||0))));
    const energyShieldFromOwnerLifePct=(actor.energyShield||0)*.3*levelScale;
    const energyShieldFlat=snapshot?.energyShield||0;
    let maxEnergyShield=energyShieldFromOwnerLifePct*r.fullLife+energyShieldFlat+
      life*((r.minionLifeAsExtraES||0)+(spec.kind==='golem'?(r.golemLifeAsExtraES||0):0));
    { // Fleshcrafter life->ES conversion at spawn (full ES).
      const fraction=lifeToEsFraction((profile.resistances.chaos||0)
        +(snapshot?.resistances?.chaos||0)+(r.minionResistance||0),r);
      const converted=Math.round(life*fraction);
      if(converted>0){life=Math.max(1,life-converted);maxEnergyShield+=converted;}
    }
    const unit={id,family:spec.family,kind:spec.kind,actor:profile.actorId||spec.actor||'corpse',
      variant:spec.family==='summon-skitterbots'?(profile.actorId==='SkitterbotLightning'?'shock':'chill'):spec.variant||'base',
      hp:life,maxHp:life,ttl,duration,timer:0,travel:(r.minionsAggressive?0:minionTravel(attackMode)),interval,onslaughtUntil:0,
      baseLife:baseLife*lifeMore,levelScale,actorLevel:spec.actorLevel,
      damageScale,sourceBaseDamage,
      flatDamageScale:Math.max(.01,Math.min(1,sourceBaseDamage/Math.max(1,r.triggerBase||1))),
      ...(spec.attacks?{attacksRemaining:spec.attacks}:{}),
      sourceDamageMore,qualityDamagePct:((sourceStats['damage_+%']||0)+(sourceStats['minion_damage_+%']||0))/100,
      sourcePhysicalMore:1+(sourceStats['active_skill_minion_physical_damage_+%_final']||0)/100,
      sourceDoubleDamage:(sourceStats['minion_chance_to_deal_double_damage_%']||0)/100,
      sourceCriticalChance:(sourceStats['minion_critical_strike_chance_+%']||0)/100,
      sourceRegenPct:(sourceStats['minion_life_regeneration_rate_per_minute_%']||0)/6000,
      sourceMovementMore:1+(sourceStats['active_skill_minion_movement_velocity_+%_final']||0)/100,
      sourceAttackSpeed:(sourceStats['active_skill_minion_attack_speed_+%_final']||0)/100+
        (snapshot?.global?.attackSpeed||0)+
        Math.max(0,(spec.special?.ragingSpirit?.attackSpeedMore||1)-1),
      damageType:spec.damageType||profile.damageType||'physical',
      damageParts:parts,attackMode,accuracy:profile.accuracy,
      ...(snapshot?{equipmentSnapshot:{...structuredClone(snapshot),damage:weaponDamage}}:{}),
      // Chaos resistance is retained with the minion stats. Current enemy hit packets
      // do not contain chaos damage for minions, so it has no mitigation event yet.
      resistances:Object.fromEntries(['fire','cold','lightning','chaos'].map(type=>[type,
        (profile.resistances[type]||0)+(snapshot?.resistances?.[type]||0)+
          (type==='chaos'?(divineSentinelAura?.chaosResistance||0):(sourceStats['minion_elemental_resistance_%']||0))/100])),
      ...(divineSentinelAura?{divineSentinelAura:divineSentinelAura.id}:{}),
      physicalReduction:(spec.physicalReduction||0)+(snapshot?.global?.physicalReduction||0),
      regenPerSecond:(spec.regenPerSecond||0)+(snapshot?.global?.regen||0)+
        maxHp*(snapshot?.global?.lifeRegenPct||0)+
        maxHp*(divineSentinelAura?.lifeRegenerationPct||0)/100,
      armor:(actor.armour||actor.armor||0)*r.fullLife+(snapshot?.armor||0),
      energyShield:maxEnergyShield,maxEnergyShield,energyShieldFromOwnerLifePct,energyShieldFlat,
      conditions:{...spec.conditions,virulence:spec.conditions?.virulence?{...spec.conditions.virulence,stacks:s.allies.virulence}:undefined},
      actorRules:actor.actorRule||null,actionRules:actor.actionRules||[],special:spec.special||null,
      primaryAction:actor.actorRule?.primaryAction||null,
      actionCycleIndex:0,actionElementIndex:0,
      onSummonAction:spec.special?.onSummon?.skillId||null,lowLifeActionsFired:[],queuedAction:null,
      nextCorpseActionAt:0,corpsesConsumed:0,reaperBuffUntil:0,
      movementSpeed:(spec.movementSpeed||0)+(snapshot?.global?.movementSpeed||0)+(sourceStats['minion_movement_speed_+%']||0)/100,
      spawnedAt:s.elapsed,lastAttackAt:null,lastHitAt:null,retarget:spec.retarget!==false,
      supportFamily:spec.supportFamily||spec.family,action:'move',actionProgress:0,cooldown:interval,
      frenzyUntil:frenzy?.maxDurationMs?Math.min(s.elapsed+frenzy.maxDurationMs/1000,
        s.elapsed+(ttl??frenzy.maxDurationMs/1000)*frenzy.durationPctOfSummonDuration):0,
    };
    setMinionProgress(unit);a.units.push(unit);
  }
  // Mother's Embrace: minions use your Flasks when summoned. Each
  // flask is drunk once per summon batch at the reduced charge cost
  // (Minions have reduced Flask Charges used); the effect window is
  // extended by Minions' increased Flask Effect Duration and shared
  // to minions through the flasksApplyToMinions stats fold. Flasks
  // without enough charges are not drunk.
  if(count>0&&r.flasksApplyToMinions){
    for(const slot of s.flasks||[]){
      if(!slot?.flask||slot.flask.kind==='tincture')continue;
      const use=Math.max(1,Math.round(flaskChargesUse(slot.flask,r)*
        (1-Math.min(.9,r.minionFlaskChargesLessPct||0))));
      if(slot.charges<use)continue;
      slot.charges-=use;
      slot.activeUntil=Math.max(slot.activeUntil||0,s.elapsed+
        flaskDuration(slot.flask,r)*(1+(r.minionFlaskDurationPct||0)));
      slot.minionDrunkAt=s.elapsed;
    }
  }
  return count;
}

// Only committed player hit and offering events enter this path. Each linked
// active instance has its own sequential charge recovery queue, in seconds.
// A single cast settles as several hit segments against the one encounter
// target (e.g. Arc chain hops); those segments are one triggering hit for
// granted minions, so each source instance triggers at most once per tick.
const grantEventTicks=new WeakMap();
function grantMinionsForEvent(s,r,support,event){
  const offered=event.type==='offering';
  const effectId=offered?'SupportHiveborn':'SupportLivingLightning';
  const grantedEffects=support?.grantedEffects?.filter(grant=>grant.supportEffectId===effectId);
  if(!grantedEffects?.length)return;
  // Explicit source only: no 1号孔/socketSlot fallback.
  const sourceId=s.activeGemInstanceId;
  if(!sourceId||!s.gemInstances[sourceId])return;
  const key=sourceId+':'+effectId;
  let ticks=grantEventTicks.get(s.allies);
  if(!ticks){ticks=new Map();grantEventTicks.set(s.allies,ticks);}
  if(ticks.get(key)===s.elapsed)return;
  ticks.set(key,s.elapsed);
  const bonuses={trigger:support.trigger,grantedEffects};
  const result=advancePobSupportEvent(bonuses,{}, {...event,now:s.elapsed*1000},()=>randomDraw(s));
  for(const grant of result.granted)triggerMinionGrantedEffect(s,r,grant,sourceId);
}

export function triggerMinionGrantedEffect(s,r,grant,sourceId=s.activeGemInstanceId){
  const spec=minionGrantProfile(grant);
  if(!spec||!s.enemy||!['minion','off'].includes(s.allies.mode))return 0;
  // Fail closed without an explicit source gem instance.
  if(!sourceId||!s.gemInstances[sourceId])return 0;
  const army=s.allies;
  const queue=army.grantRecovery?.[sourceId]?.[spec.family]?.filter(at=>at>s.elapsed+1e-9)??[];
  if(queue.length>=spec.storedUses)return 0;
  const spawned=spawnMinionUnits(s,r,{minionSupport:r.minionSupport},undefined,spec);
  if(!spawned)return 0;
  for(const unit of army.units.slice(-spawned))unit.grantSourceId=sourceId;
  queue.push((queue.at(-1)??s.elapsed)+spec.cooldown/Math.max(.01,1+(r.globalCooldownRecovery||0)));
  army.grantRecovery??={};
  army.grantRecovery[sourceId]??={};
  army.grantRecovery[sourceId][spec.family]=queue;
  army.targetAt=s.enemy.startedAt;
  return spawned;
}

function spawnPhantasm(s,r,support){
  const config=support.minionSupport?.phantasm||support.phantasm;
  if(!config?.limit)return 0;
  const existing=s.allies.units.filter(unit=>unit.family==='support-phantasm').length;
  const room=Math.max(0,config.limit-existing);
  if(!room)return 0;
  const spec={family:'support-phantasm',kind:'phantasm',actor:'SummonedPhantasm',variant:'support',
    actorData:{id:'SummonedPhantasm',life:1.58,energyShield:.2,fireResist:40,coldResist:40,
      lightningResist:40,chaosResist:20,damage:1.1,attackTime:1.17,attackRange:46,accuracy:1,
      skillList:['SummonPhantasmFadingProjectile']},actorLevel:minionConfigFor(s,r)?.actorLevel||s.level,
    limit:config.limit,count:1,duration:config.durationMs/1000,attackMode:'spell',damageType:'physical',
    retarget:true,conditions:{phantasm:true},supportFamily:'phantasm'};
  return spawnMinionUnits(s,r,support,Math.min(1,room),spec);
}

// Unique-item granted/triggered summons (Spectral Wolves, Spiders,
// Void Spawn, Harbingers, golems from items, Mirage Warriors...).
// They ride the granted-minion channel so they survive syncAllies in
// every ally mode and never consume the player's minion capacity.
export function spawnUniqueSummon(s,r,{kind,cap=1,duration=0,level=20,
  name='',damageMorePct=0,weaponProxy=false,undamagable=false}={}){
  if(!kind||!s.allies)return 0;
  const family='unique-summon-'+kind;
  const existing=s.allies.units.filter(unit=>unit.family===family);
  const room=Math.max(0,cap-existing.length);
  if(!room)return 0;
  const spec={family,kind,actor:'UniqueSummon'+kind,variant:'unique',
    actorData:{id:'UniqueSummon'+kind,life:undamagable?1e9:2.2,
      energyShield:.2,fireResist:40,coldResist:40,lightningResist:40,
      chaosResist:20,damage:undamagable?0:1,attackTime:1,attackRange:12,
      accuracy:1,skillList:[]},
    actorLevel:Math.min(90,Math.max(1,level*4)),limit:cap,count:1,
    duration:duration||null,attackMode:weaponProxy?'weapon':'melee',
    damageType:'physical',retarget:true,
    conditions:{grantedEffect:true},supportFamily:family,
    sourceStats:{'active_skill_minion_damage_+%_final':damageMorePct}};
  const spawned=spawnMinionUnits(s,r,{minionSupport:r.minionSupport},
    Math.min(1,room),spec);
  if(spawned&&s.enemy)s.allies.targetAt=s.enemy.startedAt;
  return spawned;
}

export function castMinion(s,r,support={}){
  const selectedSpec=minionConfigFor(s,r);
  if(!selectedSpec||!minionCanCast(s,r))return false;
  const spec=vaalSpawnBaseFallback(s,selectedSpec)?baseUpgradeSpec(s,selectedSpec,r):selectedSpec;
  prepareMinionProxies(s,spec);
  let count=0,isVaalCast=spec.trigger==='vaal-cast';
  if(spec.operation==='upgrade'){
    const candidates=s.allies.units.filter(unit=>unit.family===spec.family&&unit.variant!=='vaal');
    if(!candidates.length){
      const base=baseUpgradeSpec(s,spec,r);
      count=spawnMinionUnits(s,r,support,1,base);
      isVaalCast=false;
    }else{
    const remaining=Math.max(0,(spec.limit||0)+minionFamilyLimit(spec,r)-s.allies.units.filter(unit=>unit.family===spec.family&&unit.variant==='vaal').length);
    const upgradedActors=minionActors(spec,s);
    for(const unit of candidates.slice(0,Math.min(minionCount(spec,()=>randomDraw(s)),remaining))){
      unit.variant='vaal';unit.ttl=minionDuration(spec,r);unit.duration=unit.ttl;
      unit.upgradeDamageMore=1+(spec.sourceStats['vaal_upgrade_minion_damage_+%_final']||0)/100;
      unit.damageTakenMore=1+(spec.sourceStats['vaal_upgrade_minion_damage_taken_+%_final']||0)/100;
      const actorId=unit.actor;
      const actor=upgradedActors.find(candidate=>(candidate.id||candidate.actor)===actorId+'Vaal')||
        upgradedActors.find(candidate=>(candidate.id||candidate.actor)?.replace(/Vaal$/,'')===actorId)||
        upgradedActors.find(candidate=>(candidate.id||candidate.actor)?.includes('Vaal'));
      if(actor){
        const upgradedActorId=actor.id||actor.actor,profile=minionProfile({...spec,actorData:actor},s);
        unit.actor=upgradedActorId;unit.actorRules=actor.actorRule||null;unit.actionRules=actor.actionRules||[];
        unit.primaryAction=actor.actorRule?.primaryAction||null;
        unit.actionCycleIndex=0;unit.queuedAction=null;delete unit.actionReadyAt;
        unit.actorLevel=spec.actorLevel;
        unit.damageParts=minionDamageParts({...spec,actor:upgradedActorId});unit.damageScale=minionSourceDamage(profile,spec,s);
        unit.sourceBaseDamage=Math.max(0,r.triggerBase*.22*unit.damageScale*minionBaseDamageScale(r));
        unit.interval=profile.interval;unit.accuracy=profile.accuracy;unit.resistances=profile.resistances;
        unit.baseLife=actor.life||unit.baseLife;unit.levelScale=actorLife(spec.actorLevel)/actorLife(s.level);
        unit.attackMode=actor.actorRule?.attackMode||spec.attackMode||'melee';
        unit.travel=minionTravel(unit.attackMode);unit.special=spec.special||unit.special;
      }
      count++;
    }
    }
  }else if(spec.family==='summon-reaper'&&spec.special?.reaper?.recastAction&&
      s.allies.units.some(unit=>unit.family==='summon-reaper')){
    const unit=s.allies.units.find(unit=>unit.family==='summon-reaper');
    unit.queuedAction=spec.special.reaper.recastAction;
    unit.recastAt=s.elapsed;
    count=1;
  }else{
    const capacity=minionCapacity(spec,r),family=s.allies.units.filter(unit=>unit.family===spec.family);
    if(isVaalCast&&spec.operation==='spawn'){
      const needed=Math.max(0,family.length+minionCount(spec,()=>randomDraw(s))-capacity);
      const replaced=family.filter(unit=>unit.variant!=='vaal').slice(0,needed);
      if(replaced.length)s.allies.units=s.allies.units.filter(unit=>!replaced.includes(unit));
    }else if(family.length>=capacity){
      const oldest=family.filter(unit=>unit.ttl!==null).sort((a,b)=>a.ttl-b.ttl)[0];
      if(oldest)s.allies.units.splice(s.allies.units.indexOf(oldest),1);
    }
    count=spawnMinionUnits(s,r,support,undefined,spec);
  }
  if(!count)return false;
  if(r.onslaughtOnGolemSeconds>0&&spec.kind==='golem')
    s.onslaughtUntil=Math.max(s.onslaughtUntil||0,s.elapsed+r.onslaughtOnGolemSeconds);
  const a=s.allies;
  if(isVaalCast){
    const resource=vaalResource(s,spec);
    if(!resource.runtime){
      a.soulCharges-=spec.soulCost||50;
      a.soulReadyAt=s.elapsed+(spec.soulCooldown||20);
    }
  }
  if(requiresCorpse(spec))consumeCorpses(s,1,r.additionalCorpses||0);
  const cooldown=spec.cooldown||spec.castInterval||1;
  a.castReadyAt=s.elapsed+cooldown;a.castCooldown=cooldown;
  a.sourceSkillId=s.skillId;
  s.recent.minionSkill=s.elapsed;
  return true;
}

function randomDraw(s){
  let value=s.seed|0;value^=value<<13;value^=value>>>17;value^=value<<5;
  s.seed=value>>>0||1;return (s.seed>>>0)/4294967296;
}

// Herald minions belong to the reserved herald skill, not only to the
// selected main skill: a poison main skill with Herald of Agony reserved
// still gains Virulence and fields the crawler (and likewise Purity
// sentinels on eligible kills).
function reservedHeraldSpec(s,r,skillId){
  const active=Object.values(r.persistentSkillStatus||{})
    .some(status=>status.id===skillId&&status.active);
  if(!active&&s.skillId!==skillId)return null;
  if(s.skillId===skillId)return minionConfigFor(s,r);
  return minionConfigFor({...s,skillId},r);
}
const virulenceDecayInterval=stacks=>Math.max(.033,.533-.0125*Math.max(0,stacks));

export function onMinionSkillHit(s,r,support,{isAttack=false,amount=0,poisoned=false,sourceUnitId,action,damageParts,equipmentOnly=false}={}){
  let spec=minionConfigFor(s,r);const e=s.enemy;
  if(!e||amount<=0)return;
  if(equipmentOnly){
    const unit=s.allies.units.find(ally=>ally.id===sourceUnitId);
    if(!unit||!damageParts)return;
    applyMinionWither(e,r.minionWitherChance||0,()=>randomDraw(s));
    // Rallying Cry ally buff: added damage from the caster's weapon,
    // doubled on minions (100% more effect of the buff on minions).
    if(r.rallyingAllyAdded){
      for(const [type,range] of Object.entries(r.rallyingAllyAdded))
        original[type]=(original[type]||0)
          +(range[0]+range[1])/2*2*actionMultiplier;
    }
    const actionSupport=r.minionActionSupport||{};
    const physical=Math.max(0,damageParts.physical||0),chaos=Math.max(0,damageParts.chaos||0);
    const chance=actionSupport.brutality?0:Math.min(1,Math.max(0,r.minionPoisonChance||0));
    if(chance>0&&physical+chaos>0){
      // Same batch-4 rules as action ailments: parts already carry the
      // minion pools (no squaring), player poison pools never apply, and
      // crit-inflicted poison carries the fixed 1.5x in expectation.
      // Without an action (pack allies) the parts are hit-expected and
      // carry no support ailment rows, so only those rows join here.
      const delta=type=>{
        const generic=minionSupportDamage(unit,s,r,type,false,action,[type],false);
        return generic>0
          ?minionSupportDamage(unit,s,r,type,false,action,[type],false,'poison')/generic:0;
      };
      const critExpected=action
        ?1+.5*minionCriticalStrike(unit,s,r,action).chance:1;
      const rate=(action
        ? .3*(physical*delta('physical')+chaos*delta('chaos'))*critExpected
        : .3*(physical+chaos)*(1+(actionSupport.increased?.poison||0)
          +(actionSupport.increased?.dot||0)))
        *(1+(r.minionDotMultiplier||0));
      if(rate>0&&randomDraw(s)<chance){
        e.ailments??=[];
        e.ailments.push({kind:'poison',rate,remaining:2*(actionSupport.ailmentDuration||1),
          ...(action?.id?{sourceActionId:action.id}:{}),sourceUnitId:unit.id});
      }
    }
    return;
  }
  if(r.damageParts?.lightning>0)grantMinionsForEvent(s,r,support,{type:'hit',lightningDamage:r.damageParts.lightning});
  if((e.isBoss||e.rarity==='rare'||e.rarity==='unique')&&support.minionSupport?.phantasm?.rareUniqueHitChance>0&&
      randomDraw(s)<support.minionSupport.phantasm.rareUniqueHitChance)spawnPhantasm(s,r,support);
  if(isAttack){
    for(const unit of s.allies.units)if(unit.conditions?.attackHitTrigger&&s.elapsed>=(unit.triggerReadyAt||0)){
      const relic=unit.special?.holyRelic;
      const chance=(relic?.attackHitTriggerChancePct||100)/100;
      if(randomDraw(s)<chance){
        unit.triggerReadyAt=s.elapsed+(relic?.cooldown||.3);
        unit.queuedAction='RelicTriggeredNova';unit.triggerQueued=true;
      }
    }
  }
  if(!spec){
    // Secondary herald: no main-skill army, but Virulence still gains.
    spec={trigger:'none',sourceStats:{}};
  }
  if(spec.operation==='upgrade')spec=baseUpgradeSpec(s,spec,r);
  if(spec.trigger==='debuffed-enemy-kill'){
    e.minionDebuffUntil=s.elapsed+spec.sourceStats.base_skill_effect_duration/1000*
      (1+(r.skillDurationPct||0))*(support.duration??1);
    e.minionDebuffSkill=s.skillId;
  }
  if(spec.trigger==='attack-hit'&&isAttack){
    spawnMinionUnits(s,r,support,1);
  }
  const sourceStats=spec.sourceStats||{};
  const rareHitChance=(sourceStats['dominating_blow_chance_to_summon_on_hitting_unqiue_%']||
    sourceStats['absolution_blast_chance_to_summon_on_hitting_rare_or_unique_%']||
    sourceStats['herald_of_light_summon_champion_on_unique_or_rare_enemy_hit_%']||0)/100;
  const eligibleHit=e.isBoss||e.rarity==='unique'||e.rarity==='rare'&&spec.family!=='dominating-blow';
  if(eligibleHit&&rareHitChance&&randomDraw(s)<rareHitChance){
    summonSentinel(s,r,support,spec,'normal');
  }
  const agonySpec=spec.trigger==='reservation-and-virulence'?spec
    :reservedHeraldSpec(s,r,'herald-of-agony');
  if(agonySpec?.trigger==='reservation-and-virulence'){
    const agonyStats=agonySpec.sourceStats||{};
    const chance=Math.min(1,(r.poisonChance||0)+(r.mainHandDamage?.poisonChance||0)+
      (support.poisonChance||0)+(agonyStats['skill_buff_grants_chance_to_poison_%']||0)/100);
    if(poisoned||randomDraw(s)<chance){
      // Poisoning at 0 Virulence grants 2 stacks (original); decay is
      // one stack per 533ms minus 12.5ms per stack, floor 33ms.
      const gain=s.allies.virulence<=0?2:1;
      s.allies.virulence=Math.min(agonySpec.conditions.virulence.max+(r.maxVirulenceBonus||0),
        s.allies.virulence+gain);
      s.allies.virulenceUntil=s.elapsed+4;
      if(!(s.allies.virulenceDecayAt>s.elapsed))
        s.allies.virulenceDecayAt=s.elapsed+virulenceDecayInterval(s.allies.virulence);
      if(!poisoned){
        const poisonMore=1+(agonyStats['herald_of_agony_poison_damage_+%_final']||0)/100;
        e.ailments||=[];e.ailments.push({kind:'poison',rate:amount*.3*poisonMore,remaining:2});
      }
    }
  }
}

function summonSentinel(s,r,support,spec,rarity){
  const units=s.allies.units.filter(unit=>unit.family===spec.family&&unit.hp>0);
  if(spec.limitsByRarity){
    const sameRarity=units.filter(unit=>unit.variant!=='vaal'&&unit.rarity===rarity);
    if(sameRarity.length>=spec.limitsByRarity[rarity])return false;
  }else if(units.length>=minionCapacity(spec,r)){
    const oldest=units.filter(unit=>unit.variant!=='vaal').sort((a,b)=>a.ttl-b.ttl)[0];
    if(!oldest)return false;
    oldest.hp=oldest.maxHp;
    oldest.ttl=oldest.duration;
    return true;
  }
  if(!spawnMinionUnits(s,r,support,1,spec))return false;
  if(spec.limitsByRarity)s.allies.units.at(-1).rarity=rarity;
  return true;
}

export function onMinionEnemyKill(s,r,support={}){
  let spec=minionConfigFor(s,r);const e=s.enemy;if(!e)return;
  const resource=vaalResource(s,spec);
  if(!resource.runtime&&s.elapsed>=s.allies.soulReadyAt)
    s.allies.soulCharges=Math.min(1000,s.allies.soulCharges+(e.isBoss?12:6));
  if(!s.enemy?.destroyed)addCorpses(s,1,r.additionalCorpses||0);
  if(support.minionSupport?.phantasm?.killChance>0&&randomDraw(s)<support.minionSupport.phantasm.killChance)spawnPhantasm(s,r,support);
  if(!spec||!['debuffed-enemy-kill','reservation-and-eligible-kill'].includes(spec.trigger)){
    // Secondary Herald of Purity: eligible kills field sentinels even
    // when another skill is selected.
    const puritySpec=reservedHeraldSpec(s,r,'herald-of-purity');
    if(puritySpec&&!e.allyKill&&r.minionReservationActive!==false){
      const rarity=['magic','rare'].includes(e.rarity)?e.rarity:'normal';
      summonSentinel(s,r,support,puritySpec,rarity);
    }
    if(!spec)return;
  }
  if(spec.operation==='upgrade')spec=baseUpgradeSpec(s,spec,r);
  if(!['debuffed-enemy-kill','reservation-and-eligible-kill'].includes(spec.trigger))return;
  const consumesCorpse=spec.trigger==='debuffed-enemy-kill';
  if(consumesCorpse&&(e.isBoss||e.rarity==='unique'||e.minionDebuffSkill!==s.skillId||!(e.minionDebuffUntil>s.elapsed)))return;
  if(!consumesCorpse&&(e.allyKill||r.minionReservationActive===false))return;
  const rarity=['magic','rare'].includes(e.rarity)?e.rarity:'normal';
  if(consumesCorpse&&!hasDesecrateGem(s))return;
  if(summonSentinel(s,r,support,spec,rarity)&&consumesCorpse)consumeCorpses(s,1,r.additionalCorpses||0);
}

// Ally elemental ailments (enemy hits in empowered maps, same chance
// channel as the player). Chill/freeze slow the ally action clock,
// shock increases damage taken, ignite burns over time. Sign of the
// Sin Eater redirects the application to the player instead (engine).
export function inflictAllyAilment(s,r,unit,raw,random,{dryRun=false}={}){
  const chance=Math.min(1,Math.max(0,r.enemyAilmentChance||0));
  if(!unit||!(raw>0)||chance<=0||random(s)>=chance)return null;
  const element=['fire','cold','lightning'][s.zoneId%3];
  if(dryRun)return element==='fire'?'ignite':element==='cold'?'freeze':'shock';
  if(element==='fire'){
    const rate=raw*.25*.9;
    if(rate>=(unit.igniteRate||0))unit.igniteRate=rate;
    unit.igniteUntil=s.elapsed+4;
    return 'ignite';
  }
  if(element==='cold'){
    unit.chillEffect=.2;unit.chillUntil=s.elapsed+2;
    unit.freezeUntil=s.elapsed+1;
    return 'freeze';
  }
  unit.shockEffect=.2;unit.shockUntil=s.elapsed+2;
  return 'shock';
}
// Garb of the Ephemeral: nearby allies' action speed cannot be
// modified below base value (1), however strong the slow.
export function allyActionSpeed(s,r,unit,speed){
  let slowed=speed;
  if(unit.freezeUntil>s.elapsed)slowed=0;
  else if(unit.chillUntil>s.elapsed)
    slowed=speed*(1-Math.min(.3,unit.chillEffect||.2));
  return r.allyActionSpeedFloor?Math.max(1,slowed):slowed;
}
function tickAllyIgnite(s,unit){
  if(unit.igniteUntil>s.elapsed&&(unit.igniteRate||0)>0){
    const resistance=Math.min(.75,unit.resistances?.fire??.4);
    unit.hp-=unit.igniteRate*.25*(1-resistance);
  }
}

// The front unit takes hits first. The last surviving member is always the caster.
export function allyClock(s,r,unit){
  if(allyMode(s)==='pack'){
    const caster=unit===s.allies.units.at(-1);
    const bonus=caster?r.minionCastSpeed:r.minionAttackSpeed;
    const speed=caster?r.minionShield?.castSpeed:r.minionShield?.attackSpeed;
    const onslaught=unit.onslaughtUntil>s.elapsed ? .2 : 0;
    const recentSummon=createdRecently(s,unit);
    const movementSpeed=Math.max(0,1+(r.minionMovementSpeed||0)+(r.minionShield?.movementSpeed||0)+onslaught
      +(r.allyAura?.movementSpeed||0)
      +(recentSummon?r.minionRecentMovementSpeedPct||0:0));
    const travelTime=unit.travel===0?0:unit.travel/movementSpeed;
    return {caster,speed:allyActionSpeed(s,r,unit,1+(bonus||0)+(speed||0)+onslaught
      +(caster?r.allyAura?.castSpeed||0:r.allyAura?.attackSpeed||0)+allyFrenzyCount(s,unit)*.04
      +(unit.kind==='golem'?(r.golemAttackCastSpeedPct||0):0)
      +(recentSummon?r.minionRecentAttackCastSpeedPct||0:0)),
      interval:actionInterval.pack,
      movementSpeed:allyActionSpeed(s,r,unit,movementSpeed),travelTime};
  }
  const tags=skillFor(s)?.tags??[];
  const bonus=tags.includes('攻击')?r.totemAttackSpeed:tags.includes('法术')?r.totemCastSpeed:0;
  const speed=1+(bonus||0);
  return {speed:allyActionSpeed(s,r,unit,
      r.totemActionSpeedFloor?Math.max(1,speed):speed),
    interval:actionInterval.totem,movementSpeed:0,travelTime:0};
}

// Encounter distance is represented by base-speed walking seconds in this
// idle battlefield. Melee warriors close farther than the ranged caster.
function approachEnemy(s){
  const a=s.allies;
  a.targetAt=s.enemy?s.enemy.startedAt:null;
  for(const unit of a.units)unit.travel=unit===a.units.at(-1) ? .25 : .5;
}

function allyLife(mode,r){
  if(mode==='totem')return Math.max(1,Math.round(r.fullLife*.55*(1+(r.totemLifePct||0))));
  const shield=r.minionShield;
  const life=(r.fullLife*.3+(shield?.maxHp||0))*(1+(r.minionLifePct||0)+(shield?.hpPct||0));
  const ward=(shield?.energyShield||0)*(1+(shield?.energyShieldPct||0));
  return Math.max(1,Math.round(life+ward));
}

export function syncAllies(s,r){
  const a=s.allies;
  if(a.grantRecovery){
    for(const [id,families] of Object.entries(a.grantRecovery)){
      for(const [family,queue] of Object.entries(families)){
        if(!s.gemInstances[id]||queue.at(-1)<=s.elapsed)delete families[family];
      }
      if(!Object.keys(families).length)delete a.grantRecovery[id];
    }
    if(!Object.keys(a.grantRecovery).length)delete a.grantRecovery;
  }
  if(!r.convocationLevel||!['pack','minion'].includes(a.mode))delete a.convocationAt;
  if(r.ancestralBond&&a.mode!=='totem'&&a.mode!=='minion'){
    a.mode='totem';
    dismiss(s,r);
  }
  const armySpec=minionArmyConfigFor(s,r);
  const sameFamily=armySpec&&a.units.some(unit=>unit.family===armySpec.family);
  if(a.mode==='minion'&&!armySpec){
    a.mode='off';dismiss(s,r);
  } else if(a.mode==='minion'&&a.sourceSkillId!==s.skillId&&!isAutomaticMinionAction(s)&&
      !hasEquippedMinionSource(s,a.sourceSkillId)){
    if(sameFamily)a.sourceSkillId=s.skillId;
    else {a.mode='off';dismiss(s,r);}
  }
  if(a.mode==='minion'&&a.targetAt!==(s.enemy?.startedAt??null)){
    a.targetAt=s.enemy?.startedAt??null;
    for(const unit of a.units)if(unit.retarget)unit.travel=r.minionsAggressive?0:minionTravel(unit.attackMode);
  }
  const capacity=allyCapacity(a.mode,r);
  if(a.mode==='off'){
    let phantasms=0;
    a.units=a.units.filter(unit=>isGrantedMinion(unit)||unit.family==='support-phantasm'&&++phantasms<=capacity);
    const targetAt=a.units.length?(s.enemy?.startedAt??null):null;
    if(a.targetAt!==targetAt){
      a.targetAt=targetAt;
      for(const unit of a.units)if(unit.retarget)unit.travel=r.minionsAggressive?0:minionTravel(unit.attackMode);
    }
    for(const unit of a.units){
      const maxHp=unit.kind==='living-lightning'?1:Math.max(1,Math.round(minionMaxLife(r,unit.baseLife||1,{minionSupport:r.minionSupport},unit.levelScale||1,unit.kind==='golem',unit.family)));
      syncMinionVitals(unit,r,maxHp);
    }
    return;
  }
  if(a.mode==='minion'){
    const family=armySpec?.family;
    const familyUnits=a.units.filter(unit=>unit.family===family),mainCapacity=minionCapacity(armySpec,r);
    for(const excess of familyUnits.slice(mainCapacity))a.units.splice(a.units.indexOf(excess),1);
    const phantasms=a.units.filter(unit=>unit.family==='support-phantasm');
    for(const excess of phantasms.slice(r.minionSupport?.phantasm?.limit||0))a.units.splice(a.units.indexOf(excess),1);
    for(const unit of a.units){
      let maxHp=unit.kind==='living-lightning'?1:minionMaxLife(r,unit.baseLife||1,{minionSupport:r.minionSupport},unit.levelScale||1,unit.kind==='golem',unit.family);
      if(unit.equipmentSnapshot)maxHp=Math.max(1,Math.round((maxHp+unit.equipmentSnapshot.life)*(1+unit.equipmentSnapshot.hpPct)));
      const reaper=a.units.find(ally=>ally.family==='summon-reaper');
      if(reaper&&unit.family!=='summon-reaper')maxHp=Math.max(1,Math.round(maxHp*(1+(reaper.special?.reaper?.nonReaperMinionLifePct||0)/100)));
      syncMinionVitals(unit,r,Math.max(1,Math.round(maxHp)));
    }
    a.castCooldown=Math.max(0,a.castReadyAt-s.elapsed);
    return;
  }
  if(a.units.length>capacity)a.units.length=capacity;
  if(!a.units.length)return;
  const maxHp=allyLife(a.mode,r);
  for(const unit of a.units){
    if(unit.maxHp===maxHp)continue;
    unit.hp=unit.hp/unit.maxHp*maxHp;
    unit.maxHp=maxHp;
  }
}

export function validateAllyLimits(s,r){
  if(s.allies.convocationAt!==undefined&&!r.convocationLevel)throw Error('号召计时缺少装备来源。');
  if(s.allies.mode==='minion'&&(!minionArmyConfigFor(s,r)||
      s.allies.sourceSkillId!==s.skillId&&!isAutomaticMinionAction(s)&&
      !hasEquippedMinionSource(s,s.allies.sourceSkillId)))throw Error('召唤物来源与已装备技能不符。');
  if(s.allies.units.filter(unit=>!isGrantedMinion(unit)).length>allyCapacity(allyMode(s),r)||r.ancestralBond&&allyMode(s)==='pack'){
    throw Error('随从或图腾数量与当前天赋不符。');
  }
}

export function dismiss(s,r){
  delete s.allies.convocationAt;
  delete s.allies.preyReadyAt;
  s.allies.units=[];
  s.allies.targetAt=null;
  s.allies.sourceSkillId=null;
  s.allies.castReadyAt=s.elapsed;
  s.allies.castCooldown=0;
  s.allies.lastAllyHit=null;
  s.allies.ready=s.elapsed+placementDelay(s.allies.mode,r);
}
export function allyAction(s,id,r={}){
  const a=s.allies;
  if(id==='recall'){
    if(!a.units.length)return {ok:false,message:'没有存活的随从可以召回。'};
    if(s.elapsed<a.recallAt)return {ok:false,message:'召回仍在冷却。'};
    for(const u of a.units){u.hp=u.maxHp;u.timer=0;}
    if(a.mode==='pack')approachEnemy(s);
    a.recallAt=s.elapsed+12;return {ok:true,message:'存活的随从已回满生命，重新开始行动。'};
  }
  if(typeof id!=='string'||!Object.hasOwn(limit,id))return {ok:false,message:'随从阵型无效。'};
  if(r.ancestralBond&&id!=='totem')return {ok:false,message:'先祖魂约生效时由图腾代施，返还天赋后可更换阵型。'};
  const old=allyMode(s);a.mode=id;
  if(allyMode(s)!==old)dismiss(s,r);
  return {ok:true,message:allyMode(s)==='off'?'已撤回随从。':allyMode(s)==='pack'?'已选择双侍从。':'已选择代施图腾。'};
}

export function selectSpectre(s,spectreId,r={}){
  if(minionConfigFor(s,r)?.family!=='raise-spectre')return {ok:false,message:'当前主技能不是召唤幽魂。'};
  const spectre=SPECTRE_CATALOG.find(entry=>entry.id===spectreId);
  if(!spectre)return {ok:false,message:'幽魂类型无效。'};
  if(s.allies.selectedSpectreId===spectre.id)return {ok:true,message:'幽魂类型未改变。'};
  s.allies.selectedSpectreId=spectre.id;
  if(s.allies.mode==='minion'){
    dismiss(s,r);
    s.allies.mode='minion';
    s.allies.sourceSkillId=s.skillId;
    s.allies.targetAt=s.enemy?.startedAt??null;
    s.allies.castReadyAt=s.elapsed;
  }
  return {ok:true,message:'幽魂类型已改为'+spectre.name+'，自动重新召唤。'};
}

// PoB's default minion weapon has 5% base crit and monsters deal 130% on crit.
// Average each hit without consuming the player's random rolls.
function minionCritFactor(s,r,caster){
  const shield=r.minionShield;
  const flat=caster?shield?.spellCritFlat:shield?.attackCritFlat;
  const base=.05+(r.allyAura?.critChance||0)+(flat||0);
  const spellBonus=caster?shield?.spellCritChancePct:0;
  const increased=(r.minionCritChancePct||0)+(shield?.critChancePct||0)+(spellBonus||0)
    +(r.allyAura?.critChancePct||0)+(caster?r.allyAura?.spellCritChancePct||0:0);
  const perTenThousand=Math.round(base*(1+increased)*10000);
  const mark=curseCritBonus(s,s.enemy);
  const chance=Math.min(1,Math.max(0,perTenThousand/10000+mark.chance));
  const extraTaken=Math.max(0,1-monsterModEffects(s.enemy).critDamageTakenReduced-(r.mapMods?.critExtraTakenReduced||0));
  return 1+chance*(.3+(r.minionCritMulti||0)+(shield?.critMulti||0)+mark.multi)*extraTaken;
}
function allyAuraDamageScale(r){
  const increase=r.globalIncrease||1;
  return Math.max(0,increase-(r.skillAuraDamagePct||0)+(r.allyAura?.damagePct||0))/increase;
}
function minionBaseDamageScale(r){
  const increase=r.globalIncrease||1;
  return Math.max(0,increase-(r.skillAuraDamagePct||0))/increase;
}
// The 65% proxy hit is the baseline. Apply only the change in expected critical damage.
function totemCritFactor(r){
  if(!r.critChance||(!r.totemCritChancePct&&!r.totemCritMulti))return 1;
  const baseChance=r.critChance/(1+r.critChancePct);
  const chance=Math.min(1,r.critChance+baseChance*(r.totemCritChancePct||0));
  const multiplier=Math.max(1,r.critMulti+(r.totemCritMulti||0));
  return (1+chance*(multiplier-1))/(1+r.critChance*(r.critMulti-1));
}

function minionSupportDamage(unit,s,r,damageType=null,critical=true,action=null,damagePath=null,hit=true,ailmentKind=null,nativeDot=false){
  const support=r.minionSupport||{},frenzy=s.elapsed<(unit.feedingFrenzyUntil||0),fresh=s.elapsed<(unit.frenzyUntil||0);
  const actionSupport=r.minionActionSupport||{};
  const equipment=unit.equipmentSnapshot?.global||{};
  const sourceStats=nativeDot?minionActionSourceStatsAtLevel(action,unit.actorLevel):{};
  const spellModifiers=!nativeDot||sourceStats.spell_damage_modifiers_apply_to_skill_dot>0;
  let increased=(support.damagePct||0)+(r.minionPct||0)+(equipment.damagePct||0)+(unit.qualityDamagePct||0)+
    (r.conduitCharges?.frenzy||0)*.04+
    (r.allyAura?.damagePct||0)+(actionSupport.increased?.all||0);
  if(isHeraldMinion(unit)){
    increased+=r.heraldSkillDamagePct||0;
    if(ailmentKind||nativeDot)increased+=r.heraldSkillDotPct||0;
  }
  if(r.minionDamageVsIgnitedPct&&s.enemy?.ailments?.some(ailment=>
    ailment.kind==='ignite'&&ailment.remaining>0&&ailment.rate>0))
    increased+=r.minionDamageVsIgnitedPct;
  for(const type of damagePath||[]){
    let typeIncrease=actionSupport.increased?.[type]||0;
    if(type==='physical'&&actionSupport.meleePhysicalIncreased&&(nativeDot||action?.actionMode!=='melee'))
      typeIncrease-=actionSupport.meleePhysicalIncreased;
    increased+=typeIncrease;
  }
  if(spellModifiers&&action?.actionMode==='spell')increased+=actionSupport.increased?.spell||0;
  if(!nativeDot&&action?.actionMode==='melee')increased+=actionSupport.increased?.melee||0;
  if(ailmentKind||nativeDot){
    increased+=actionSupport.increased?.dot||0;
    if(ailmentKind)increased+=actionSupport.increased?.[ailmentKind]||0;
    if(ailmentKind==='bleed')increased+=(unit.special?.reaper?.bleedDamagePct||0)/100;
    if(ailmentKind==='ignite'||nativeDot&&['fire','cold','lightning'].includes(damageType))increased+=actionSupport.increased?.elemental||0;
  }
  // Placed-banner aura reaches allies too (batch 4): Rallying Icon's
  // increased attack damage joins the increased pool for attack actions.
  if(r.placedBanner?.attackPct&&action&&['melee','ranged','weapon'].includes(action.actionMode))
    increased+=r.placedBanner.attackPct;
  if(!nativeDot&&action&&['melee','ranged','weapon'].includes(action.actionMode))increased+=(equipment.attackPct||0);
  if(damageType){
    increased+=equipment[damageType==='physical'?'physicalPct':damageType+'Pct']||0;
    if(['fire','cold','lightning'].includes(damageType))increased+=(equipment.elementalDamagePct||0)+(critical?equipment.elementalAttackPct||0:0);
  }
  let more=support.damageMore||1;
  const path=damagePath||[damageType];
  const containsElement=path.some(type=>['fire','cold','lightning'].includes(type));
  if(!ailmentKind&&spellModifiers&&action?.actionMode==='spell')more*=actionSupport.more?.spell||1;
  if(!ailmentKind&&!nativeDot&&action?.actionMode==='melee')more*=actionSupport.more?.melee||1;
  if(!ailmentKind&&(!nativeDot||sourceStats.projectile_damage_modifiers_apply_to_skill_dot>0)&&action?.sourceFlags?.includes('projectile'))more*=actionSupport.projectileMore||1;
  if(containsElement)more*=actionSupport.more?.elemental||1;
  for(const type of path){
    let typeMore=actionSupport.more?.[type]||1;
    if(type==='physical'&&ailmentKind==='bleed')typeMore=(actionSupport.ailmentPhysicalMore||1)*
      (action?.actionMode==='melee'?actionSupport.bleedPhysicalMore||1:1);
    else if(type==='physical'&&ailmentKind==='poison')typeMore=(actionSupport.ailmentPhysicalMore||1)*
      (action?.actionMode==='melee'?actionSupport.poisonPhysicalMore||1:1);
    else if(type==='physical'&&actionSupport.meleePhysicalMore>1&&(nativeDot||action?.actionMode!=='melee'))
      typeMore/=actionSupport.meleePhysicalMore;
    more*=typeMore;
  }
  more*=actionSupport.moreTyped?.[damageType]||1;
  if(actionSupport.brutality&&damageType!=='physical'||actionSupport.voidManip&&['fire','cold','lightning'].includes(damageType))return 0;
  if(['fire','cold','lightning'].includes(damageType))more*=support.elementalDamageMore||1;
  if(hit)more*=actionSupport.hitMore||1;
  if(ailmentKind||nativeDot)more*=(actionSupport.dotMore||1)*(1+(r.allyAura?.dotMorePct||0));
  if(path.includes('cold'))more*=1+(r.allyAura?.coldMorePct||0);
  if(action?.actionMode==='spell'){
    more*=1+(r.allyAura?.spellMorePct||0);
    if(path.includes('lightning'))more*=1+(r.allyAura?.spellLightningMorePct||0);
  }
  if(ailmentKind){
    more*=actionSupport.ailmentMore||1;
    more*=actionSupport[ailmentKind+'More']||1;
    if(ailmentKind==='bleed'&&action?.actionMode==='melee')more*=actionSupport.meleeAilmentMore||1;
  }
  if(unit.hp>=unit.maxHp)more*=actionSupport.fullLifeMore||1;
  if(frenzy)more*=support.feedingFrenzy?.damageMore||1;
  // Ancient Skull whispers: 50% increased damage (and attack speed via
  // allyClock bonus below) while hearing the whispers.
  if(unit.whisperUntil>s.elapsed)increased+=.5;
  // Brinerot Flag Arcane Surge on allies: 10% more spell damage scaled
  // by the surge effect; attack minions gain it as increased damage.
  if(unit.arcaneSurgeUntil>s.elapsed){
    if(action?.actionMode==='spell')more*=1+.1*(unit.arcaneSurgeEffect||1);
    else increased+=.1*(unit.arcaneSurgeEffect||1);
  }
  if(fresh)increased+=support.freshMeat?.adrenalineDamage||0;
  more*=unit.sourceDamageMore||1;
  // B8 family-specific more (Mon'tregul zombies, Iron Mass skeletons),
  // Devourer of Minds charge sharing, Hallowed Monarch stolen mods.
  if(r.minionFamilyMore){
    if(/zombie/.test(unit.family||''))more*=1+(r.minionFamilyMore.zombie||0);
    if(/skeleton/.test(unit.family||''))more*=1+(r.minionFamilyMore.skeleton||0);
  }
  // Chains of Command: Animated Guardian increased damage per
  // Animated Weapon currently alive.
  if(unit.family==='animate-guardian'&&r.chainsGuardianPerWeaponPct)
    increased+=r.chainsGuardianPerWeaponPct
      *s.allies.units.filter(ally=>ally.hp>0
        &&ally.family==='animate-weapon').length;
  // Crest of Desire: socketed summon skill's minions deal double
  // damage with hits.
  if(hit&&r.socketedDoubleDamage)more*=2;
  if(r.minionChargesAsYours&&s.charges?.enabled)
    more*=1+.04*s.charges.stacks.frenzy.length;
  more*=1+.04*allyFrenzyCount(s,unit);
  for(const stolen of unit.stolenMods||[])
    if(stolen.until>s.elapsed)
      more*=1+stolen.mods.length*.05;
  more*=unit.upgradeDamageMore||1;
  const reaper=s.allies.units.find(ally=>ally.family==='summon-reaper');
  if(reaper&&unit.family!=='summon-reaper'){
    more*=Math.max(0,1+(reaper.special?.reaper?.nonReaperMinionDamagePct||0)/100);
  }
  if(unit.family==='summon-carrion-golem'){
    const carrion=unit.special?.carrion;
    const nearby=s.allies.units.filter(ally=>ally.family!=='summon-carrion-golem'&&ally.family!=='summon-reaper').length;
    increased+=Math.min(carrion?.maximumNearbyMinionDamagePct||0,
      nearby*(carrion?.damagePerNearbyNonGolemMinionPct||0))/100;
  }
  if(support.predator?.focusCurrentTarget&&s.enemy?.minionPreyUntil>s.elapsed)more*=support.predator.focusedTargetDamageMore||1;
  more*=actionSupport.areaDamageMore||1;
  if(support.meatShield)more*=support.meatShield.nearbyDamageMore||1;
  if(path.includes('physical'))more*=unit.sourcePhysicalMore??1;
  // War Banner: more melee physical damage for allies in the banner aura.
  if(r.placedBanner?.meleePhysicalMorePct&&path.includes('physical')
    &&action?.actionMode==='melee')
    more*=1+r.placedBanner.meleePhysicalMorePct/100;
  if(unit.conditions?.virulence){
    const stacks=s.allies.virulence;
    const maximum=(unit.conditions.virulence.max||40)+(r.maxVirulenceBonus||0);
    more*=1+Math.min(maximum,stacks)*unit.conditions.virulence.damagePerStack;
  }
  if(unit.special?.ragingSpirit?.addedPhysicalDamage){
    const added=unit.special.ragingSpirit.addedPhysicalDamage;
    more*=1+((added.min||0)+(added.max||0))/2/Math.max(1,unit.sourceBaseDamage??r.triggerBase*.22*unit.damageScale);
  }
  if(!critical)return (1+increased)*more;
  const {chance:critChance,multiplier:critMulti}=minionCriticalStrike(unit,s,r,action);
  return (1+increased)*more*(critical?1+critChance*critMulti:1);
}

function minionCorruptedBloodSupportScale(unit,s,r,action){
  const hitScale=minionSupportDamage(unit,s,r,'physical',true,action,['physical'],true,null,false);
  const dotScale=minionSupportDamage(unit,s,r,'physical',true,action,['physical'],false,null,true);
  return hitScale>0?dotScale/hitScale:0;
}

function minionCriticalStrike(unit,s,r,action){
  const support=r.minionSupport||{},actionSupport=r.minionActionSupport||{};
  const equipment=unit.equipmentSnapshot||{};
  const fresh=s.elapsed<(unit.frenzyUntil||0);
  const critBase=(r.minionBaseCritYours?(r.baseCritChance||r.critChance||.05):(equipment.critChance??(action?.critChancePct??5)/100))+(r.allyAura?.critChance||0)+
    (isHeraldMinion(unit)?r.heraldSkillCritChance||0:0)+
    (fresh?(support.freshMeat?.criticalStrikeChancePctPoints||0):0);
  const guaranteedCrit=unit.actorRules?.guaranteedCrit||unit.special?.ragingSpirit?.guaranteedCrit;
  const mark=curseCritBonus(s,s.enemy);
  const chance=guaranteedCrit?1:Math.max(0,Math.min(1,critBase*
    (1+(unit.sourceCriticalChance||0)+(r.minionCritChancePct||0)+(support.criticalStrikeChancePct||0)
      +(r.allyAura?.critChancePct||0)+(action?.actionMode==='spell'?r.allyAura?.spellCritChancePct||0:0)+(r.minionChargesAsYours&&s.charges?.enabled?s.charges.stacks.power.length*2:0)+
      (equipment.global?.critChancePct||0)+(actionSupport.crit||0))*(actionSupport.critMore||1)+mark.chance));
  const multiplier=(equipment.critMulti??1.3)-1+(unit.actorRules?.criticalStrikeMultiplierBonusPct||0)/100+
    (r.minionCritMulti||0)+(actionSupport.multi||0)+mark.multi+
    (fresh?(support.freshMeat?.criticalStrikeMultiplierPct||0)/100:0);
  const extraTaken=Math.max(0,1-monsterModEffects(s.enemy).critDamageTakenReduced-(r.mapMods?.critExtraTakenReduced||0));
  return {chance,multiplier:multiplier*extraTaken};
}

function minionAilmentChance(action,unit,r,kind,critChance){
  const stats=minionActionSourceStatsAtLevel(action,unit.actorLevel),support=r.minionActionSupport||{};
  let chance=kind==='poison'?support.poisonChance||0:kind==='bleed'?support.bleedChance||0:0;
  if(kind==='bleed'&&unit.special?.reaper)chance+=(unit.special.reaper.bleedChancePct||0)/100;
  if(kind==='ignite')chance+=(support.igniteChance||0)+(r.minionIgniteChance||0)+
    Math.max(stats['base_chance_to_ignite_%']||0,stats['chance_to_freeze_shock_ignite_%']||0)/100;
  if(kind==='poison')chance+=(stats['base_chance_to_poison_on_hit_%']||stats['base_chance_to_poison_%']||
    stats['chance_to_poison_on_hit_%']||0)/100;
  if(kind==='bleed')chance+=(stats['bleed_on_hit_with_attacks_%']||stats['base_chance_to_bleed_%']||0)/100;
  const withCrit=kind==='ignite'?1-(1-Math.min(1,Math.max(0,chance)))*(1-critChance):chance;
  return Math.min(1,Math.max(0,withCrit));
}

function applyMinionActionAilments(s,r,unit,action,parts){
  const enemy=s.enemy,actionSupport=r.minionActionSupport||{};
  if(!enemy)return;
  const phys=Math.max(0,parts.physical||0),fire=Math.max(0,parts.fire||0);
  const chaos=Math.max(0,parts.chaos||0);
  const sourceStats=minionActionSourceStatsAtLevel(action,unit.actorLevel);
  const {chance:critChance}=minionCriticalStrike(unit,s,r,action);
  const durationScale=actionSupport.ailmentDuration||1;
  // Batch 4 de-squaring: `parts` already carry the minion increased/more
  // pools (ailmentParts in executeMinionAction). Only the ailment-specific
  // delta applies on top — ailment increased joins the same pool, ailment
  // more multiplies — via the ratio against the generic scale. Player
  // ailment pools (poisonPct/dotPct/DoT multipliers/...) never apply to
  // minion ailments; minionDotMultiplier is the minion-scoped channel.
  const ailmentDelta=(type,kind)=>{
    const generic=minionSupportDamage(unit,s,r,type,false,action,[type],false);
    return generic>0
      ?minionSupportDamage(unit,s,r,type,false,action,[type],false,kind)/generic:0;
  };
  // Ailments inflicted by a critical strike deal 50% more damage (fixed
  // 1.5x, same base as the player's baseCritScale; the minion's crit
  // multiplier does not scale ailments). Poison/bleed chances roll
  // independently of crit, so the expected factor is 1+0.5*critChance.
  // Critical Strike Affliction adds DoT multiplier points on crit
  // ailments. Cruelty is a player buff ("Minions cannot gain
  // Cruelty"), so it never scales minion ailments here.
  const critDotShare=(actionSupport.criticalAilmentDotMultiplier||0)/(1+(r.minionDotMultiplier||0));
  const critAilmentExpected=1+critChance*(.5+critDotShare);
  const add=(kind,rate,chance,duration,extra={})=>{
    if(rate<=0||chance<=0||randomDraw(s)>=chance)return;
    enemy.ailments||=[];
    const ailment={kind,rate,
      remaining:duration*durationScale,sourceActionId:action.id,sourceUnitId:unit.id,...extra};
    enemy.ailments.push(ailment);
    return ailment;
  };
  const poisonChance=actionSupport.brutality?0:minionAilmentChance(action,unit,r,'poison',critChance);
  if(poisonChance&&phys+chaos>0){
    const rate=.3*(phys*ailmentDelta('physical','poison')
      +chaos*ailmentDelta('chaos','poison'))
      *critAilmentExpected*(1+(r.minionDotMultiplier||0));
    add('poison',rate,poisonChance,2);
  }
  const attack=['melee','ranged','weapon'].includes(action.actionMode);
  const bleedChance=attack?minionAilmentChance(action,unit,r,'bleed',critChance):0;
  if(bleedChance&&phys>0){
    const sourceBleedMore=Math.max(0,1+(sourceStats['active_skill_bleeding_damage_+%_final']||0)/100);
    const rate=.7*phys*ailmentDelta('physical','bleed')*sourceBleedMore
      *critAilmentExpected*(1+(r.minionDotMultiplier||0));
    add('bleed',rate,bleedChance,5);
  }
  const igniteChance=actionSupport.elementalFocus?0:minionAilmentChance(action,unit,r,'ignite',critChance);
  if(igniteChance&&fire>0){
    // Crits always ignite, so given an ignite landed the chance the hit
    // crit is critChance/igniteChance; those ignites deal the fixed 1.5x.
    // (The old factor used the crit-multiplier excess minus 1, which made
    // ignites weaker the more the minion crit.)
    const conditionalCrit=1+(.5+critDotShare)*Math.min(1,critChance/igniteChance);
    const fireRate=.9*fire*ailmentDelta('fire','ignite');
    const alreadyIgnited=enemy.ailments?.some(ailment=>ailment.kind==='ignite'&&ailment.rate>0&&ailment.remaining>0);
    const ignite=add('ignite',fireRate*conditionalCrit*(1+(r.minionDotMultiplier||0)),igniteChance,4,
      actionSupport.combustionFireResist?{combustionFireResist:actionSupport.combustionFireResist}:{});
    if(ignite)recoverLifeOnIgnite(s,r,alreadyIgnited);
  }
  const elementalChance=(action.ailmentChancePct||0)/100+critChance;
  if(!actionSupport.elementalFocus){
    if((parts.cold||0)>0){
      enemy.chill=Math.max(enemy.chill||0,
        monsterAilmentMagnitude(enemy,'chill',.1,actionSupport.chillEffectPct||0,.3));
      enemy.chillTime=Math.max(enemy.chillTime||0,2*(1+(actionSupport.chill?.durationPct||0)));
    }
    const freezeChance=Math.min(1,elementalChance+(sourceStats['base_chance_to_freeze_%']||0)/100);
    const shockChance=Math.min(1,elementalChance+(sourceStats['base_chance_to_shock_%']||0)/100
      +(actionSupport.shockChance||0));
    if((parts.cold||0)>0&&freezeChance&&randomDraw(s)<freezeChance){
      applyMonsterFreeze(enemy,2);
    }
    if((parts.lightning||0)>0&&shockChance&&randomDraw(s)<shockChance){
      // Overcharge: shock as though dealing shockEffectMore times the
      // damage, capped at the 50% shock ceiling.
      enemy.shock=monsterShockMagnitude(enemy,.1,0,.5,actionSupport.shockEffectMore||1);
      enemy.shockTime=Math.max(enemy.shockTime||0,2*(1+(actionSupport.shockDurationPct||0)));
      s.recent.shockEnemy=s.elapsed;
    }
  }
}

function minionActionDamagePackets(unit,action,r,base,actionMultiplier){
  const damageParts=minionActionDamageParts(unit,action);
  const original=Object.fromEntries(Object.entries(damageParts).map(([type,share])=>[type,share*base*actionMultiplier]));
  // Added flat damage is authored at player-hit scale; minion base
  // damage sits on the actor-table scale (sourceBaseDamage versus the
  // triggerBase reference). Scaling flat channels by that ratio keeps
  // e.g. Added Cold a share of the minion hit instead of 50x it.
  const flatScale=unit.flatDamageScale
    ??Math.max(.01,Math.min(1,(unit.sourceBaseDamage||base)/Math.max(1,r.triggerBase||1)));
  if(unit.kind!=='golem'){
    const addedPhysicalMin=r.minionAddedPhysicalDamageMin||0;
    const addedPhysicalMax=r.minionAddedPhysicalDamageMax||0;
    original.physical=(original.physical||0)+(addedPhysicalMin+addedPhysicalMax)/2*actionMultiplier*flatScale;
  }
  const actionSupport=r.minionActionSupport||{};
  const amount=range=>(Math.max(0,range?.min||0)+Math.max(0,range?.max||0))/2*actionMultiplier*flatScale;
  // B8 added flat damage (Clayshaper golems, Soulwrest, Sidhebreath).
  if(r.minionAddedFlat){
    for(const family of ['all',unit.kind==='golem'?'golem':null]){
      if(!family)continue;
      for(const [type,range] of Object.entries(r.minionAddedFlat[family]||{}))
        original[type]=(original[type]||0)+(range[0]+range[1])/2*actionMultiplier*flatScale;
    }
  }
  // Aura added damage allies receive (Anger fire, Wrath attack
  // lightning), already scaled by aura effect and ally coverage.
  const allyAura=r.allyAura||{};
  original.fire=(original.fire||0)+((allyAura.fireMin||0)+(allyAura.fireMax||0))/2*actionMultiplier;
  if(action.actionMode!=='spell')
    original.lightning=(original.lightning||0)
      +((allyAura.attackLightningMin||0)+(allyAura.attackLightningMax||0))/2*actionMultiplier;
  original.cold=(original.cold||0)+amount(actionSupport.addedCold);
  original.lightning=(original.lightning||0)+amount(actionSupport.addedLightning);
  original.chaos=(original.chaos||0)+amount(actionSupport.addedChaos);
  const conversions=[];
  if(r.skeletonPhysToChaosPct&&/skeleton/.test(unit.family||''))
    conversions.push({from:'physical',to:'chaos',amount:r.skeletonPhysToChaosPct});
  if(actionSupport.physicalToLightning)conversions.push({from:'physical',to:'lightning',amount:actionSupport.physicalToLightning});
  if(actionSupport.coldToFire)conversions.push({from:'cold',to:'fire',amount:actionSupport.coldToFire});
  // B7 minion conversion (Triad Grip socket colours, folded into
  // minionConvertPhysicalTo<Type> by unique-conversion-ailments.mjs).
  for(const to of ['fire','cold','lightning','chaos']){
    const amount=r['minionConvertPhysicalTo'+to[0].toUpperCase()+to.slice(1)]||0;
    if(amount>0)conversions.push({from:'physical',to,amount:Math.min(1,amount)});
  }
  const divineSentinelAura=divineSentinelAuraById.get(unit.divineSentinelAura)||{};
  const gained=[];
  const fireGain=(actionSupport.physicalToFire||0)+(divineSentinelAura.physicalDamageGainAsFire||0)+(r.minionExtraPhysFirePct||0);
  const lightningGain=divineSentinelAura.physicalDamageGainAsLightning||0;
  if(fireGain)gained.push({from:'physical',to:'fire',amount:fireGain});
  if(allyAura.extraPhysCold)gained.push({from:'physical',to:'cold',amount:allyAura.extraPhysCold});
  if(lightningGain)gained.push({from:'physical',to:'lightning',amount:lightningGain});
  // B7 minion gain-as-extra (Grip of the Council, The Broken Elegy,
  // Vis Mortis elemental-as-chaos).
  for(const to of ['fire','cold','lightning','chaos']){
    const amount=r['minionExtraPhysicalAs'+to[0].toUpperCase()+to.slice(1)]||0;
    if(amount>0)gained.push({from:'physical',to,amount});
  }
  if(r.minionExtraElementalAsChaos>0)
    for(const from of ['fire','cold','lightning'])
      gained.push({from,to:'chaos',amount:r.minionExtraElementalAsChaos});
  // B8 Avatar of Fire for skeletons/zombies: 50% of physical, cold and
  // lightning converted to fire, no non-fire damage dealt.
  const avatar=(r.skeletonAvatarOfFire&&/skeleton/.test(unit.family||''))
    ||(r.zombieAvatarOfFire&&/zombie/.test(unit.family||''));
  if(avatar)for(const from of ['physical','cold','lightning'])
    conversions.push({from,to:'fire',amount:.5});
  const resolved=resolveConversions({parts:original,conversions,gained});
  if(avatar)resolved.packets=resolved.packets.filter(packet=>packet.path.at(-1)==='fire');
  const packets=resolved.packets.filter(packet=>!(actionSupport.brutality&&packet.path.at(-1)!=='physical')&&
    !(actionSupport.voidManip&&['fire','cold','lightning'].includes(packet.path.at(-1)))&&
    // Sidhebreath: minions deal no non-cold damage (generic Non-<Type>).
    !MINION_DAMAGE_TYPES.some(type=>type!==packet.path.at(-1)
      &&r['minionDealNoNon'+type[0].toUpperCase()+type.slice(1)]));
  const filteredParts=Object.fromEntries(MINION_DAMAGE_TYPES.map(type=>[type,
    packets.filter(packet=>packet.path.at(-1)===type).reduce((sum,packet)=>sum+packet.amount,0)]));
  return {packets,damageParts:filteredParts};
}

function applyMinionGolemBuffs(s,r){
  const golems=s.allies.units.filter(unit=>unit.kind==='golem'&&unit.hp>0);
  r.golemBuffSourceIds=golems.map(unit=>unit.id);
  const seen=new Set(),merged={};
  for(const golem of golems){if(seen.has(golem.family)||!golem.special?.golemBuffs)continue;seen.add(golem.family);
    for(const [key,value] of Object.entries(golem.special.golemBuffs))merged[key]=(merged[key]||0)+value;}
  if(!Object.keys(merged).length)return null;
  const effect=1+(r.golemBuffEffectPct||0);
  return Object.fromEntries(Object.entries(merged).map(([key,value])=>[key,value*effect]));
}

export function applyMinionGolemBuffsToStats(s,r){
  const rawBuff=applyMinionGolemBuffs(s,r);if(!rawBuff)return;
  // Ichimonji: buffs on you (golem buffs are not aura buffs, so the
  // allies'-aura line does not block them) scale with buff effect.
  const buffScale=1+(r.buffEffectOnYouPct||0);
  const buff=Object.fromEntries(Object.entries(rawBuff)
    .map(([key,value])=>[key,value*buffScale]));
  r.chaosResistance=(r.chaosResistance||0)+(buff.chaosResistancePct||0)/100;
  r.damagePct=(r.damagePct||0)+(buff.damagePct||0)/100;
  r.dotPct=(r.dotPct||0)+(buff.damageOverTimeMultiplier||0)/100;
  r.critChancePct=(r.critChancePct||0)+(buff.criticalStrikeChancePct||0)/100;
  r.accuracy=(r.accuracy||0)+(buff.accuracy||0);
  r.areaPct=(r.areaPct||0)+(buff.areaOfEffectPct||0)/100;
  r.attackSpeed=(r.attackSpeed||0)+(buff.attackAndCastSpeedPct||0)/100;
  r.castSpeed=(r.castSpeed||0)+(buff.attackAndCastSpeedPct||0)/100;
  r.manaRegen=(r.manaRegen||0)+(buff.manaRegenerationPerMinute||0)/60;
  r.regen=(r.regen||0)+(buff.lifeRegenerationPerMinute||0)/60;
  const defence=(buff.defencesPct||0)/100;
  r.armorPct=(r.armorPct||0)+defence;
  r.evasionRatingPct=(r.evasionRatingPct||0)+defence;
  r.energyShieldPct=(r.energyShieldPct||0)+defence;
  const carrionGolem=s.allies.units.find(unit=>unit.family==='summon-carrion-golem'&&unit.kind==='golem'&&unit.hp>0);
  const carrionBuff=carrionGolem?.special?.golemBuffs;
  const effect=1+(r.golemBuffEffectPct||0);
  r.minionAddedPhysicalDamageMin=(carrionBuff?.addedPhysicalDamageMin||0)*effect;
  r.minionAddedPhysicalDamageMax=(carrionBuff?.addedPhysicalDamageMax||0)*effect;
}

export function applyHolyRelicBuffsToStats(s,r){
  const relic=s.allies.units.find(unit=>unit.family==='summon-holy-relic');
  const buff=relic?.special?.holyRelic,active=Boolean(buff&&s.allies.holyRelicBoonUntil>s.elapsed);
  r.holyRelicBoonActive=active;
  if(active)r.regen=(r.regen||0)+(buff.playerLifeRegenerationPerMinute||0)*(buff.skillBuffEffectMultiplier||1)/60
    *(1+(r.buffEffectOnYouPct||0));
}

export function minionDamageTakenShare(s){
  const golem=s.allies.units.find(unit=>unit.family.startsWith('summon-')&&unit.kind==='golem'&&unit.hp>0);
  return Math.max(0,Math.min(1,(golem?.special?.damageTakenSharePct||0)/100));
}

function minionActionForNextHit(unit,now){
  const allActions=unit.actionRules||[];
  const actions=allActions.filter(action=>action.trigger==='actor-ai'&&action.actionMode!=='none');
  if(!actions.length){
    if(allActions.length)return null;
    return minionAction(unit,unit.primaryAction)||
      {actionMode:unit.attackMode,damageParts:unit.damageParts,damageEffectiveness:1};
  }
  const start=(Number.isSafeInteger(unit.actionCycleIndex)?unit.actionCycleIndex:0)%actions.length;
  for(let offset=0;offset<actions.length;offset++){
    const index=(start+offset)%actions.length,action=actions[index];
    if((unit.actionReadyAt?.[action.id]||0)>now)continue;
    unit.actionCycleIndex=(index+1)%actions.length;
    return action;
  }
  return null;
}

function minionActionDamageParts(unit,action){
  const damageTypes=(action.damageTypes||[]).filter(type=>MINION_DAMAGE_TYPES.includes(type));
  if(action.choosesDifferentElementNextUse&&damageTypes.length>1){
    const index=(Number.isSafeInteger(unit.actionElementIndex)?unit.actionElementIndex:0)%damageTypes.length;
    unit.actionElementIndex=(index+1)%damageTypes.length;
    return Object.fromEntries(MINION_DAMAGE_TYPES.map(type=>[type,type===damageTypes[index]?1:0]));
  }
  if(unit.equipmentSnapshot&&action.actionMode!=='spell'){
    const parts={...unit.damageParts};
    for(const [type,percent] of Object.entries(action.damageConversion?.physical||{})){
      const converted=(unit.damageParts.physical||0)*percent/100;
      parts.physical=Math.max(0,(parts.physical||0)-converted);
      parts[type]=(parts[type]||0)+converted;
    }
    return parts;
  }
  if(action.damageParts)return action.damageParts;
  if(!damageTypes.length)return unit.damageParts;
  const share=1/damageTypes.length;
  return Object.fromEntries(MINION_DAMAGE_TYPES.map(type=>[type,damageTypes.includes(type)?share:0]));
}

// Shared minion hit chance: live action settlement and the panel
// estimate read the same accuracy formula (resident ally-aura accuracy
// included on both surfaces).
export function minionHitChance(s,r,unit,action){
  const attack=['melee','ranged','weapon'].includes(action.actionMode);
  if(!attack||action.alwaysHits||unit.equipmentSnapshot?.global?.hitsCantBeEvaded)return 1;
  const accuracy=unit.accuracy>0?unit.accuracy:3.4;
  const equipment=unit.equipmentSnapshot;
  const localAccuracy=(equipment?(equipment.accuracy+(equipment.global?.accuracy||0)):0)
    +(unit.kind==='totem'?0:(r.minionAccuracyFlat||0)+(r.allyAura?.accuracy||0));
  const localAccuracyScaled=localAccuracy/
    Math.max(100,100+(unit.actorLevel||s.level)*2);
  return Math.max(.05,Math.min(1,.9*(accuracy/3.4+localAccuracyScaled)
    *(1+(r.minionAccuracyPct||0)+(r.placedBanner?.accuracyPct||0))));
}
// Shared minion action-speed pool: live army and panel estimate sum
// the same increased-speed channels. Conditional windows (onslaught,
// fresh meat, feeding frenzy, recent summon, whisper, arcane surge,
// reaper buff) are passed in by live combat; the panel passes them
// off, resident channels (ally aura, golem, support, virulence,
// frenzy charges) count on both.
export function minionSpeedFactor(s,r,unit,{actionSupport={},support={},
  virulence=0,windows={}}={}){
  const caster=unit.attackMode==='spell';
  const supportModeSpeed=(actionSupport.repeatKind
    ?actionSupport.repeatKind===unit.attackMode
    :(caster||unit.attackMode==='melee'))?actionSupport.speed:1;
  return (1+(caster?r.minionCastSpeed||0:r.minionAttackSpeed||0)
    +(windows.onslaught||0)
    +(caster?r.allyAura?.castSpeed||0:r.allyAura?.attackSpeed||0)
    +(unit.kind==='golem'?(r.golemAttackCastSpeedPct||0):0)
    +(caster?actionSupport.castSpeed||0:actionSupport.attackSpeed||0)
    +(windows.recentSummon?r.minionRecentAttackCastSpeedPct||0:0)
    +(caster?support.castSpeed||0:support.attackSpeed||0)
    +(windows.freshMeat||0)+(windows.feedingFrenzy||0)
    +(unit.conditions?.virulence
      ?virulence*(unit.conditions.virulence.attackSpeedPerStack||0):0)
    +(windows.reaperBuff||0)+(windows.whisper||0)+(windows.arcaneSurge||0)
    +allyFrenzyCount(s,unit)*.04)
    *(1+(unit.sourceAttackSpeed||0))*(supportModeSpeed||1);
}

function executeMinionAction(s,r,record,unit,action,support,repeatMultiplier=1){
  r=withSpectreActionSupport(s,r,action);
  const lifeScaledDamage=action?.lifeScaledDamage;
  const lifeScaledFraction=lifeScaledDamage&&Object.values(lifeScaledDamage).reduce((sum,value)=>sum+value,0);
  if(!s.enemy||!action||action.actionMode==='none'&&!(lifeScaledFraction>0)||unit.damageScale<=0&&!(lifeScaledFraction>0))return false;
  // This is an actual use even when its hit deals no damage or it only
  // applies a DoT. Incoming hits also update lastHitAt, so it cannot
  // identify the unit's own attack animation.
  unit.lastAttackAt=s.elapsed;
  const e=s.enemy;
  if(unit.family==='summon-holy-relic'&&action.id==='RelicTriggeredNova'&&
      unit.special?.holyRelic?.playerLifeRegenerationPerMinute>0){
    const duration=(MINION_ACTION_DATA.RelicTriggeredNova?.constantStats?.base_skill_effect_duration||4000)/1000;
    s.allies.holyRelicBoonUntil=Math.max(s.allies.holyRelicBoonUntil,s.elapsed+duration);
  }
  const dots=minionActionDotPayloads(unit,action,r);
  for(const dot of dots){
    if(r.minionDealNoNonCold&&dot.damageType!=='cold')continue;
    const rate=dot.rate*(unit.family?.startsWith('herald-of-')?1+(r.heraldMinionDamageMorePct||0):1)*(r.minionActionSupport?.damage??1)*
      minionSupportDamage(unit,s,r,dot.damageType,false,action,[dot.damageType],false,null,true);
    if(rate<=0)continue;
    const alreadyIgnited=dot.kind==='ignite'&&e.ailments?.some(ailment=>ailment.kind==='ignite'&&ailment.rate>0&&ailment.remaining>0);
    e.ailments??=[];
    e.ailments.push({kind:dot.kind,rate,remaining:dot.duration,
      damageType:dot.damageType,sourceActionId:dot.sourceActionId,sourceUnitId:unit.id,repeatPolicy:dot.repeatPolicy});
    if(dot.kind==='ignite')recoverLifeOnIgnite(s,r,alreadyIgnited);
  }
  if(action.skipDirectHit||dots.some(dot=>dot.skipDirectHit)){
    allyEvent(s,unit,'hit',0,action.id);
    return true;
  }
  const spell=action.actionMode==='spell';
  const equipment=unit.equipmentSnapshot;
  const attack=['melee','ranged','weapon'].includes(action.actionMode);
  const hitChance=minionHitChance(s,r,unit,action);
  const base=lifeScaledFraction>0?unit.maxHp*lifeScaledFraction:
    equipment?equipment.damage:(unit.sourceBaseDamage??r.triggerBase*.22*unit.damageScale);
  const actionMultiplier=minionActionMultiplier(action)*repeatMultiplier*(r.minionActionSupport?.damage??1);
  const virulenceDamage=(unit.conditions?.virulence?.addedPhysicalPerStack||0)*s.allies.virulence*(unit.flatDamageScale??1);
  const {packets,damageParts}=minionActionDamagePackets(unit,action,r,base+virulenceDamage,actionMultiplier);
  const rawParts={physical:0,fire:0,cold:0,lightning:0,chaos:0};
  const ailmentParts={physical:0,fire:0,cold:0,lightning:0,chaos:0};
  for(const packet of packets){
    const type=packet.path.at(-1);
    rawParts[type]+=packet.amount*hitChance*minionSupportDamage(unit,s,r,type,true,action,packet.path);
    ailmentParts[type]+=packet.amount*hitChance*minionSupportDamage(unit,s,r,type,false,action,packet.path,false);
  }
  const phantasm=support.phantasm;
  const activePhantasms=phantasm&&(phantasm.physicalDamageMinPerActive||phantasm.physicalDamageMaxPerActive)
    ?s.allies.units.filter(ally=>ally.family==='support-phantasm').length:0;
  if(activePhantasms&&unit.family!=='support-phantasm'&&spell){
    const added=(phantasm.physicalDamageMinPerActive+phantasm.physicalDamageMaxPerActive)/2*
      activePhantasms*minionSupportDamage(unit,s,r,'physical',true,action,['physical'])*actionMultiplier*hitChance;
    rawParts.physical=(rawParts.physical||0)+added;
  }
  // PoB exposes this as an average bonus to each minion hit. Apply it to
  // direct damage only; ailments retain their independently calculated rate.
  const minionDoubleDamage=Math.min(1,Math.max(0,(r.minionDoubleDamageChance||0)+(unit.sourceDoubleDamage||0)
    +(unit.hp>=unit.maxHp?r.minionDoubleDamageFullLifeChance||0:0)));
  if(minionDoubleDamage>0){
    for(const type of MINION_DAMAGE_TYPES)rawParts[type]*=1+minionDoubleDamage;
  }
  if(unit.family?.startsWith('herald-of-')&&r.heraldMinionDamageMorePct)
    for(const type of Object.keys(rawParts))rawParts[type]*=1+r.heraldMinionDamageMorePct;
  // Ancient Skull: minions hear the whispers for 5 seconds after they
  // deal a Critical Strike (rolled at the minion crit chance).
  if(r.minionWhispersOnCrit&&unit.kind!=='totem'&&
      randomDraw(s)<minionCriticalStrike(unit,s,r,action).chance){
    unit.whisperUntil=s.elapsed+5;unit.travel=0;
  }
  const amountBeforeMitigation=Object.values(rawParts).reduce((sum,value)=>sum+value,0);
  const corruptedBlood=minionActionCorruptedBloodPayload(unit,action,r,amountBeforeMitigation/hitChance);
  const corruptedBloodHit=corruptedBlood&&(spell||hitChance>=1||randomDraw(s)<hitChance);
  const lb=linkBuffs(s,r);
  if(lb.allyAddedFireFromLifePct>0){
    rawParts.fire=(rawParts.fire||0)+unit.maxHp*lb.allyAddedFireFromLifePct/100*hitChance*
      minionSupportDamage(unit,s,r,'fire',true,action,['fire']);
  }
  // Unholy Might (Command of the Pit, Ghastly Eye): 100% of physical
  // damage converted to chaos while the buff is up.
  if(unit.unholyMightUntil>s.elapsed&&rawParts.physical>0){
    rawParts.chaos=(rawParts.chaos||0)+rawParts.physical;
    rawParts.physical=0;
  }
  // Sidhebreath: minions deal no Non-Cold Damage (after conversion).
  if(r.minionDealNoNonCold){
    for(const type of MINION_DAMAGE_TYPES){
      if(type!=='cold'){rawParts[type]=0;ailmentParts[type]=0;}
    }
  }
  const amountBeforeMitigation2=Object.values(rawParts).reduce((sum,value)=>sum+value,0);
  let outgoingStats=minionOutgoingStats(s,
    r.unnervedOnCurse?{...r,skillTags:spell?['法术']:[]}:r,unit);
  {
    const actionSupport=r.minionActionSupport||{};
    const maimTaken=e.maimUntil>s.elapsed?actionSupport.maimPhysicalTakenPct||0:0;
    if(actionSupport.bonechill?.hits||maimTaken)
      outgoingStats={...outgoingStats,
        ...(actionSupport.bonechill?.hits?{bitterFrost:1}:{}),
        ...(maimTaken?{enemyPhysicalDamageTakenPct:
          (outgoingStats.enemyPhysicalDamageTakenPct||0)+maimTaken,
          enemyPhysicalDamageTakenMaxPct:
          (outgoingStats.enemyPhysicalDamageTakenMaxPct||outgoingStats.enemyPhysicalDamageTakenPct||0)+maimTaken}:{})};
  }
  if(r.minionIgnoreResWithEs&&(unit.energyShield||0)>0)
    outgoingStats={...outgoingStats,ignoreFireResistance:1,ignoreColdResistance:1,ignoreLightningResistance:1};
  // Perquil's Toe: nearby allies' damage with hits is Lucky — the hit
  // damage roll (the game's .9-1.1 roll) is rolled twice, higher taken.
  const luckyRoll=r.allyHitLucky
    ?Math.max(.9+randomDraw(s)*.2,.9+randomDraw(s)*.2):1;
  let amount=Math.min(e.hp,outgoing(s,e,amountBeforeMitigation2*luckyRoll,
    Object.fromEntries(Object.entries(rawParts).map(([type,value])=>[type,amountBeforeMitigation2?value/amountBeforeMitigation2:0])),undefined,
    outgoingStats));
  if(/skeleton/.test(unit.family||'')&&r.skeletonDamageTakenPct)
    amount=Math.min(e.hp,amount*(1+r.skeletonDamageTakenPct));
  // Speaker's Wreath: minion hits can only kill ignited enemies.
  if(r.minionOnlyKillIgnited&&amount>=e.hp
    &&!e.ailments?.some(a=>a.kind==='ignite'&&a.remaining>0))
    amount=Math.max(0,e.hp-1);
  if(!(amount>0)){
    if(corruptedBloodHit){
      const rate=corruptedBlood.rate*minionCorruptedBloodSupportScale(unit,s,r,action);
      if(rate>0)applyMinionCorruptedBlood(e,{...corruptedBlood,rate},unit.id);
    }
    return false;
  }
  e.hp=Math.max(0,e.hp-amount);
  const allyCulling=Math.max(support.culling||0,r.minionCullingStrike||0);
  if(!monsterCullingImmune(e)&&allyCulling>0&&e.hp>0&&e.hp<=e.maxHp*allyCulling)e.hp=0;
  record(e,'direct',amount,unit.id);
  if(unit.kind==='totem'&&((r.totemLeechPct||0)+(r.totemDamageLeechPct||0))>0)
    s.playerHp=Math.min(r.maxHp,s.playerHp+amount*((r.totemLeechPct||0)+(r.totemDamageLeechPct||0)));
  // Replica Bones of Ullr: refresh duration on hitting rare/unique.
  if((e.rarity==='rare'||e.isBoss)&&unit.ttl!==null&&unit.duration){
    const chance=/phantasm/.test(unit.family||'')?r.phantasmRefreshChance
      :/raging-spirit/.test(unit.family||'')?r.srsRefreshChance:0;
    if(chance&&randomDraw(s)<chance)unit.ttl=unit.duration;
  }
  s.allies.damage+=amount;s.allies.hits++;unit.lastHitAt=s.elapsed;allyEvent(s,unit,'hit',amount,action.id);
  if(lb.intuitiveTrigger)s.linkIntuitivePending=1;
  if(lb.allyLeechRatePctPerMinute>0){
    const leechRate=(r.lifeLeech||0)+(r.physicalLifeLeech||0);
    if(leechRate>0)unit.hp=Math.min(unit.maxHp,unit.hp+Math.min(amount*leechRate,unit.maxHp*lb.allyLeechRatePctPerMinute/6000));
  }
  if(corruptedBloodHit){
    const rate=corruptedBlood.rate*minionCorruptedBloodSupportScale(unit,s,r,action);
    if(rate>0)applyMinionCorruptedBlood(e,{...corruptedBlood,rate},unit.id);
  }
  applyMinionActionAilments(s,r,unit,action,ailmentParts);
  onMinionSkillHit(s,r,support,{isAttack:attack,amount,
    sourceUnitId:unit.id,action,damageParts:ailmentParts,equipmentOnly:true});
  if(support.feedingFrenzy?.chanceOnHit&&randomDraw(s)<support.feedingFrenzy.chanceOnHit){
    for(const ally of s.allies.units)ally.feedingFrenzyUntil=s.elapsed+support.feedingFrenzy.durationMs/1000;
  }
  if(!unit.conditions?.cannotTaunt&&support.meatShield?.tauntChance&&randomDraw(s)<support.meatShield.tauntChance)applyTaunt(e,{kind:'minion',id:unit.id},s.elapsed);
  // Redblade Band: socketed golem skills taunt on hit (golem units only).
  if(!unit.conditions?.cannotTaunt&&unit.kind==='golem'&&r.golemTauntChance>0&&randomDraw(s)<r.golemTauntChance)applyTaunt(e,{kind:'minion',id:unit.id},s.elapsed);
  if(r.zombieTauntChance&&/zombie/.test(unit.family||'')&&!unit.conditions?.cannotTaunt
    &&randomDraw(s)<r.zombieTauntChance)applyTaunt(e,{kind:'minion',id:unit.id},s.elapsed);
  if(r.skeletonWitherChance&&/skeleton/.test(unit.family||''))
    applyMinionWither(e,r.skeletonWitherChance,()=>randomDraw(s),r.skeletonWitherDuration||2);
  if(r.minionUnholyMightOnSpellHitChance&&spell
    &&randomDraw(s)<r.minionUnholyMightOnSpellHitChance)
    unit.unholyMightUntil=s.elapsed+4;
  const actionSupport=r.minionActionSupport||{};
  const impaleChance=Math.max(r.minionImpaleChance||0,attack?actionSupport.impaleChance||0:0);
  if(impaleChance&&amountBeforeMitigation2>0){
    const stored=impaleHit(s,amountBeforeMitigation2,
      actionSupport.impaleEffect?{...r,impaleEffect:(r.impaleEffect||0)+actionSupport.impaleEffect}:r,
      ()=>randomDraw(s),
      {chance:impaleChance,physicalShare:Math.max(0,rawParts.physical||0)/amountBeforeMitigation2});
    if(stored>0&&e.hp>0){
      const impaleDamage=Math.min(e.hp,outgoing(s,e,stored,{physical:1},undefined,outgoingStats));
      e.hp-=impaleDamage;record(e,'direct',impaleDamage,unit.id);
      s.allies.damage+=impaleDamage;
    }
  }
  if(actionSupport.maimChance&&randomDraw(s)<Math.min(1,actionSupport.maimChance))
    e.maimUntil=s.elapsed+4;
  if(actionSupport.blindChance&&randomDraw(s)<Math.min(1,actionSupport.blindChance)){
    e.blindUntil=s.elapsed+4*(1+(actionSupport.blindDurationPct||0));
    e.blindEvasionReduction=Math.min(1,.2*(1+(actionSupport.blindEffectPct||0)));
  }
  if(actionSupport.witherChance)
    applyMinionWither(e,actionSupport.witherChance,()=>randomDraw(s),
      (actionSupport.witherDurationMs||2000)/1000);
  // Behead: killing a rare steals one of its modifiers (the real
  // monster mod, settled through the stolenMods channel); hitting
  // rare/unique can refresh the stolen modifier's duration.
  if(actionSupport.beheadStolenDurationMs){
    if(e.hp<=0&&e.rarity==='rare'&&e.monsterMods?.length)
      unit.stolenMods=[{until:s.elapsed+actionSupport.beheadStolenDurationMs/1000,
        mods:[e.monsterMods[Math.floor(randomDraw(s)*e.monsterMods.length)]]}];
    else if((e.rarity==='rare'||e.isBoss)&&unit.stolenMods?.length
      &&actionSupport.beheadRefreshChance&&randomDraw(s)<actionSupport.beheadRefreshChance)
      for(const stolen of unit.stolenMods)
        stolen.until=s.elapsed+actionSupport.beheadStolenDurationMs/1000;
  }
  if(r.minionLeechPct)unit.hp=Math.min(unit.maxHp,unit.hp+amount*r.minionLeechPct*minionRecoveryFactor(r));
  if(r.critMultiIfHeraldCritPct&&isHeraldMinion(unit)
    &&randomDraw(s)<minionCriticalStrike(unit,s,r,action).chance)
    s.recent.heraldCrit=s.elapsed;
  if((e.isBoss||e.rarity==='rare'||e.rarity==='unique')&&support.phantasm?.rareUniqueHitChance>0&&
      randomDraw(s)<support.phantasm.rareUniqueHitChance)spawnPhantasm(s,r,{minionSupport:support});
  const elemental=Object.entries(damageParts).filter(([type])=>['fire','cold','lightning'].includes(type));
  if(elemental.length&&support.exposureOnHitChance>0&&randomDraw(s)<support.exposureOnHitChance){
    e.minionExposedUntil=s.elapsed+4;
    e.minionExposureType=elemental.sort((a,b)=>b[1]-a[1])[0][0];
  }
  if(!e.hp){e.allyKill=true;if(unit.kind!=='totem')minionKillUnholyMight(s,r);}
  return true;
}

function noteMinionDeath(s,r,unit){
  s.recent.minionDeath=s.elapsed;
  // Siegebreaker / Replica: minions spread Caustic/Burning Ground on
  // death dealing 20% of their maximum Life per second (4s ground).
  if(unit.kind!=='totem'&&!unit.conditions?.invulnerable){
    const grounds=[];
    if(r.minionDeathCausticGroundPct)
      grounds.push(['chaos',r.minionDeathCausticGroundPct]);
    if(r.minionDeathBurningGroundPct)
      grounds.push(['fire',r.minionDeathBurningGroundPct]);
    for(const [type,pct] of grounds){
      const rate=unit.maxHp*pct
        *minionSupportDamage(unit,s,r,type,false,null,[type],false,null,false);
      if(rate>0)(s.allies.deathGrounds??=[]).push(
        {type,rate,until:s.elapsed+4,sourceUnitId:unit.id});
    }
  }
  // Shackles of the Wretched worn by the Animate Guardian (equipment
  // snapshot global): on death grant Frenzy Charges to allies within
  // 5 metres -- the player and other allies in this model.
  const deathFrenzy=unit.equipmentSnapshot?.global?.frenzyToAlliesOnDeath||0;
  if(deathFrenzy>0){
    grantAllyFrenzyCharges(s,deathFrenzy,{excludeId:unit.id});
    if(s.playerHp>0&&s.charges?.enabled)
      for(let i=0;i<Math.round(deathFrenzy);i++)
        grantSkillCharge(s.charges,'frenzy',()=>randomDraw(s));
  }
  // Heartbound Loop: minion death deals physical damage to you.
  if(r.minionDeathSelfDamage>0&&s.playerHp>0){
    const amount=r.minionDeathSelfDamage*(1-Math.min(.9,r.reduction||0));
    s.playerHp=Math.max(0,s.playerHp-amount);
    s.lastWound={amount,warded:0,absorbed:0,diverted:0,at:s.elapsed,kind:'heartbound'};
  }
  if(r.minionRecoverOnMinionDeathPct)for(const ally of s.allies.units){
    if(ally!==unit&&ally.hp>0)
      ally.hp=Math.min(ally.maxHp,ally.hp+ally.maxHp*r.minionRecoverOnMinionDeathPct);
  }
}
function recordMinionDeath(s,r,record,unit,{enemyKilled=false}={}){
  noteMinionDeath(s,r,unit);
  let explosion=null;
  if(!unit.deathActionTriggered){
    unit.deathActionTriggered=true;
    const action=unit.actionRules?.find(candidate=>candidate.trigger==='on-death'&&candidate.lifeScaledDamage);
    if(action&&s.enemy){
      const hitsBefore=s.allies.hits,damageBefore=s.allies.damage;
      executeMinionAction(s,r,record,unit,action,r.minionSupport||{});
      if(s.allies.hits>hitsBefore)explosion={actionId:action.id,damage:s.allies.damage-damageBefore};
    }
  }
  if(enemyKilled){
    const spectre=SPECTRE_CATALOG.find(entry=>entry.id===unit.actor);
    const delay=(spectre?.reviveAfterKilledByEnemiesMs||0)/1000;
    if(delay>0)s.allies.castReadyAt=Math.max(s.allies.castReadyAt,s.elapsed+delay);
    // Liege of the Primordial: golems are resummoned 4 seconds
    // after being killed (free, no cast); maintainMinions settles.
    if(unit.kind==='golem'&&r.golemResummonSeconds>0){
      s.allies.golemResummonQueue??=[];
      s.allies.golemResummonQueue.push(s.elapsed+r.golemResummonSeconds);
    }
  }
  s.allies.deaths++;
  allyEvent(s,unit,'death',explosion?.damage||0,explosion?.actionId||null);
  return explosion;
}

// Minion Instability: minions explode when reduced to low life, dealing
// 33% of their maximum life as fire damage to nearby enemies. The single
// enemy model takes the full explosion, scaled by minion damage modifiers.
export function explodeLowLifeMinions(s,r,record=()=>{}){
  if(!r.minionInstability||!s.enemy||s.enemy.hp<=0)return;
  const e=s.enemy;
  for(const unit of [...s.allies.units]){
    if(e.hp<=0)break;
    if(unit.hp<=0||unit.hp>unit.maxHp*.5||unit.conditions?.invulnerable)continue;
    if(s.allies.mode==='totem'&&!isSupportMinion(unit))continue;
    const raw=unit.maxHp*.33*(1+(r.minionPct||0));
    const damage=Math.min(e.hp,outgoing(s,e,raw,{fire:1},undefined,minionOutgoingStats(s,r,unit)));
    if(damage>0){
      e.hp-=damage;
      s.allies.damage+=damage;s.allies.hits++;
      record(e,'direct',damage,unit.id);
    }
    s.allies.units.splice(s.allies.units.indexOf(unit),1);
    unit.hp=0;
    recordMinionDeath(s,r,record,unit);
  }
}

function resolveMinionAction(s,r,record,unit,actionId,support){
  const action=minionAction(unit,actionId);if(!action)return false;
  executeMinionAction(s,r,record,unit,action,support);
  if(action.cooldown>0){unit.actionReadyAt||={};unit.actionReadyAt[action.id]=s.elapsed+action.cooldown/(isSentinel(unit)?1+(r.sentinelCooldownRecoveryPct||0):1);}
  if(action.selfDestructsAfterUse){
    unit.hp=0;recordMinionDeath(s,r,record,unit);
  }
  return true;
}

function consumeForReaper(s,r,record){
  const units=s.allies.units;
  for(const reaper of units.filter(unit=>unit.family==='summon-reaper')){
    const cooldown=reaper.special?.reaper?.consumeBuff?.cooldown||25;
    if(s.elapsed<(reaper.nextConsumeAt||0))continue;
    const index=units.findIndex(unit=>unit.family!=='summon-reaper'&&unit.hp>0&&damageableMinion(unit));
    if(index<0)continue;
    const consumed=units.splice(index,1)[0];
    recordMinionDeath(s,r,record,consumed);
    reaper.lastConsumedAt=s.elapsed;reaper.lastConsumedId=consumed.id;
    reaper.lastConsumedFamily=consumed.family;
    reaper.hp=reaper.maxHp;
    reaper.reaperBuffUntil=s.elapsed+(reaper.special.reaper.consumeBuff.durationMs||6000)/1000;
    reaper.nextConsumeAt=s.elapsed+cooldown;
  }
}

// Panel/offline estimate of the minion army's own hit DPS, built from
// the same spawn snapshot, action cycle, damage packets and support
// pools the live army settles with (executeMinionAction), so the panel
// number is the minions' DPS at full capacity -- not the player's
// cast hit. Sustained reading: travel and summoning ramp are excluded,
// conditional windows (fresh meat, feeding frenzy, onslaught) are off,
// and the Agony Crawler is read at maximum Virulence (the stack count
// is returned so the panel can label the assumption). Damage is raw
// (pre-mitigation); the caller settles it against the panel enemy with
// minion penetration isolation.
export function minionPanelEstimate(s,r,enemy){
  const spec=r.minionSpec||minionConfigFor(s,r);
  if(!spec)return null;
  const capacity=minionCapacity(spec,r);
  if(!capacity)return {dps:0,averageHit:0,hitParts:{physical:0,fire:0,cold:0,lightning:0,chaos:0},
    hitsPerSecond:0,unitCount:0,virulence:0};
  const virulenceCap=spec.conditions?.virulence
    ?(spec.conditions.virulence.max||40)+(r.maxVirulenceBonus||0):0;
  const fake={...s,seed:s.seed,enemy:enemy||s.enemy,
    allies:{...s.allies,units:[],nextUnitId:1,virulence:virulenceCap}};
  const support={minionSupport:r.minionSupport||{}};
  const estimateStats={...r,flasksApplyToMinions:0};
  spawnMinionUnits(fake,estimateStats,support,capacity,spec);
  const units=fake.allies.units.filter(unit=>unit.family===spec.family);
  if(!units.length)return null;
  const actionSupport=r.minionActionSupport||{};
  let totalDamage=0,totalHits=0;
  const partTotals={physical:0,fire:0,cold:0,lightning:0,chaos:0};
  for(const unit of units){
    unit.spawnedAt=s.elapsed-10;unit.frenzyUntil=0;unit.feedingFrenzyUntil=0;
    unit.onslaughtUntil=0;unit.travel=0;unit.hp=unit.maxHp;
    if(unit.attackMode==='none'||unit.damageScale<=0)continue;
    const repeatKind=actionSupport.repeatKind;
    const speed=minionSpeedFactor(fake,r,unit,{actionSupport,
      support:support.minionSupport,virulence:virulenceCap});
    const actionSpeed=Math.max(.01,allyActionSpeed(fake,r,unit,speed));
    const cycleSeconds=Math.max(.01,(unit.interval||1)/actionSpeed);
    const horizon=Math.min(120,Math.max(30,cycleSeconds*40));
    let t=s.elapsed;
    const end=t+horizon;
    unit.actionReadyAt={};unit.actionCycleIndex=0;unit.actionElementIndex=0;
    while(t<end){
      const action=minionActionForNextHit(unit,t);
      t+=cycleSeconds;
      if(!action||action.actionMode==='none'||action.skipDirectHit)continue;
      if(action.cooldown>0)
        unit.actionReadyAt[action.id]=t-cycleSeconds+action.cooldown/
          (isSentinel(unit)?1+(r.sentinelCooldownRecoveryPct||0):1);
      const repeats=repeatKind===action.actionMode
        ?Math.max(1,Math.trunc(actionSupport.repeat||1)):1;
      const equipment=unit.equipmentSnapshot;
      const hitChance=minionHitChance(fake,r,unit,action);
      const lifeScaled=action.lifeScaledDamage
        ?Object.values(action.lifeScaledDamage).reduce((sum,value)=>sum+value,0):0;
      const base=lifeScaled>0?unit.maxHp*lifeScaled:
        equipment?equipment.damage:(unit.sourceBaseDamage??r.triggerBase*.22*unit.damageScale);
      const virulenceDamage=(unit.conditions?.virulence?.addedPhysicalPerStack||0)*virulenceCap*(unit.flatDamageScale??1);
      for(let repeat=0;repeat<repeats;repeat++){
        const repeatMultiplier=actionSupport.repeatMultipliers?.[repeat]||1;
        const actionMultiplier=minionActionMultiplier(action)*repeatMultiplier
          *(actionSupport.damage??1);
        const {packets}=minionActionDamagePackets(unit,action,r,
          base+virulenceDamage,actionMultiplier);
        const rawParts={physical:0,fire:0,cold:0,lightning:0,chaos:0};
        for(const packet of packets){
          const type=packet.path.at(-1);
          rawParts[type]+=packet.amount*hitChance
            *minionSupportDamage(unit,fake,r,type,true,action,packet.path);
        }
        const doubleChance=Math.min(1,Math.max(0,(r.minionDoubleDamageChance||0)
          +(unit.sourceDoubleDamage||0)
          +(r.minionDoubleDamageFullLifeChance||0)));
        for(const type of MINION_DAMAGE_TYPES){
          let value=rawParts[type]*(1+doubleChance);
          if(unit.family?.startsWith('herald-of-')&&r.heraldMinionDamageMorePct)
            value*=1+r.heraldMinionDamageMorePct;
          if(r.minionDealNoNonCold&&type!=='cold')value=0;
          partTotals[type]+=value/horizon;
          totalDamage+=value/horizon;
        }
        totalHits+=1/horizon;
      }
    }
  }
  const averageHit=totalHits>0?totalDamage/totalHits:0;
  const hitParts=Object.fromEntries(MINION_DAMAGE_TYPES.map(type=>
    [type,totalHits>0?partTotals[type]/totalHits:0]));
  return {dps:totalDamage,averageHit,hitParts,hitsPerSecond:totalHits,
    unitCount:units.length,virulence:virulenceCap};
}

function maintainMinions(s,r,support){
  const spec=minionConfigFor(s,r);if(!spec)return;
  const trigger=spec.trigger,capacity=minionCapacity(spec,r);
  const count=s.allies.units.filter(unit=>unit.family===spec.family).length;
  // Liege of the Primordial resummon: due golems return free,
  // ignoring cast cooldown and mana.
  if(spec.kind==='golem'&&s.allies.golemResummonQueue?.length){
    const due=s.allies.golemResummonQueue.filter(at=>at<=s.elapsed+1e-9).length;
    if(due>0&&count<capacity){
      const created=spawnMinionUnits(s,r,support,Math.min(due,capacity-count),spec);
      if(created){
        s.allies.golemResummonQueue=s.allies.golemResummonQueue
          .filter(at=>at>s.elapsed+1e-9);
        s.allies.sourceSkillId=s.skillId;
        s.allies.targetAt=s.enemy?.startedAt??null;
        return;
      }
    }
    if(due>0&&count>=capacity)
      s.allies.golemResummonQueue=s.allies.golemResummonQueue
        .filter(at=>at>s.elapsed+1e-9);
  }
  if(count>=capacity||s.elapsed+1e-9<s.allies.castReadyAt)return;
  if(trigger==='reservation'||trigger==='reservation-and-virulence'){
    if(r.minionReservationActive===false||trigger==='reservation-and-virulence'&&s.allies.virulence<=0)return;
    const created=spawnMinionUnits(s,r,support,capacity-count);
    if(created){s.allies.sourceSkillId=s.skillId;s.allies.targetAt=s.enemy?.startedAt??null;}
    return;
  }
}

const convocationSource=GEM_LEVEL_DATA[CONVOCATION];
function equipmentConvocation(s,r){
  if(!r.convocationLevel)return;
  const army=s.allies;
  const row=convocationSource.levelRows[Math.min(r.convocationLevel,convocationSource.cap)-1];
  if(army.convocationAt!==undefined&&s.elapsed-army.convocationAt<
    row.cooldown/(1+(r.convocationCooldownRecoveryPct||0)))return;
  if(!army.units.some(unit=>unit.hp<unit.maxHp&&!(unit.convocationUntil>s.elapsed)))return;
  const stats={...r,manaCost:row.manaCost};
  const pool=paymentPool(s,stats,false);
  if(!pool||!paySkillCost(s,stats,pool))return;
  army.convocationAt=s.elapsed;
  s.recent.minionSkill=s.elapsed;
  if(army.mode==='pack')approachEnemy(s);
  else for(const unit of army.units)unit.travel=0;
}

function convocationRecovery(s,r,unit){
  const constants=convocationSource.constantStats;
  const gearActive=s.allies.convocationAt!==undefined&&
    s.elapsed-s.allies.convocationAt<constants.base_skill_effect_duration/1000;
  const gemTime=Math.min(.25,Math.max(0,(unit.convocationUntil??0)-(s.elapsed-.25)));
  if(unit.convocationUntil<=s.elapsed)delete unit.convocationUntil;
  if(!gearActive&&!gemTime)return 0;
  // 3.19: the regeneration rate is a level-row stat, not a constant.
  const level=Math.min(r?.convocationLevel||20,convocationSource.cap);
  const rate=unit.convocationRegenPerMinute??
    convocationSource.levelRows[level-1]?.statValues?.['life_regeneration_rate_per_minute_%']??0;
  return unit.maxHp*rate/6000*(gearActive?.25:gemTime);
}

// Guardian's Blessing: while its aura is active the guardian takes
// physical damage equal to drainPctPerMinute% of its maximum life and
// energy shield per minute (PoB secondary rows, 860%/min at lv20),
// mitigated by its physical damage reduction, ES absorbing first.
// Returns true when the drain kills the unit.
function guardianDrain(s,r,unit){
  if(unit.conditions?.invulnerable)return false;
  for(const status of Object.values(r.persistentSkillStatus??{})){
    const blessing=status.blessing;
    if(!status.active||blessing?.type!=='guardian')continue;
    if(!blessing.guardianFamilies?.includes(unit.family))continue;
    const pool=unit.maxHp+(unit.maxEnergyShield||0);
    const damage=pool*blessing.drainPctPerMinute/6000*.25
      *(1-Math.min(.9,unit.physicalReduction||0));
    if(unit.energyShield>0){
      const absorbed=Math.min(unit.energyShield,damage);
      unit.energyShield-=absorbed;unit.hp-=damage-absorbed;
    }else unit.hp-=damage;
  }
  return unit.hp<=0;
}

function tickMinionArmy(s,r,record){
  const a=s.allies,spec=minionArmyConfigFor(s,r),e=s.enemy;
  if(!e)return;
  const support=r.minionSupport||{};
  const actionSupport=r.minionActionSupport||{};
  if(support.predator?.focusCurrentTarget&&!(e.minionPreyUntil>s.elapsed)&&!(a.preyReadyAt>s.elapsed)){
    e.minionPreyUntil=s.elapsed+signalPrey.duration*(1+(r.skillDurationPct||0))
      *(r.skillDurationFactor??1);
    a.preyReadyAt=s.elapsed+signalPrey.cooldown/(1+(r.globalCooldownRecovery||0));
  }
  if(a.virulence>0&&s.elapsed>=a.virulenceDecayAt){
    a.virulence=Math.max(0,a.virulence-1);
    a.virulenceDecayAt=s.elapsed+virulenceDecayInterval(a.virulence);
  }
  if(spec)maintainMinions(s,r,{minionSupport:support});
  // Secondary Herald of Agony: field the crawler while Virulence lasts
  // even when another skill is the selected main skill.
  if(a.virulence>0&&spec?.family!=='herald-of-agony'
    &&!a.units.some(unit=>unit.family==='herald-of-agony'&&unit.hp>0)){
    const agonySpec=reservedHeraldSpec(s,r,'herald-of-agony');
    if(agonySpec)spawnMinionUnits(s,r,{minionSupport:support},1,agonySpec);
  }
  equipmentConvocation(s,r);
  // Siegebreaker death grounds tick against the current enemy.
  if(a.deathGrounds?.length&&e.hp>0){
    a.deathGrounds=a.deathGrounds.filter(g=>g.until>s.elapsed);
    for(const ground of a.deathGrounds){
      const dealt=Math.min(e.hp,outgoing(s,e,ground.rate*.25,null,'dot',minionOutgoingStats(s,r,null),
        undefined,false,0,ground.type));
      if(dealt>0){
        e.hp=Math.max(0,e.hp-dealt);
        record(e,'dot',dealt,ground.sourceUnitId);
        a.damage+=dealt;
        if(!e.hp){e.allyKill=true;minionKillUnholyMight(s,r);break;}
      }
    }
  }
  const skitter=spec?.special?.skitterbots;
  if(spec?.family==='summon-skitterbots'&&skitter&&r.minionReservationActive!==false&&a.units.some(unit=>unit.family===spec.family)){
    // Profane Proxy replaces that skitterbot's aura with the socketed
    // hex curse (curse-gems applies it); the chill/shock aura is gone.
    if(skitter.appliesChill&&!r.profaneProxyLeft){
      e.chill=Math.max(e.chill||0,monsterAilmentMagnitude(e,'chill',.1,(skitter.chillEffectIncPct||0)/100,.3));
      e.chillTime=Math.max(e.chillTime||0,.5);
    }
    if(skitter.appliesShock&&!r.profaneProxyRight){
      e.shock=monsterShockMagnitude(e,.1,(skitter.shockEffectIncPct||0)/100,.5);
      e.shockTime=Math.max(e.shockTime||0,.5);
    }
  }
  a.units=a.units.filter(unit=>{
    if(unit.ttl!==null)unit.ttl=Math.max(0,unit.ttl-.25);
    if(unit.hp<=0){recordMinionDeath(s,r,record,unit);return false;}
    if(unit.ttl===0||unit.conditions?.virulence&&a.virulence<=0||
      spec?.trigger?.startsWith('reservation')&&unit.family===spec.family&&r.minionReservationActive===false){
      if(unit.ttl===0)noteMinionDeath(s,r,unit);
      a.deaths++;allyEvent(s,unit,'death',0);return false;
    }
    return true;
  });
  consumeForReaper(s,r,record);
  const relic=s.allies.units.find(unit=>unit.family==='summon-holy-relic'&&unit.hp>0);
  const relicBoon=s.allies.holyRelicBoonUntil>s.elapsed?relic?.special?.holyRelic:null;
  for(const unit of a.units){
    tickAllyIgnite(s,unit);
    if(unit.targetAt!==e.startedAt&&unit.retarget){unit.targetAt=e.startedAt;unit.travel=r.minionsAggressive||unit.whisperUntil>s.elapsed?0:minionTravel(unit.attackMode);}
    const regen=(unit.regenPerSecond||0)+unit.maxHp*(r.minionRegenPct||0)+(r.allyAura?.regen||0)+
      (unit.kind==='golem'?unit.maxHp*(r.golemRegenPct||0):0)+
      (relicBoon?.minionLifeRegenerationPerSecond||0)*(relicBoon?.skillBuffEffectMultiplier||1)+
      unit.maxHp*(unit.sourceRegenPct||0)+
      (activeOffering(s)?.skillId==='bone-offering'&&unit.blockedUntil>s.elapsed
        ?unit.maxHp*(activeOffering(s).blockedRegenPctPerSecond||0):0);
    unit.hp=Math.min(unit.maxHp,unit.hp+(regen*.25+convocationRecovery(s,r,unit))*minionRecoveryFactor(r));
    // Minion Energy Shield recharge: starts after 2s without taking
    // damage (Fleshcrafter faster start), 20% of maximum ES per second.
    if(unit.maxEnergyShield>0){
      const pool=unit.hp+(unit.energyShield||0);
      if(pool<(unit.lastPool??pool)-1e-9)unit.esIdleSeconds=0;
      else unit.esIdleSeconds=(unit.esIdleSeconds||0)+.25;
      const delay=2/(1+(r.minionEsRechargeStartPct||0));
      if(unit.esIdleSeconds>=delay&&unit.energyShield<unit.maxEnergyShield)
        unit.energyShield=Math.min(unit.maxEnergyShield,
          unit.energyShield+unit.maxEnergyShield*.2*.25);
      unit.lastPool=unit.hp+(unit.energyShield||0);
    }
    const legion=support.infernalLegion;
    if(legion?.selfBurnLifePerSecond&&!unit.conditions?.invulnerable){
      const fireResistance=Math.min(.75+(support.maximumElementalResistance||0)+(r.minionMaxResistance||0),
        (unit.resistances.fire||0)+(support.elementalResistance||0)+(r.minionResistance||0));
      const burn=unit.maxHp*legion.selfBurnLifePerSecond*(1-fireResistance)*.25
        *(1+(legion.fireDamageTakenPct||0));
      if(unit.energyShield>0){const absorbed=Math.min(unit.energyShield,burn);unit.energyShield-=absorbed;unit.hp-=burn-absorbed;}
      else unit.hp-=burn;
      if(unit.hp<=0){recordMinionDeath(s,r,record,unit);continue;}
    }
    // B13b family degen (Earendel's / Replica / Tavukai): true pct of
    // max life per second, resisted by the minion's own resistance.
    {
      const isSkeleton=unit.family==='summon-skeletons'||unit.kind==='skeleton'||/^RaisedSkeleton/.test(unit.actor||'');
      const isZombie=/zombie/.test(unit.family||'')||unit.kind==='zombie';
      const isSpirit=unit.family==='summon-raging-spirit';
      const degenPct=isSkeleton?(r.skeletonDegenFirePct||0):isZombie?(r.zombieDegenFirePct||0):0;
      const chaosPct=isSpirit?(r.ragingSpiritDegenChaosPct||0):0;
      if((degenPct>0||chaosPct>0)&&!unit.conditions?.invulnerable){
        const fireRes=Math.min(.75,(unit.resistances?.fire||0)+(r.minionResistance||0));
        const chaosRes=Math.min(.75,(unit.resistances?.chaos||0)+(r.minionResistance||0));
        let amount=unit.maxHp*(degenPct*(1-fireRes)+chaosPct*(1-chaosRes))*.25;
        if(unit.energyShield>0){const absorbed=Math.min(unit.energyShield,amount);unit.energyShield-=absorbed;amount-=absorbed;}
        unit.hp-=amount;
        if(unit.hp<=0){recordMinionDeath(s,r,record,unit);continue;}
      }
    }
    // Ancient Skull whispers: 20% of maximum Life as chaos damage per
    // second while hearing them (chaos resistance mitigates, ES first).
    if(unit.whisperUntil>s.elapsed&&!unit.conditions?.invulnerable){
      const chaosRes=Math.min(.75,(unit.resistances?.chaos||0)+(r.minionResistance||0));
      let amount=unit.maxHp*.2*(1-chaosRes)*.25;
      if(unit.energyShield>0){const absorbed=Math.min(unit.energyShield,amount);unit.energyShield-=absorbed;amount-=absorbed;}
      unit.hp-=amount;
      if(unit.hp<=0){recordMinionDeath(s,r,record,unit);continue;}
    }
    if(guardianDrain(s,r,unit)){recordMinionDeath(s,r,record,unit);continue;}
    if(legion?.areaFireDamagePerSecond&&unit.travel<=0){
      const damage=outgoing(s,e,legion.areaFireDamagePerSecond*.25*minionSupportDamage(unit,s,r,'fire',false),null,'burn',minionOutgoingStats(s,r,unit));
      const burn=Math.min(e.hp,damage),killedAt=damage>0?.25*e.hp/damage:Infinity;
      e.hp=Math.max(0,e.hp-burn);
      record(e,'dot',burn,unit.id,e.hp<=0?{playerKill:true,frozen:(e.frozen||0)>killedAt}:undefined);a.damage+=burn;
      if(!e.hp){e.allyKill=true;minionKillUnholyMight(s,r);break;}
    }
    if(unit.onSummonAction){
      const actionId=unit.onSummonAction;unit.onSummonAction=null;
      resolveMinionAction(s,r,record,unit,actionId,support);
      if(unit.hp<=0)continue;
    }
    if(unit.queuedAction){
      const actionId=unit.queuedAction;unit.queuedAction=null;unit.triggerQueued=false;
      resolveMinionAction(s,r,record,unit,actionId,support);
      unit.timer=0;setMinionProgress(unit);
      if(unit.hp<=0)continue;
      if(!e.hp)break;
      continue;
    }
    if(unit.hp<=unit.maxHp*.35){
      for(const action of unit.special?.lowLifeActions||[]){
        if(unit.lowLifeActionsFired.includes(action.id))continue;
        unit.lowLifeActionsFired.push(action.id);
        resolveMinionAction(s,r,record,unit,action.id,support);
        if(unit.hp<=0||!e.hp)break;
      }
      if(unit.hp<=0||!e.hp)continue;
    }
    const carrion=unit.special?.carrion;
    if(carrion?.consumesCorpse&&s.elapsed>=unit.nextCorpseActionAt){
      const actionId=carrion.empoweredAction;
      if(minionAction(unit,actionId)){
        if(!consumeCorpses(s,1,r.additionalCorpses||0))continue;
        unit.corpsesConsumed++;
        unit.nextCorpseActionAt=s.elapsed+(minionAction(unit,carrion.consumeCorpseAction)?.cooldown||5);
        resolveMinionAction(s,r,record,unit,actionId,support);
        if(!e.hp)break;
      }
    }
    const fresh=s.elapsed<unit.frenzyUntil,feeding=s.elapsed<(unit.feedingFrenzyUntil||0);
    const caster=unit.attackMode==='spell';
    const onslaught=unit.onslaughtUntil>s.elapsed ? .2 : 0;
    const virulence=unit.conditions?.virulence;
    const reaperBuff=unit.special?.reaper?.consumeBuff;
    const recentSummon=createdRecently(s,unit);
    // Faster Attacks/Casting increased speed joins the minion pool
    // (shared pool with the panel estimate, windows live-only).
    const speed=minionSpeedFactor(s,r,unit,{actionSupport,support,
      virulence:a.virulence,windows:{
        onslaught,recentSummon,
        freshMeat:fresh?(support.freshMeat?.adrenalineSpeed||0):0,
        feedingFrenzy:feeding?(caster?support.feedingFrenzy?.castSpeed||0:support.feedingFrenzy?.attackSpeed||0):0,
        reaperBuff:unit.reaperBuffUntil>s.elapsed?(reaperBuff?.attackSpeedIncPct||0)/100:0,
        whisper:unit.whisperUntil>s.elapsed?.5:0,
        arcaneSurge:unit.arcaneSurgeUntil>s.elapsed?.1*(unit.arcaneSurgeEffect||1):0,
      }});
    const actionSpeed=allyActionSpeed(s,r,unit,speed);
    const movementSpeed=Math.max(0,1+(r.minionMovementSpeed||0)+onslaught+(support.movementSpeed||0)+(unit.movementSpeed||0)
      +(r.allyAura?.movementSpeed||0)+
      (recentSummon?r.minionRecentMovementSpeedPct||0:0)+
      (fresh?(support.freshMeat?.adrenalineSpeed||0):0)+(feeding?(support.feedingFrenzy?.movementSpeed||0):0)+
      (unit.reaperBuffUntil>s.elapsed?(reaperBuff?.movementSpeedIncPct||0)/100:0)
      +(r.placedBanner?.movementSpeedPct||0))*(unit.sourceMovementMore??1);
    const travelTime=movementSpeed?Math.min(.25,unit.travel/movementSpeed):.25;
    unit.travel=Math.max(0,unit.travel-travelTime*movementSpeed);
    if(unit.attackMode==='none'){unit.timer=0;setMinionProgress(unit);continue;}
    unit.timer+=(.25-travelTime)*actionSpeed;
    if(unit.conditions?.attackHitTrigger&&!unit.triggerQueued){unit.timer=0;setMinionProgress(unit);continue;}
    setMinionProgress(unit);
    if(unit.damageScale<=0||unit.travel>0||unit.timer+1e-9<unit.interval)continue;
    while(unit.timer+1e-9>=unit.interval&&e.hp>0){
      unit.timer=Math.max(0,unit.timer-unit.interval);
      const action=minionActionForNextHit(unit,s.elapsed);
      if(!action)continue;
      if(action.cooldown>0){unit.actionReadyAt||={};unit.actionReadyAt[action.id]=s.elapsed+action.cooldown/(isSentinel(unit)?1+(r.sentinelCooldownRecoveryPct||0):1);}
      // Echo repeats the minion's spells only, Multistrike its melee
      // attacks only; neither repeats ranged attacks or the summon cast.
      const repeatApplies=actionSupport.repeatKind===action.actionMode;
      const repeats=repeatApplies?actionSupport.repeat:1;
      const repeatMultipliers=repeatApplies?actionSupport.repeatMultipliers:null;
      const count=Math.max(1,Math.trunc(repeats||1));
      for(let repeat=0;repeat<count;repeat++){
        executeMinionAction(s,r,record,unit,action,support,repeatMultipliers?.[repeat]||1);
        if(unit.attacksRemaining!==undefined&&--unit.attacksRemaining===0){
          unit.hp=0;
          break;
        }
        if(!e.hp)break;
      }
      if(unit.hp<=0)break;
    }
    setMinionProgress(unit);
    if(!e.hp)break;
  }
  a.units=a.units.filter(unit=>unit.hp>0);
  if(a.mode==='off'&&!a.units.length)a.targetAt=null;
}

function allyEvent(s,unit,event,damage,actionId=null){
  const last={at:s.elapsed,damage,event,dead:event==='death'};
  if(actionId)last.actionId=actionId;
  for(const key of ['id','family','kind','actor','variant'])if(unit[key]!==undefined)last[key]=unit[key];
  s.allies.lastAllyHit=last;
}

export function tickAllies(s,r,record){
  syncAllies(s,r);
  const a=s.allies,mode=allyMode(s),pack=mode==='pack',e=s.enemy;
  if(mode==='off'&&!a.units.length)return;
  if(mode==='minion')return tickMinionArmy(s,r,record);
  if(mode==='off')return tickMinionArmy(s,r,record);
  if(pack&&a.targetAt!==e.startedAt)approachEnemy(s);
  const capacity=allyCapacity(mode,r);
  const damageBonus=pack ? (s.skillId==='summon' ? 0 : r.minionPct) : (r.totemDamageFolded?0:r.totemPct);
  const shield=pack?r.minionShield:null;
  if(pack)equipmentConvocation(s,r);
  for(const u of a.units){
    tickAllyIgnite(s,u);
    if(u.hp<u.maxHp){
      let regen=r.allyAura?.regen||0;
      if(pack)regen+=(shield?.regen||0)+u.maxHp*((r.minionRegenPct||0)+(shield?.lifeRegenPct||0));
      if(u.kind==='totem')regen+=u.maxHp*(r.totemRegenPct||0);
      u.hp=Math.min(u.maxHp,u.hp+(regen*.25+(pack?convocationRecovery(s,r,u):0))
        *(pack?minionRecoveryFactor(r):1));
    }
    // Finish walking before winding up. The unused fraction of this frame
    // belongs to the action clock, including after a movement-speed change.
    const {caster,speed,interval,movementSpeed,travelTime}=allyClock(s,r,u);
    const walking=Math.min(.25,travelTime);
    u.travel=Math.max(0,u.travel-walking*movementSpeed);
    u.timer+=(.25-walking)*speed;
    if(u.travel>0||u.timer+1e-9<interval)continue;
    u.timer=Math.max(0,u.timer-interval);
    u.lastAttackAt=s.elapsed;
    const extra=shield?(shield.damagePct||0)+(caster?shield.spellDamagePct||0:shield.attackPct||0):0;
    const hitScale=pack ? .22*minionCritFactor(s,r,caster) : .65*totemCritFactor(r);
    const doubleDamage=pack?Math.min(1,Math.max(0,(r.minionDoubleDamageChance||0)+(u.hp>=u.maxHp?r.minionDoubleDamageFullLifeChance||0:0))):0;
    const raw=r.triggerBase*hitScale*allyAuraDamageScale(r)*(1+(damageBonus??0)+extra)*(1+doubleDamage)*(1+.04*allyFrenzyCount(s,u));
    const hitRaw=raw*(r.soloChoir&&a.units.length===1?2:1)
      *(r.allyHitLucky?Math.max(.9+randomDraw(s)*.2,.9+randomDraw(s)*.2):1);
    const amount=Math.min(e.hp,outgoing(s,e,hitRaw,r.damageParts,undefined,pack?minionOutgoingStats(s,r,u):r));
    if(!(amount>0))continue;
    e.hp-=amount;record(e,'direct',amount,u.id);a.damage+=amount;a.hits++;
    if(pack&&r.minionLeechPct)u.hp=Math.min(u.maxHp,u.hp+amount*r.minionLeechPct*minionRecoveryFactor(r));
    { const lb=linkBuffs(s,r);
      if(lb.intuitiveTrigger)s.linkIntuitivePending=1;
      if(lb.allyAddedFireFromLifePct>0&&e.hp>0){
        const fire=Math.min(e.hp,outgoing(s,e,u.maxHp*lb.allyAddedFireFromLifePct/100,{fire:1},undefined,minionOutgoingStats(s,r,u)));
        e.hp-=fire;record(e,'direct',fire,u.id);a.damage+=fire;
      }
      if(lb.allyLeechRatePctPerMinute>0){
        const leechRate=(r.lifeLeech||0)+(r.physicalLifeLeech||0);
        if(leechRate>0)u.hp=Math.min(u.maxHp,u.hp+Math.min(amount*leechRate,u.maxHp*lb.allyLeechRatePctPerMinute/6000));
      }
    }
    if(pack){
      const partsTotal=Object.values(r.damageParts||{}).reduce((sum,value)=>sum+Math.max(0,value||0),0);
      const ailmentParts=Object.fromEntries(['physical','fire','cold','lightning','chaos'].map(type=>
        [type,partsTotal>0?hitRaw*Math.max(0,r.damageParts?.[type]||0)/partsTotal:0]));
      onMinionSkillHit(s,r,r.minionSupport||{},{amount,sourceUnitId:u.id,damageParts:ailmentParts,equipmentOnly:true});
    }
    if(!e.hp){e.allyKill=true;if(pack)minionKillUnholyMight(s,r);break;}
  }
  if(a.units.length<capacity&&s.elapsed>=a.ready){
    const maxHp=allyLife(mode,r);
    while(a.units.length<capacity){
      const travel=pack ? (a.units.length ? .5 : .25) : 0;
        a.units.unshift({id:a.nextUnitId++,hp:maxHp,maxHp,timer:0,travel,onslaughtUntil:0,
          spawnedAt:s.elapsed,lastAttackAt:null,
          ...(mode==='totem'?{kind:'totem'}:{})});
        if(mode==='totem'){
          s.recent.totemSummon=s.elapsed;
          if(r.hinderOnTotemSummon&&e){e.hinderedUntil=s.elapsed+4;e.hinderSlowPct=.3;}
          if(r.arcaneSurgeOnTotemSummon)
            s.arcaneSurgeUntil=Math.max(s.arcaneSurgeUntil||0,s.elapsed+4);
        }
    }
  }
}
export function woundAlly(s,r,amount,targetUnit=null,record=()=>{}){
  const a=s.allies,index=targetUnit?a.units.indexOf(targetUnit):a.mode==='pack'||a.mode==='totem'?0:a.units.findIndex(damageableMinion);
  const u=a.units[index];if(!u||amount<=0||u.conditions?.invulnerable)return;
  if(r.minionRecentInvulnerable&&u.kind!=='totem'&&createdRecently(s,u))return;
  const pack=a.mode==='pack',armyUnit=a.mode==='minion'||isSupportMinion(u);
  const minionUnit=pack||armyUnit,shield=pack?r.minionShield:null,aura=r.allyAura;
  const support=r.minionSupport||{};
  const element=['fire','cold','lightning'][s.zoneId%3];
  const chaos=s.zoneId>=6?.1:0;
  const conduitEndurance=(pack||armyUnit)?(r.conduitCharges?.endurance||0)*.04:0;
  const physicalReduction=(pack?r.minionPhysicalReduction:armyUnit?Math.max(u.physicalReduction||0,r.minionPhysicalReduction||0):r.totemPhysicalReduction)+conduitEndurance
    // Meat Shield quality: minions gain additional physical reduction.
    +(minionUnit?support.meatShield?.physicalReductionPct||0:0);
  // RaisedSkeleton and RaisedSkeletonCaster share these base resistances in PoB.
  const elementalResistance=pack ? .4+(r.minionResistance||0) : armyUnit?
    (u.resistances?.[element]||0)+(support.elementalResistance||0)+(r.minionResistance||0):(r.totemResistance||0);
  const dualRes=element==='cold'?0:shield?.fireLightningRes||0;
  const minionCapBonus=pack?r.minionMaxResistance:armyUnit?
    (r.minionMaxResistance||0)+(support.maximumElementalResistance||0):0;
  const elementalCaps={
    fire:.75+(minionCapBonus||0)+(aura?.resistCap||0)+(aura?.maxFireResistance||0)+(shield?.maxFireResistance||0)+(u.equipmentSnapshot?.maximumResistances.fire||0),
    cold:.75+(minionCapBonus||0)+(aura?.resistCap||0)+(aura?.maxColdResistance||0)+(shield?.maxColdResistance||0)+(u.equipmentSnapshot?.maximumResistances.cold||0),
    lightning:.75+(minionCapBonus||0)+(aura?.resistCap||0)+(aura?.maxLightningResistance||0)+(shield?.maxLightningResistance||0)+(u.equipmentSnapshot?.maximumResistances.lightning||0),
  };
  const elementalCap=elementalCaps[element];
  const chaosCap=.75+(r.minionMaxChaosResistance||0)+(shield?.maxChaosResistance||0)+(u.equipmentSnapshot?.maximumResistances.chaos||0);
  const elementalTotalFor=type=>{
    const base=pack ? .4+(r.minionResistance||0) : armyUnit?
      (u.resistances?.[type]||0)+(support.elementalResistance||0)+(r.minionResistance||0):(r.totemResistance||0);
    return base+conduitEndurance+(aura?.resistance||0)+(aura?.[`${type}Resistance`]||0)+(shield?.resistance||0)
      +(shield?.[`${type}Resistance`]||0)
      +(type==='cold'?0:shield?.fireLightningRes||0)
      +(minionUnit?r.placedBanner?.elementalResistancePct||0:0);
  };
  const resistance={
    fire:Math.min(elementalCaps.fire,elementalTotalFor('fire')),
    cold:Math.min(elementalCaps.cold,elementalTotalFor('cold')),
    lightning:Math.min(elementalCaps.lightning,elementalTotalFor('lightning')),
    chaos:pack?Math.min(chaosCap,.2+(r.minionChaosResistance||0)+(shield?.chaosResistance||0)):
      armyUnit?Math.min(chaosCap,(u.resistances?.chaos||0)+(r.minionChaosResistance||0)):
      Math.min(chaosCap,r.totemChaosResistance||0),
  };
  const armor=((aura?.armor||0)+(shield?.armor||0)+(armyUnit?u.armor||0:0)+(u.kind==='golem'?r.golemArmorFlat||0:0))
    *(1+(aura?.armorPct||0)+(shield?.armorPct||0))*(1+(aura?.armorMorePct||0));
  const rating=((aura?.evasionRating||0)+(shield?.evasionRating||0))
    *(1+(aura?.evasionRatingPct||0)+(shield?.evasionRatingPct||0))*(1+(aura?.evasionMorePct||0));
  const evasion=Math.min(.95,(1-hitChanceVsEvasion(
    monsterBaseAccuracy(currentArea(s).level)
      *(1-curseEnemyAccuracyReduced(s,s.enemy)),rating))+(shield?.evasion||0));
  // Resolve avoidance as an average without consuming the player's random rolls.
  // Shocked allies take increased damage (ally ailment channel).
  const damage=(armyUnit?amount:amount*.4)
    *(u.shockUntil>s.elapsed?1+(u.shockEffect||.2):1);
  const fresh=s.elapsed<(u.frenzyUntil||0);
  const adrenalineReduction=fresh?(support.freshMeat?.adrenalinePhysicalDamageReduction||0):0;
  const minionBlock=minionUnit?(r.minionBlock||0):0;
  const minionSpellBlock=minionUnit?(r.minionSpellBlock||0):0;
  const equipmentBlock=minionUnit?(u.equipmentSnapshot?.block||0):0;
  const equipmentSpellBlock=minionUnit?(u.equipmentSnapshot?.spellBlock||0):0;
  const attackBlock=Math.min(.75,(shield?.block||0)+minionBlock+equipmentBlock
    +(minionUnit?r.placedBanner?.blockPct||0:0));
  const spellBlock=Math.min(.75,(shield?.spellBlock||0)+minionSpellBlock+equipmentSpellBlock);
  const blockChance=1-(1-attackBlock)*(1-spellBlock);
  if(minionUnit&&blockChance>0&&randomDraw(s)<blockChance)u.blockedUntil=s.elapsed+4;
  // Minion spell suppression (original rules): chance from minion
  // suppression lines plus the placed banner's suppression aura for
  // allies (Defiance Banner); a suppressed spell hit prevents 50%
  // of the spell portion. Allies resolve avoidance as an average
  // (same as block above), so the spell portion scales by the
  // expected factor. Totem-mode units are allies for the banner
  // aura but minion suppression lines do not apply to them.
  const suppressionChance=minionUnit
    ?Math.min(1,(r.minionSuppression||0)+(r.placedBanner?.suppressionPct||0))
    :Math.min(1,r.placedBanner?.suppressionPct||0);
  const suppressionFactor=1-suppressionChance*.5;
  const suppressedFlatLess=suppressionChance
    *Math.max(0,-(r.placedBanner?.suppressedDamageTakenFlat||0));
  const linkedLess=unit=>unit.linkedUntil>s.elapsed?1-Math.min(.9,r.linkedMinionLessTakenPct||0):1;
  const devourerEndurance=r.minionChargesAsYours&&s.charges?.enabled
    ?s.charges.stacks.endurance.length:0;
  // Elemancer golems are immune to elemental damage; Arohongui
  // totems are immune to fire damage (the spell portion carries
  // the area element in this model).
  const elementalImmune=(u.kind==='golem'&&r.golemElementalImmune)
    ||(u.kind==='totem'&&element==='fire'&&r.totemFireImmune);
  // Attack/spell split identical to the player path: physical is
  // the attack portion (evasion/block settle against it), the
  // elemental/chaos portions are spell hits (spell block and
  // suppression settle against them, resistances mitigate them).
  const typedHit=enemyHitTypedParts(s,r,damage);
  const damageTaken=(attackFraction,spellFraction)=>Math.max(0,mitigateDamage({
    damageParts:{
      physical:(typedHit.physical||0)*(1-evasion)*attackFraction*(armyUnit?(1-adrenalineReduction):1),
      fire:elementalImmune?0:(typedHit.fire||0)*spellFraction*suppressionFactor
        // Infernal Legion quality: minions take less fire damage.
        *(armyUnit?1+(support.infernalLegion?.fireDamageTakenPct||0):1),
      cold:elementalImmune?0:(typedHit.cold||0)*spellFraction*suppressionFactor,
      lightning:elementalImmune?0:(typedHit.lightning||0)*spellFraction*suppressionFactor,
      chaos:(typedHit.chaos||0)*spellFraction*suppressionFactor,
    },
    defenses:{physicalReduction,resistance,armor,armorLevel:s.level,
      overwhelm:monsterModEffects(s.enemy).overwhelm||0,
      resistCap:{fire:elementalCaps.fire,cold:elementalCaps.cold,lightning:elementalCaps.lightning,chaos:chaosCap}},
  }).total-suppressedFlatLess*spellFraction)*(armyUnit?(u.damageTakenMore||1)*(support.meatShield?.damageTakenMore||1):1)*
    (1-Math.min(.9,lb.allyDamageTakenLessPct/100))*
    // Fortitude: nearby allies count as having your Fortification
    // (1% less damage taken per stack, as for the player).
    (r.allyFortificationFromYou&&s.fortifyTimer>0?1-s.fortifyStacks*.01:1)*
    (1-Math.min(.2,(r.minionFortification||0)*.01))*linkedLess(u)
    *(1-Math.min(.6,devourerEndurance*.15));
  const beforeHp=u.hp,beforeEnergyShield=u.energyShield||0;
  const lb=linkBuffs(s,r);
  const recovery=(minionUnit?u.maxHp*(r.minionLifeOnBlockPct||0)
    +(r.placedBanner?.lifeOnBlock||0):0)+lb.recoverLifeOnBlock;
  if(recovery>0){
    // Average the possible block outcomes before collapsing them into the
    // shared life pool. Recovery on an already-full blocked outcome overflows.
    const outcomes=[
      {attack:false,spell:false,chance:(1-attackBlock)*(1-spellBlock)},
      {attack:true,spell:false,chance:attackBlock*(1-spellBlock)},
      {attack:false,spell:true,chance:(1-attackBlock)*spellBlock},
      {attack:true,spell:true,chance:attackBlock*spellBlock},
    ];
    const before=u.hp;
    u.hp=outcomes.reduce((total,outcome)=>{
      const lost=damageTaken(outcome.attack?0:1,outcome.spell?0:1);
      const recovered=outcome.attack||outcome.spell?recovery:0;
      return total+outcome.chance*Math.min(u.maxHp,before-lost+recovered);
    },0);
  }else{
    const damage=damageTaken(1-attackBlock,1-spellBlock);
    if(u.energyShield>0){
      const shieldLoss=Math.min(u.energyShield,damage);
      u.energyShield-=shieldLoss;u.hp-=damage-shieldLoss;
    }else u.hp-=damage;
  }
  if(lb.esAbsorbHitPct>0&&(s.barrier||0)>0&&u.hp<beforeHp){
    const absorb=Math.min(s.barrier,(beforeHp-Math.max(u.hp,0))*lb.esAbsorbHitPct/100);
    s.barrier-=absorb;u.hp=Math.min(u.maxHp,u.hp+absorb);
  }
  // Bone Armour: the buff takes 70% of hit damage up to its pool,
  // settled before the death check so it can prevent the kill.
  if(u.boneArmourLeft>0&&s.ascSys?.boneArmourUntil>s.elapsed){
    const loss=Math.max(0,beforeHp-u.hp)+Math.max(0,beforeEnergyShield-(u.energyShield||0));
    const absorb=Math.min(u.boneArmourLeft,loss*.7);
    if(absorb>0){u.boneArmourLeft-=absorb;u.hp=Math.min(u.maxHp,u.hp+absorb);}
  }
  const hitDamage=Math.max(0,beforeHp-Math.max(u.hp,0))+Math.max(0,beforeEnergyShield-(u.energyShield||0));
  if(hitDamage>0){u.lastHitAt=s.elapsed;allyEvent(s,u,'damaged',hitDamage);}
  if(u.hp<=0)recordMinionDeath(s,r,record,u,{enemyKilled:true});
  else if(allyMode(s)==='pack'&&u.hp<=u.maxHp*.25){
    a.sacrifices++;s.playerHp=Math.min(r.maxHp,s.playerHp+r.maxHp*.08);
  }else return;
  a.units.splice(index,1);
  if(a.ready<=s.elapsed)a.ready=s.elapsed+placementDelay(a.mode,r);
}
export function restoreAllies(s){
  const a=s.allies,valid=(v,max)=>Number.isFinite(v)&&v>=0&&v<=max;
  const validLastHit=hit=>hit===null||hit&&typeof hit==='object'&&
    (hit.id===undefined||Number.isSafeInteger(hit.id)&&hit.id>0)&&
    (hit.family===undefined||typeof hit.family==='string'&&hit.family.length<=80)&&
    (hit.kind===undefined||typeof hit.kind==='string'&&hit.kind.length<=80)&&
    (hit.actor===undefined||typeof hit.actor==='string'&&hit.actor.length<=120)&&
    (hit.variant===undefined||typeof hit.variant==='string'&&hit.variant.length<=80)&&
    (hit.actionId===undefined||typeof hit.actionId==='string'&&hit.actionId.length<=120)&&
    valid(hit.at,s.elapsed)&&valid(hit.damage,Number.MAX_VALUE)&&
    ['hit','damaged','death'].includes(hit.event)&&typeof hit.dead==='boolean';
  const offeringStatKeys=['attackSpeedPct','castSpeedPct','movementSpeedPct','blockChancePct','spellBlockChancePct',
    'blockedRegenPctPerSecond','criticalStrikeChancePct','criticalStrikeMultiplier'];
  const validOffering=offering=>offering===null||offering&&typeof offering==='object'&&
    ['flesh-offering','bone-offering','spirit-offering'].includes(offering.skillId)&&
    Number.isSafeInteger(offering.corpseCount)&&offering.corpseCount>0&&offering.corpseCount<=1000&&
    valid(offering.startedAt,s.elapsed)&&offering.expiresAt>offering.startedAt&&
    valid(offering.expiresAt,offering.startedAt+86400)&&
    offeringStatKeys.every(key=>Number.isFinite(offering[key])&&offering[key]>=0&&offering[key]<=1000);
  const validAutoAction=action=>action===null||action&&typeof action==='object'&&
    AUTOMATIC_MINION_ACTIONS.has(action.skillId)&&valid(action.at,s.elapsed)&&valid(action.manaCost,10000)&&
    typeof action.target==='string'&&action.target.length<=40&&valid(action.damage,Number.MAX_VALUE)&&
    (action.corpsesConsumed===undefined||Number.isSafeInteger(action.corpsesConsumed)&&action.corpsesConsumed>0&&action.corpsesConsumed<=1000)&&
    (action.consumedUnitId===undefined||Number.isSafeInteger(action.consumedUnitId)&&action.consumedUnitId>0)&&
    (action.fallback===undefined||['player-life','enemy-target'].includes(action.fallback));
  if(a?.convocationAt!==undefined&&(!['pack','minion'].includes(a.mode)||!valid(a.convocationAt,s.elapsed)))throw Error('号召计时无效。');
  if(a?.preyReadyAt!==undefined&&!valid(a.preyReadyAt,s.elapsed+3600)||
      s.enemy?.minionPreyUntil!==undefined&&!valid(s.enemy.minionPreyUntil,s.elapsed+3600))throw Error('猎物标记计时无效。');
  if(a?.grantRecovery!==undefined){
    const record=value=>value&&typeof value==='object'&&!Array.isArray(value);
    if(!record(a.grantRecovery))throw Error('辅助召唤计时无效。');
    for(const [id,families] of Object.entries(a.grantRecovery)){
      if(!Object.hasOwn(s.gemInstances,id)||!record(families))throw Error('辅助召唤来源无效。');
      for(const [family,queue] of Object.entries(families)){
        if(!grantedFamilies.has(family)||!Array.isArray(queue)||!queue.length||queue.length>(family==='pob-support-hiveborn'?1:5)||
            !queue.every((at,i)=>valid(at,s.elapsed+3600)&&(!i||at>queue[i-1])))throw Error('辅助召唤充能无效。');
      }
    }
  }
  const validTimer=timer=>Number.isFinite(timer)&&timer>=0&&timer<(['minion','off'].includes(a.mode)?120:actionInterval[a.mode]);
  const unitIds=(Array.isArray(a?.units)?a.units:[]).map(unit=>unit?.id).filter(Number.isSafeInteger);
  if(new Set(unitIds).size!==unitIds.length||unitIds.some(id=>id>=a.nextUnitId))throw Error('随从单位编号无效。');
  const validMinion=unit=>unit&&Number.isSafeInteger(unit.id)&&unit.id>0&&typeof unit.family==='string'&&unit.family.length<=80&&
    typeof unit.kind==='string'&&unit.kind.length<=80&&(unit.actor===undefined||typeof unit.actor==='string')&&
    (unit.variant===undefined||typeof unit.variant==='string')&&
    (unit.ttl===null||valid(unit.ttl,86400))&&(unit.duration===null||valid(unit.duration,86400))&&
    Number.isFinite(unit.interval)&&unit.interval>0&&unit.interval<=120&&validTimer(unit.timer)&&
    Number.isFinite(unit.damageScale)&&unit.damageScale>=0&&unit.damageScale<=1e8&&
    Number.isFinite(unit.sourceBaseDamage)&&unit.sourceBaseDamage>=0&&unit.sourceBaseDamage<=1e12&&
    Number.isFinite(unit.baseLife)&&unit.baseLife>0&&unit.baseLife<=1e8&&
    ['melee','ranged','spell','weapon','none'].includes(unit.attackMode)&&
    unit.damageParts&&typeof unit.damageParts==='object'&&!Array.isArray(unit.damageParts)&&
    Object.entries(unit.damageParts).every(([type,value])=>['physical','fire','cold','lightning','chaos'].includes(type)&&Number.isFinite(value)&&value>=0&&value<=1e6)&&
    unit.resistances&&typeof unit.resistances==='object'&&Object.entries(unit.resistances).every(([type,value])=>['fire','cold','lightning','chaos'].includes(type)&&Number.isFinite(value)&&value>=-1&&value<=10);
  const validEquipmentSnapshot=equipment=>{
    if(equipment===undefined)return true;
    if(!equipment||typeof equipment!=='object'||Array.isArray(equipment))return false;
    const numeric=['damage','interval','accuracy','critChance','critMulti','life','hpPct','armor','energyShield','block','spellBlock'];
    if(numeric.some(key=>!valid(equipment[key],1e9))||equipment.interval<=0||equipment.interval>120||
      equipment.critChance>1||equipment.critMulti<1||equipment.block>1||equipment.spellBlock>1)return false;
    if(!Array.isArray(equipment.items)||!equipment.items.length||equipment.items.length>6||
      equipment.items.some(item=>!item||!['weapon','offhand','helmet','body','gloves','boots'].includes(item.slot)||
        typeof item.id!=='string'||item.id.length>150||typeof item.baseId!=='string'||item.baseId.length>150||
        typeof item.baseName!=='string'||item.baseName.length>80||
        item.weaponType!==null&&item.weaponType!==undefined&&typeof item.weaponType!=='string'))return false;
    if(!equipment.damageParts||Object.entries(equipment.damageParts).some(([type,value])=>
      !MINION_DAMAGE_TYPES.includes(type)||!valid(value,1))||
      Math.abs(Object.values(equipment.damageParts).reduce((sum,value)=>sum+value,0)-1)>1e-6)return false;
    for(const key of ['resistances','maximumResistances']){
      if(!equipment[key]||Object.entries(equipment[key]).some(([type,value])=>
        !['fire','cold','lightning','chaos'].includes(type)||!Number.isFinite(value)||value < -1||value>10))return false;
    }
    return equipment.global&&typeof equipment.global==='object'&&!Array.isArray(equipment.global)&&
      Object.values(equipment.global).every(value=>Number.isFinite(value)&&Math.abs(value)<=1e9);
  };
  const validMinionRuntime=unit=>{
    if(isGrantedMinion(unit)){
      if(!Object.hasOwn(s.gemInstances,unit.grantSourceId)||unit.ttl===null)return false;
      if(unit.family==='pob-support-living-lightning'){
        if(unit.actor!=='LivingLightningMinion'||!unit.conditions?.invulnerable||unit.maxHp!==1||
           !Number.isSafeInteger(unit.attacksRemaining)||unit.attacksRemaining<1||unit.attacksRemaining>6)return false;
      }else if(unit.actor!=='Hiveborn'||unit.attacksRemaining!==undefined)return false;
    }else if(unit.attacksRemaining!==undefined)return false;
    const validDivineSentinelAura=aura=>aura===undefined||
      typeof aura==='string'&&divineSentinelAuraById.has(aura);
    const actionIds=new Set([...(unit.actionRules||[]).map(action=>action.id),...(unit.special?.lowLifeActions||[]).map(action=>action.id)]);
    const validActionId=id=>id===null||id===undefined||typeof id==='string'&&id.length<=120&&actionIds.has(id);
    const validActionReady=unit.actionReadyAt===undefined||unit.actionReadyAt&&typeof unit.actionReadyAt==='object'&&!Array.isArray(unit.actionReadyAt)&&
      Object.entries(unit.actionReadyAt).every(([id,at])=>actionIds.has(id)&&valid(at,s.elapsed+3600));
    const lowLifeIds=new Set((unit.special?.lowLifeActions||[]).map(action=>action.id));
    return validEquipmentSnapshot(unit.equipmentSnapshot)&&validDivineSentinelAura(unit.divineSentinelAura)&&
      ['sourcePhysicalMore','sourceDoubleDamage','sourceCriticalChance','sourceRegenPct','sourceMovementMore']
        .every(key=>unit[key]===undefined||valid(unit[key],100))&&
      (unit.rarity===undefined||['normal','magic','rare'].includes(unit.rarity))&&
      ['move','attack','idle'].includes(unit.action)&&valid(unit.actionProgress,1)&&valid(unit.cooldown,120)&&
      validActionId(unit.queuedAction)&&validActionId(unit.onSummonAction)&&validActionReady&&
      (unit.actionCycleIndex===undefined||Number.isSafeInteger(unit.actionCycleIndex)&&unit.actionCycleIndex>=0&&unit.actionCycleIndex<=1000)&&
      (unit.actionElementIndex===undefined||Number.isSafeInteger(unit.actionElementIndex)&&unit.actionElementIndex>=0&&unit.actionElementIndex<3)&&
      Array.isArray(unit.lowLifeActionsFired)&&new Set(unit.lowLifeActionsFired).size===unit.lowLifeActionsFired.length&&
      unit.lowLifeActionsFired.every(id=>typeof id==='string'&&lowLifeIds.has(id))&&
      valid(unit.nextCorpseActionAt,s.elapsed+3600)&&valid(unit.reaperBuffUntil,s.elapsed+3600)&&
      (unit.nextConsumeAt===undefined||valid(unit.nextConsumeAt,s.elapsed+3600))&&
      (unit.recastAt===undefined||valid(unit.recastAt,s.elapsed))&&
      (unit.lastConsumedAt===undefined||valid(unit.lastConsumedAt,s.elapsed))&&
      (unit.lastConsumedId===undefined||Number.isSafeInteger(unit.lastConsumedId)&&unit.lastConsumedId>0)&&
      (unit.lastConsumedFamily===undefined||typeof unit.lastConsumedFamily==='string'&&unit.lastConsumedFamily.length<=80)&&
      Number.isSafeInteger(unit.corpsesConsumed)&&unit.corpsesConsumed>=0&&unit.corpsesConsumed<=1e9&&
      (unit.triggerReadyAt===undefined||valid(unit.triggerReadyAt,s.elapsed+3600))&&
      (unit.triggerQueued===undefined||typeof unit.triggerQueued==='boolean')&&
      valid(unit.energyShield,unit.maxEnergyShield)&&valid(unit.maxEnergyShield,1e9)&&
      valid(unit.energyShieldFromOwnerLifePct,1e6)&&valid(unit.energyShieldFlat,1e9)&&
      (unit.armor===undefined||valid(unit.armor,1e9))&&
      (unit.blockedUntil===undefined||valid(unit.blockedUntil,s.elapsed+4))&&
      (unit.spawnedAt===undefined||valid(unit.spawnedAt,s.elapsed))&&
      (unit.lastHitAt===null||unit.lastHitAt===undefined||valid(unit.lastHitAt,s.elapsed))&&
      (unit.deathActionTriggered===undefined||typeof unit.deathActionTriggered==='boolean')&&
      (unit.frenzyCharges===undefined||(unit.frenzyCharges&&
        Number.isSafeInteger(unit.frenzyCharges.count)&&
        unit.frenzyCharges.count>=0&&unit.frenzyCharges.count<=3&&
        valid(unit.frenzyCharges.until,s.elapsed+4)));
  };
  if(!a||typeof a.mode!=='string'||!Object.hasOwn(limit,a.mode)||!Array.isArray(a.units)||
    (a.targetAt!==null&&(!['pack','minion'].includes(a.mode)&&
      !(a.mode==='off'&&a.units.every(isSupportMinion))||!valid(a.targetAt,s.elapsed)))||
    (a.mode==='pack'&&a.units.length&&s.enemy&&a.targetAt!==s.enemy.startedAt)||
    (a.mode==='minion'&&a.units.length&&s.enemy&&a.targetAt!==s.enemy.startedAt)||
    (a.mode==='off'&&a.targetAt!==null&&s.enemy&&a.targetAt!==s.enemy.startedAt)||
    !valid(a.ready,s.elapsed+4)||!valid(a.recallAt,s.elapsed+12)||!valid(a.castReadyAt,s.elapsed+3600)||
    !valid(a.castCooldown,3600)||!valid(a.soulCharges,1000)||!valid(a.soulReadyAt,s.elapsed+1e8)||!valid(a.corpses,1000)||
    !Number.isSafeInteger(a.corpsesProduced)||a.corpsesProduced<0||a.corpsesProduced>1e9||
    !Number.isSafeInteger(a.corpsesConsumed)||a.corpsesConsumed<0||a.corpsesConsumed>1e9||
    !valid(a.holyRelicBoonUntil,s.elapsed+4)||!validOffering(a.offering)||
    (a.offerings!==undefined&&(!a.offerings||typeof a.offerings!=='object'||Array.isArray(a.offerings)||
      Object.entries(a.offerings).some(([id,o])=>o?.skillId!==id||!validOffering(o))))||
    !validAutoAction(a.lastAutoAction)||
    !Number.isSafeInteger(a.nextUnitId)||a.nextUnitId<1||!valid(a.damage,Number.MAX_VALUE)||
    !SPECTRE_CATALOG.some(entry=>entry.id===a.selectedSpectreId)||
    !valid(a.virulence,1000)||!valid(a.virulenceUntil,s.elapsed+3600)||!valid(a.virulenceDecayAt,s.elapsed+3600)||!validLastHit(a.lastAllyHit)||
    ![a.deaths,a.sacrifices,a.hits].every(v=>Number.isSafeInteger(v)&&v>=0)||
    (a.mode==='off'&&a.units.some(unit=>!isSupportMinion(unit)))||
    (a.mode==='pack'&&a.units.some(unit=>unit?.kind==='totem'))||
    (a.mode==='totem'&&a.units.some(unit=>unit?.family!=='support-phantasm'&&unit?.kind!=='totem'))||
    a.units.length>100||
    a.mode==='pack'&&(new Set(a.units.map(unit=>unit?.id)).size!==a.units.length||a.units.some(unit=>!Number.isSafeInteger(unit?.id)||unit.id<1))||
    a.units.some((u,index)=>!u||!Number.isSafeInteger(u.maxHp)||u.maxHp<1||u.maxHp>1e9||!valid(u.hp,u.maxHp)||!u.hp||
      (u.lastAttackAt!==null&&u.lastAttackAt!==undefined&&!valid(u.lastAttackAt,s.elapsed))||
      !validTimer(u.timer)||!valid(u.travel,a.mode==='pack' ? (index===a.units.length-1 ? .25 : .5) : ['minion','off'].includes(a.mode)?0.5:0)||
      (u.onslaughtUntil!==undefined&&!valid(u.onslaughtUntil,s.elapsed+4))||
      (u.convocationUntil!==undefined&&!valid(u.convocationUntil,s.elapsed+3600))||
      (a.mode==='minion'||isSupportMinion(u))&&(!validMinion(u)||!validMinionRuntime(u))))throw Error('随从或图腾记录无效。');
}
