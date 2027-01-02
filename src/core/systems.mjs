import {rollRareAffixCount} from '../items/generation-shape.mjs';
import {SKILLS,SUPPORTS,ZONES,FINAL_ZONE,CURRENCIES} from './data.mjs';
import {grantCurrency} from '../items/currency-wallet.mjs';
import {MAP_CATALOG} from '../data/map-data.mjs';
import {monsterBaseExperience} from '../data/monster-data.mjs';
import {expeditionArea,expeditionMods} from '../game/expedition.mjs';
import {aggregateMapMods,mapAffixCaps,mapModDef,rollMapMod,validMapModInstance} from '../game/map-risk.mjs';
import {effectiveSupports,socketInfo} from '../items/sockets.mjs';
import {equipmentStats} from '../items/equipment-stats.mjs';
import {radiusNodeEffects} from '../game/radius-jewels.mjs';
import {TREE_NODES} from './talent-tree.mjs';
import {gemRequirementReason,resolveGemLevel,gemManaCost,gemSupportManaMultiplier,gemTrainingCap} from '../skills/gem-levels.mjs';
import {GEM_LEVEL_DATA} from '../data/gem-level-data.mjs';
import {pobDamageEffectiveness} from '../skills/gem-source.mjs';
import {POB_GEM_DEFINITIONS} from '../data/pob-gem-definitions.mjs';
import {canSupport,skillFor,supportsConflict,SUPPORT_LIMIT,refreshSourceSkillEffects} from '../skills/skill-data.mjs';
import {resolvedEquipmentStats} from '../items/equipment-requirements.mjs';
import {POB_PERSISTENT_EFFECT_GEMS} from '../skills/pob-persistent-effect-rules.mjs';
import {equippedGemGroups} from '../skills/gem-loadout.mjs';
import {pobGemRuntimeProfile} from '../skills/pob-gem-runtime-profile.mjs';
import {RETALIATION_DISCARDED_IDS,effectiveGemPhaseStatus} from '../skills/gem-scope.mjs';
import {applyPobSupportSourceEffects,pobSupportRuntimeEffect} from '../skills/pob-support-runtime.mjs';
import {LOOT_TUNING} from './loot-tuning.mjs';
import {exertingWarcryCount} from '../skills/active-effects.mjs';
import {clamp} from './util.mjs';
import {allocateEntityId} from './entity-ids.mjs';
import {inspirationChargesAt,lowestResonance} from '../skills/support-state.mjs';
import {ONSLAUGHT_SUPPORT_ID,onslaughtSupportLevel} from '../skills/restored-319-gems.mjs';

export function random(s){let x=s.seed|0;x^=x<<13;x^=x>>>17;x^=x<<5;s.seed=x>>>0||1;return (s.seed>>>0)/4294967296;}
export const GEM_IDS=[...new Set([
  ...SKILLS.map(g=>g.id),
  ...SUPPORTS.map(g=>g.id).filter(id=>!RETALIATION_DISCARDED_IDS.has(id)),
  ...POB_PERSISTENT_EFFECT_GEMS.map(g=>g.id),
  ...POB_GEM_DEFINITIONS.filter(g => effectiveGemPhaseStatus(g) === 'in-scope' && !RETALIATION_DISCARDED_IDS.has(g.id)).map(g => g.id),
])];
export const newGems=()=>Object.fromEntries(GEM_IDS.map(id=>[id,{level:1,xp:0}]));
export const gemXpForLevel=level=>level>=20?0:Math.round(250*2**(level-1));
export {gemTrainingCap};
export const gemProgress=(s,id)=>s.gems?.[id]||{level:1,xp:0};
// PoB CalcOffence Point Blank distance ramp: 30% more at distance <=10,
// scaling to 0 at 35 and 30% less at 120. Returns the signed fraction.
export function pointBlankMore(distance){
  const ramp=[[10,1],[35,0],[120,-1]];
  const d=Math.max(0,distance??35);
  let factor;
  if(d<=ramp[0][0])factor=1;
  else if(d>=ramp[2][0])factor=-1;
  else{
    const [x1,y1]=d<=ramp[1][0]?ramp[0]:ramp[1];
    const [x2,y2]=d<=ramp[1][0]?ramp[1]:ramp[2];
    factor=y1+(y2-y1)*(d-x1)/(x2-x1);
  }
  return .3*factor;
}
const shieldTransfers = TREE_NODES.filter(node => node.effect === 'necromanticAegis').map(node => node.id);
const gemPassives = TREE_NODES.flatMap(node => Object.entries(node.stats)
  .filter(([key]) => key.endsWith('GemLevel')).map(([key, value]) => ({id:node.id, key, value})));
export function gemEquipmentStats(s) {
  if (!s.equipment) return {};
  const resolved=resolvedEquipmentStats(s);
  if(resolved)s={...s,equipment:resolved.activeEquipment,equipmentResolved:true};
  const stats = {block:0};
  const nodeFx = radiusNodeEffects(s);
  const active = id => s.allocated?.includes(id)
    && !nodeFx.get(id)?.suppressEffects;
  const transfer = shieldTransfers.some(active);
  equipmentStats(s, stats, false, transfer);
  for (const {id, key, value} of gemPassives) {
    if (active(id)) stats[key] = (stats[key] || 0) + value;
  }
  return stats;
}
export function gemLevelInfo(s, id = s.skillId, stats, layout) {
  const base = clamp(Math.trunc(gemProgress(s, id).level) || 1, 1, gemTrainingCap(id));
  // Curse supports socket as curse-support-*; level data keys mechanic-curse-*.
  const dataId = id?.startsWith('curse-support-') ? 'mechanic-curse-' + id.slice('curse-support-'.length) : id;
  if (!GEM_LEVEL_DATA[dataId]) return {base, bonus:0, level:base, cap:20};
  const sockets = layout ?? stats?.gemLayout ?? socketInfo(s, stats);
  // Real socketed判定 from instance-level layout: the gem is in an
  // equipped link group and not paused by suspended equipment.
  const socketed = sockets.instances?.some(entry =>
    entry.definitionId === id && entry.instanceId &&
    ['main','active','non-main'].includes(entry.status))
    ?? (sockets.mainDefinitionId === id || sockets.active.includes(id));
  const resolved = resolveGemLevel(dataId, base, stats ?? gemEquipmentStats(s), socketed);
  // Empower/Eclipse main path: linked supports raise the active gem's
  // effect level (requirements still read the body level only).
  if (id === s.skillId && sockets.mainActive !== false
    && !GEM_LEVEL_DATA[dataId]?.sourceSkillDefinition?.support) {
    const bonus = linkedActiveGemBonuses(s, stats, sockets).level;
    if (bonus) {
      resolved.bonus += bonus;
      resolved.level = Math.max(1, Math.min(resolved.cap, base + resolved.bonus));
    }
  }
  return resolved;
}
// Empower/Enhance (and Eclipse/awakened variants) read straight from the
// linked supports' PoB level rows, so the main skill path and the PoB
// preview path can never disagree. Grant-sourced supports count too.
export function linkedActiveGemBonuses(s, stats, layout) {
  const sockets = layout ?? stats?.gemLayout ?? socketInfo(s, stats);
  let level = 0, quality = 0;
  for (const id of effectiveSupports(s, sockets)) {
    if (id === s.skillId) continue;
    const row = GEM_LEVEL_DATA[id]?.sourceLevelRows;
    if (!row?.length) continue;
    const source = supportSource(s, id, stats, sockets);
    if (!source) continue;
    const values = row[Math.min(row.length, Math.max(1, source.level)) - 1]?.statValues ?? {};
    level += values['supported_active_skill_gem_level_+'] || 0;
    quality += values['supported_active_skill_gem_quality_%'] || 0;
  }
  return {level, quality};
}
export function effectiveGemQuality(s, id = s.skillId, stats, layout) {
  const base = Math.max(0, Math.trunc(s.gemQuality?.[id]) || 0);
  if (id !== s.skillId) return base;
  return base + linkedActiveGemBonuses(s, stats, layout).quality;
}
export const effectiveGemLevel = (s, id, stats, layout) => gemLevelInfo(s, id, stats, layout).level;
// Compare trained gems after level modifiers with the fixed level on the item.
// Ties keep the trained gem and its quality. An affix never borrows either.
export function supportSource(s, id, stats, layout = stats?.gemLayout ?? socketInfo(s, stats)) {
  const manual = layout.active.includes(id);
  let best = null;
  if (manual) {
    const info = gemLevelInfo(s, id, stats, layout);
    best = {...info, kind:'manual'};
  }
  for (const grant of layout.grants) {
    if (grant.id !== id || grant.reason || grant.appliesToMain === false) continue;
    const cap = GEM_LEVEL_DATA[id].cap;
    const level = clamp(grant.level, 1, cap);
    if (!best || level > best.level) {
      best = {base:level, bonus:0, level, cap, kind:'affix', grant};
    }
  }
  return best;
}
export function supportManaCount(s, layout = socketInfo(s)) {
  return effectiveSupports(s, layout).length;
}
export function gemCostInfo(s, stats, layout) {
  const attributes = stats ?? gemEquipmentStats(s);
  const sockets = layout ?? stats?.gemLayout ?? socketInfo(s, attributes);
  const base = gemManaCost(s.skillId, effectiveGemLevel(s, s.skillId, attributes, sockets));
  let multiplier = 1;
  for (const id of effectiveSupports(s, sockets)) {
    const source = supportSource(s, id, attributes, sockets);
    multiplier *= gemSupportManaMultiplier(id, source.level);
  }
  // CalcOffence.lua floors the product to four decimals before the base cost.
  // Common.lua adds 0.0001 before flooring to avoid binary precision artifacts.
  multiplier = Math.floor(multiplier * 1e4 + .0001) / 1e4;
  return {base, multiplier, cost:Math.floor(base * multiplier)};
}
export function minionReservation(s, stats, layout) {
  const skill=skillFor(s);
  const source=GEM_LEVEL_DATA[skill?.effects?.minion?.levelDataId];
  if(!source?.manaReservationPercents&&!source?.lifeReservationPercents)return {manaPercent:0,lifePercent:0};
  const index=effectiveGemLevel(s,skill.id,stats,layout)-1;
  const multiplier=gemCostInfo(s,stats,layout).multiplier;
  const skitterbotsEfficiency=skill.id==='summon-skitterbots'
    ?1+(stats?.skitterbotsReservationEfficiency||0):1;
  return {
    manaPercent:(source.manaReservationPercents?.[index]||0)*multiplier/skitterbotsEfficiency,
    lifePercent:(source.lifeReservationPercents?.[index]||0)*multiplier,
    aura:skill.effects.minion.supportCompatibility?.sourceTags?.includes('aura')||false,
  };
}
export function linkedGemLevel(s, id, stats) {
  const layout = stats?.gemLayout ?? socketInfo(s, stats);
  if (!layout.grants.length) return layout.active.includes(id) ? gemLevelInfo(s, id, stats, layout) : null;
  return supportSource(s, id, stats, layout);
}
export function gemDamageMultiplier(s, id = s.skillId, stats) {
  const {base, level} = gemLevelInfo(s, id, stats);
  const power = GEM_LEVEL_DATA[id]?.power;
  // Only the relative PoB gain from equipment +gem levels. Trained level
  // and quality scale through the gem's own 3.19 level rows / quality
  // stats; there is no per-level or per-quality damage bonus (2026-12-30).
  return power ? power[level - 1] / power[base - 1] : 1;
}
function damageScaleAtLevel(level, source) {
  const steps=clamp(Math.trunc(level??1),1,100)-1;
  return pobDamageEffectiveness(steps,source.effectiveness,source.increment);
}
function damageScale(s, source, index) {
  return damageScaleAtLevel(s.actorLevel??source.requirements[index],source);
}
const sourceProfileCache=new Map();
export function nativeSkillDamage(s,skill=skillFor(s),stats,part){
  if (!skill?.effects.damageBase) return null;
  const source = GEM_LEVEL_DATA[skill.id];
  const index = effectiveGemLevel(s, skill.id, stats) - 1;
  if (skill.effects.damageBase === 'pob-gem-level-rows' && source?.sourceLevelRows) {
    const level=Math.max(1,Math.min(source.sourceLevelRows.length,index+1));
    const quality=effectiveGemQuality(s,skill.id,stats);
    // Early skills: conversion/repeat/chances in skill.effects must match
    // this gem level/quality for the engine reads later in this pass.
    refreshSourceSkillEffects(skill,level,quality);
    const actorLevel=clamp(Math.trunc(s.actorLevel??source.sourceLevelRows[level-1].levelRequirement??1),1,100);
    const cacheKey=[skill.id,level,quality,actorLevel].join(':');
    let profile=sourceProfileCache.get(cacheKey);
    if(!profile){
      profile=pobGemRuntimeProfile(skill.id,{level,quality,actorLevel});
      sourceProfileCache.set(cacheKey,profile);
    }
    const hitParts={physical:0,fire:0,cold:0,lightning:0,chaos:0};
    const hitSpreads={physical:0,fire:0,cold:0,lightning:0,chaos:0};
    for(const range of profile.damage.hitRanges){
      if(range.status!=='present'||!Number.isFinite(range.minimum)||!Number.isFinite(range.maximum))continue;
      hitParts[range.damageType]+=(range.minimum+range.maximum)/2;
      hitSpreads[range.damageType]+=(range.maximum-range.minimum)/2;
    }
    // Pyroclast Mine of Sabotage repeats the same two stat names. The named
    // lookup holds its projectile pair, while the first pair is the blast.
    if (part === 'mine-initial' && skill.id === 'pob-pyroclast-mine-alt-x') {
      const row = source.sourceLevelRows[level - 1];
      const effectiveness = profile.damage.nativeEffectiveness.resolvedValue;
      const [min, max] = row.values.slice(0, 2).map(value => Math.floor(value * effectiveness + .5));
      hitParts.fire = (min + max) / 2;
      hitSpreads.fire = (max - min) / 2;
    }
    const addedDamageEffectiveness=profile.damage.addedDamageEffectiveness;
    // Skill-granted flat added damage (Smite lightning) is a level row, not
    // a hitRange; mirror buildHit so stat estimates include it.
    for(const type of ['physical','fire','cold','lightning','chaos']){
      const minimum=profile.stats.merged['minimum_added_'+type+'_damage_from_skill'];
      const maximum=profile.stats.merged['maximum_added_'+type+'_damage_from_skill'];
      if(Number.isFinite(minimum)&&Number.isFinite(maximum)){
        const scale=addedDamageEffectiveness.status==='present'?addedDamageEffectiveness.value:1;
        hitParts[type]+=(minimum+maximum)/2*scale;
        hitSpreads[type]+=(maximum-minimum)/2*scale;
      }
    }
    const hit=Object.values(hitParts).reduce((sum,value)=>sum+value,0);
    const dot=profile.damage.damageOverTime.reduce((sum,row)=>sum+(row.damagePerSecond||0),0);
    const isAttack=profile.skillTypes.includes('Attack');
    const degenerationOnly=profile.skillTypes.includes('DegenOnlySpellDamage') &&
      !isAttack && !profile.skillTypes.includes('Damage') && profile.damage.hitRanges.length===0;
    // A degeneration-only spell has no hit to receive added damage.
    const addedEffectiveness=degenerationOnly ? 0 :
      (addedDamageEffectiveness.status==='present' ? addedDamageEffectiveness.value : 1);
    const sourceFields=profile.sourceEvidence.sourceLevelRow.sourceFields ?? {};
    const weaponMultiplier=sourceFields.baseMultiplier ?? sourceFields.damageEffectiveness ?? 1;
    if (isAttack && profile.damage.hitRanges.length === 0) {
      return {hit:null,spread:0,hitParts,hitSpreads,dot,resolvedStats:profile.stats.merged,
        weaponMultiplier,addedEffectiveness};
    }
    return {hit,spread:hitSpreads.physical,hitParts,hitSpreads,dot,resolvedStats:profile.stats.merged,
      weaponMultiplier:isAttack ? weaponMultiplier : 1,
      addedEffectiveness};
  }
  const sourceLevel = skill.effects.damageBase === 'pob-gem-level-rows'
    ? source.requirements[index]
    : s.actorLevel??source.requirements[index];
  const effectiveness = damageScaleAtLevel(sourceLevel, source);
  const hit = source.min ? (Math.round(effectiveness*source.min[index])+Math.round(effectiveness*source.max[index]))/2 : null;
  const hitParts = hit === null ? undefined : {physical:0,fire:0,cold:0,lightning:0,chaos:0};
  if (hitParts) {
    const type = skill.effects.damageType ?? (skill.tags.includes('混沌') ? 'chaos' :
      skill.tags.includes('火焰') ? 'fire' : skill.tags.includes('冰霜') ? 'cold' :
        skill.tags.includes('闪电') ? 'lightning' : 'physical');
    hitParts[type] = hit;
  }
  return {
    hit,
    spread:source.min?(Math.round(effectiveness*source.max[index])-Math.round(effectiveness*source.min[index]))/2:0,
    hitParts,
    dot:source.dot?Math.round(effectiveness*source.dot[index])/60:0,
    addedEffectiveness:source.addedDamageEffectiveness[index],
  };
}
export const activeSupportIds = s=>(s.supports||[]).filter(id=>canSupport(SUPPORTS.find(g=>g.id===id),skillFor(s)));
export function grantGemXp(s,xp,stats){
  xp = Math.floor(xp * (1 + Math.max(0, stats?.gemExperiencePct || 0)));
  const layout = stats?.gemLayout ?? socketInfo(s,stats);
  const groups = equippedGemGroups(s);
  const active = groups.flatMap(group => group.active).filter(member => member.instance && member.definition);
  const supports = groups.flatMap(group => group.supports).filter(member => member.instance && member.definition);
  const persistent = groups.flatMap(group => group.persistent).filter(member => member.instance && member.definition);
  const awards = new Map();
  for (const member of active) awards.set(member.instance.id, {member, factor:1});
  for (const member of supports) {
    if (!awards.has(member.instance.id)) awards.set(member.instance.id, {member, factor:1});
  }
  for (const member of persistent) {
    if (!awards.has(member.instance.id)) awards.set(member.instance.id, {member, factor:1});
  }
  const leveled = [];
  for (const {member, factor} of awards.values()) {
    const instance = member.instance;
    const id = member.definition.id;
    const trainingCap = gemTrainingCap(id);
    if (instance.level >= trainingCap) {
      instance.xp = 0;
      continue;
    }
    instance.xp += Math.floor(xp * factor);
    while (instance.level < trainingCap && instance.xp >= gemXpForLevel(instance.level)) {
      if (gemRequirementReason(s,id,stats,instance.level + 1)) {
        instance.xp = gemXpForLevel(instance.level);
        break;
      }
      instance.xp -= gemXpForLevel(instance.level);
      instance.level++;
      leveled.push(id);
    }
    if (instance.level === trainingCap) instance.xp = 0;
    if (s.gems?.[id]) s.gems[id] = {level:instance.level,xp:instance.xp};
    if (s.gemQuality && Object.hasOwn(s.gemQuality,id)) {
      s.gemQuality[id] = instance.quality + (member.qualityBonus || 0);
    }
  }
  return [...new Set(leveled)];
}
const gemQuality=(s,id)=>clamp(Math.trunc(s.gemQuality?.[id])||0,0,30);
// Hand-authored supports settle through the switch in supportBonuses
// and must NOT also run the PoB source-effect track (double count).
// This list and the switch cases are one declaration: the regression
// test tests/support-dual-track.test.mjs scans both and fails on any
// drift (case without list entry double-counts, list entry without a
// case suppresses the PoB track with no hand-authored effect).
export const HAND_AUTHORED_SUPPORT_IDS = [

  'haste','precision','guard','leech','projectiles','force','phys-to-light','cold-to-fire',
  'void-manip','added-chaos','combustion','burning-damage','hypothermia','deadly-ailments',
  'unbound-ailments','vile-toxins','crit-damage','faster-casting','minion-damage','minion-life',
  'minion-speed','elemental-army','divine-sentinel','summon-phantasm','feeding-frenzy','predator',
  'meat-shield','infernal-legion','fresh-meat','more-duration','less-duration','melee-physical',
  'controlled','brutality','elemental-focus','added-fire','added-lightning',
  'poison-support','bleed-support','swift-affliction','echo','multistrike','culling','fortify',
  ONSLAUGHT_SUPPORT_ID,
];
const handAuthoredSupportIds = new Set(HAND_AUTHORED_SUPPORT_IDS);
// poe-calctools.lua:194-199 truncates each quality stat before adding it.
const qualityInc=(quality,perQuality=.5)=>Math.trunc(perQuality*quality)/100;
function addedGemDamage(s, source, index) {
  const scale = damageScale(s, source, index);
  return {min:Math.round(scale * source.min[index]), max:Math.round(scale * source.max[index])};
}
// Real conditional state for support stat rules (batch 5). Every
// condition key in pob-support-stat-rules reads live combat state here;
// a missing key used to silently zero the line (Bloodlust vs bleeding,
// Inspiration charges, Trinity resonance, Executioner vs low life...).
export function supportConditionContext(s, stats) {
  const e = s.enemy;
  const alive = Boolean(e && e.hp > 0);
  const ailment = kind => alive && (e.ailments || []).some(a =>
    a.kind === kind && a.remaining > 0 && a.rate > 0);
  const fullLife = stats?.fullLife || stats?.maxHp || 0;
  const leeching = pool => (s.leech?.[pool] || []).some(i =>
    i.remaining > 1e-9 && i.rate > 1e-9 && i.time > 1e-9);
  const elusiveUntil = s.elusiveUntil || 0;
  return {
    permanentMinions:(s.allies?.units??[]).filter(u=>u.hp>0).length,
    minionCount:(s.allies?.units??[]).filter(u=>u.hp>0).length,
    exertingWarcries:exertingWarcryCount(s),
    frenzyCharges:s.charges?.stacks?.frenzy?.length||0,
    powerCharges:s.charges?.stacks?.power?.length||0,
    enduranceCharges:s.charges?.stacks?.endurance?.length||0,
    intensity:Math.min(s.intensityStacks||0,3+(stats?.maxIntensityBonus||0)),
    arcaneSurge:(s.arcaneSurgeUntil||0)>s.elapsed
      ?1+(stats?.arcaneSurgeEffectPct||0)+((s.arcaneSurgeEffectUntil||0)>s.elapsed?s.arcaneSurgeEffectBonus||0:0):0,
    bleeding:ailment('bleed') ? 1 : 0,
    burning:(ailment('ignite') || ailment('burn')) ? 1 : 0,
    chilled:alive && e.chillTime > 0 ? 1 : 0,
    enemyLowLife:alive && e.hp <= e.maxHp * .5 ? 1 : 0,
    poisonStacks:alive ? (e.ailments || []).filter(a =>
      a.kind === 'poison' && a.remaining > 0 && a.rate > 0).length : 0,
    inspirationCharges:inspirationChargesAt(s),
    lowestResonance:lowestResonance(s, 'resonance'),
    lowestUnholyResonance:lowestResonance(s, 'unholyResonance'),
    lowLife:stats?.countAsLowLife || (fullLife > 0 && s.playerHp <= fullLife * .5) ? 1 : 0,
    maxLife:fullLife,
    fullEnergyShield:(stats?.barrierMax || 0) > 0 && (s.barrier || 0) >= stats.barrierMax ? 1 : 0,
    leechingLife:leeching('life') ? 1 : 0,
    leechingMana:leeching('mana') ? 1 : 0,
    leechingEnergyShield:leeching('energyShield') ? 1 : 0,
    rage:s.rage?.value || 0,
    ward:(s.wardBrokenUntil || 0) <= s.elapsed ? stats?.ward || 0 : 0,
    elusive:elusiveUntil > s.elapsed ? 1 : 0,
    elusiveScale:elusiveUntil > s.elapsed
      ? Math.max(0, (s.elusivePeak || 1) - .2 * (s.elapsed - (s.elusiveAt || s.elapsed))) : 0,
    lifetap:(s.lifetapUntil || 0) > s.elapsed ? 1 : 0,
    innervated:(s.innervatedUntil || 0) > s.elapsed ? 1 : 0,
    trauma:(s.traumaEnds || []).filter(end => end > s.elapsed).length,
    momentum:s.momentumStacks || 0,
    channelling:s.channelSkillId && (s.channelSeconds || 0) > 0 ? 1 : 0,
    // The player is never dead while their supports settle (Cast on
    // Death's while-dead lines stay conditional, never auto-applied).
    dead:false,
    channelMs:Math.floor((s.channelSeconds || 0) * 1000),
    instant:skillFor(s)?.tags?.includes('瞬发') ? 1 : 0,
    consumedCorpseRecently:s.elapsed - (s.recent?.consumeCorpse ?? -99) <= 4 ? 1 : 0,
    unreservedMana:Math.max(0, (stats?.manaCap ?? stats?.maxMana ?? 0)),
    reservedMana:Math.max(0, (stats?.maxMana ?? 0) - (stats?.manaCap ?? stats?.maxMana ?? 0)),
    maxMana:stats?.maxMana ?? 0,
    // Point Blank reads the real enemy distance; no enemy is the
    // neutral 35-unit point, never the close-range maximum.
    pointBlankMore:1 + pointBlankMore(alive ? e.distance ?? 35 : 35),
    closeCombatScale:alive ? Math.max(0, Math.min(1, 1 - ((e.distance ?? 5) - 5) / 35)) : 0,
    keystones:(s.allocated || []).filter(id =>
      TREE_NODES.find(node => node.id === id)?.kind === 'keystone').length,
  };
}
export function supportConditionSignature(s, stats) {
  const c = supportConditionContext(s, stats);
  return [c.bleeding,c.burning,c.chilled,c.enemyLowLife,
    Math.min(20,c.poisonStacks),c.inspirationCharges,
    Math.floor(c.lowestResonance/5),c.lowestResonance>=25?1:0,
    Math.floor(c.lowestUnholyResonance/10),c.lowestUnholyResonance>=25?1:0,
    c.lowLife,c.fullEnergyShield,c.leechingLife,c.leechingMana,
    c.leechingEnergyShield,Math.floor(c.rage/10),c.elusive,
    Math.round(c.pointBlankMore*20),c.trauma,c.momentum,
    c.consumedCorpseRecently,
    // Charge counts, Intensity, Arcane Surge, Lifetap, Innervate,
    // close-combat distance and channelling all feed conditional
    // support lines; without them the cache served stale bonuses.
    c.frenzyCharges,c.powerCharges,c.enduranceCharges,c.intensity,
    Math.round(c.arcaneSurge*20),c.lifetap,c.innervated,
    Math.round(c.closeCombatScale*20),c.channelling,c.dead?1:0].join(',');
}
const supportBonusCache=new WeakMap();
export function supportBonuses(s, stats, excludeId){
  // Only resolved stats carry a matching immutable link projection.
  // A caller-supplied attribute bag can be reused after sockets change.
  const cacheable = Boolean(stats?.gemLayout) && !excludeId;
  const conditionSignature = cacheable
    ? supportConditionSignature(s, stats) : null;
  if(cacheable){
    const hit=supportBonusCache.get(s);
    if(hit&&hit.stats===stats&&hit.elapsed===s.elapsed
      &&hit.conditionSignature===conditionSignature)return hit.bonuses;
  }
  const b={
    damage:1,speed:1,hp:1,crit:0,baseCritChance:0,multi:0,critMore:1,leech:0,durationMore:1,durationIncreased:0,ailmentDurationMore:1,ailmentDurationIncreased:0,
    repeat:1,repeatMultipliers:[1],repeatKind:null,poisonChance:0,poisonRate:1,bleedChance:0,bleedMore:1,
    bleedPhysicalMore:1,poisonPhysicalMore:1,meleeAilmentMore:1,ailmentPhysicalMore:1,ailmentMore:1,dotMore:1,duration:1,
    elementalFocus:0,culling:0,cullRecovery:0,fortify:0,fortifyDuration:1,hitMore:1,
    physicalToFire:0,addedPhysical:{min:0,max:0},addedFire:{min:0,max:0},addedCold:{min:0,max:0},addedLightning:{min:0,max:0},addedChaos:{min:0,max:0},
    meleePhysicalMore:1,meleePhysicalIncreased:0,
    increased:{all:0,physical:0,elemental:0,spell:0,melee:0,projectile:0,fire:0,cold:0,lightning:0,chaos:0,dot:0,poison:0,bleed:0,ignite:0,area:0,attack:0,channel:0},
    more:{physical:1,elemental:1,spell:1,melee:1,fire:1,cold:1,lightning:1,chaos:1},brutality:0,
    // speed / on-hit / conditional
    // Faster Attacks / Faster Casting are INCREASED speed: fractions
    // that join the attackSpeed/castSpeed pool, not separate factors.
    attackSpeed:0,castSpeed:0,projectileMore:1,lifeOnHit:0,fullLifeMore:1,ruthless:0,ruthlessAilment:0,ruthlessPeriod:0,ruthlessStunMs:0,
    // conversion / typed
    physicalToLightning:0,coldToFire:0,extraPhysLightning:0,extraColdFire:0,voidManip:0,moreTyped:{fire:1,cold:1,lightning:1,chaos:1},
    // ailments
    igniteMore:1,igniteChance:0,combustionFireResist:0,chilledMore:1,poisonMore:1,poisonHitMorePerStack:0,poisonHitStackLimit:0,ailmentDuration:1,
    additionalProjectiles:0,areaOfEffectPct:0,sourceEffects:[],
    minionSupport:{
      damageMore:1,lifeMore:1,damagePct:0,lifePct:0,attackSpeed:0,castSpeed:0,movementSpeed:0,
      elementalResistance:0,maximumElementalResistance:0,elementalDamageMore:1,exposureOnHitChance:0,
      phantasm:{killChance:0,rareUniqueHitChance:0,limit:0,physicalDamageMinPerActive:0,physicalDamageMaxPerActive:0,durationMs:0,ownsGhosts:false},
      feedingFrenzy:{chanceOnHit:0,durationMs:0,damageMore:1,movementSpeed:0,attackSpeed:0,castSpeed:0,largerAggroRadius:false},
      predator:{focusedTargetDamageMore:1,focusCurrentTarget:false},
      meatShield:{damageTakenMore:1,nearbyDamageMore:1,tauntChance:0,defensive:false,physicalReductionPct:0},
      infernalLegion:{selfBurnLifePerSecond:0,areaFireDamagePerSecond:0,burningRadiusBonus:0,fireDamageTakenPct:0},
      divineSentinel:{areaOfEffectPct:0,auraPool:[]},
      freshMeat:{durationPctOfSummonDuration:0,maxDurationMs:0,criticalStrikeChancePctPoints:0,criticalStrikeMultiplierPct:0,adrenalineDamage:0,adrenalineSpeed:0,adrenalinePhysicalDamageReduction:0},
      criticalStrikeChancePct:0,
    },
  };
  const layout = stats?.gemLayout ?? socketInfo(s, stats);
  const linked = effectiveSupports(s, layout);
  if (linked.length && !stats) stats = gemEquipmentStats(s);
  for (const id of linked) {
    if (id === excludeId) continue;
    const {kind, level:lv} = supportSource(s, id, stats, layout);
    const quality = kind === 'affix' ? 0 : gemQuality(s, id);
    const q = qualityInc(quality);
    const source = GEM_LEVEL_DATA[id];
    const index = lv - 1;
    const value = source?.values?.[0][index];
    const percent = value / 100;
    switch(id){
      case 'haste':b.attackSpeed+=percent+q;break; // quality: attack speed
      // Increased Critical Strikes: +1% increased crit per 1% quality.
      case 'precision':
        // +2% base crit (200 permyriad) plus increased crit; quality is
        // increased crit too. No generic increased damage anywhere.
        b.crit+=percent+qualityInc(quality,1);
        b.baseCritChance+=source.constantStats['additional_base_critical_strike_chance']/10000;break;
      case 'guard':b.lifeOnHit+=value+Math.trunc(quality*.5);break;
      case 'leech':b.fullLifeMore*=1+percent;b.increased.all+=q;break;
      case 'projectiles': // Faster Projectiles: increased damage + speed, not more
        b.increased.projectile+=percent;
        b.projectileSpeedPct=(b.projectileSpeedPct||0)
          +source.sourceLevelRows[index].statValues['base_projectile_speed_+%']/100+q;
        break;
      case 'force':
        // Ruthless: every 3rd hit more damage AND more bleeding from
        // that hit, stun duration overridden; quality is attack damage.
        b.ruthless=percent;b.ruthlessAilment=source.sourceLevelRows[index].statValues['support_ruthless_blow_bleeding_damage_from_melee_hits_+%_final']/100;
        b.ruthlessPeriod=source.constantStats['support_ruthless_big_hit_max_count'];
        b.ruthlessStunMs=source.constantStats['support_ruthless_big_hit_stun_base_duration_override_ms'];
        b.increased.attack+=q;break;
      case 'phys-to-light':
        // Level row is gain-as-extra; the constant 50% is the conversion.
        // Quality raises both physical and lightning increased damage.
        b.extraPhysLightning+=percent;
        b.physicalToLightning+=source.constantStats['skill_physical_damage_%_to_convert_to_lightning']/100;
        b.increased.physical+=q;b.increased.lightning+=q;break;
      case 'cold-to-fire':
        b.extraColdFire+=percent;
        b.coldToFire+=source.constantStats['skill_cold_damage_%_to_convert_to_fire']/100;
        b.increased.cold+=q;b.increased.fire+=q;break;
      case 'void-manip':b.more.chaos*=1+percent;b.voidManip=1;b.increased.chaos+=q;break;
      case 'added-chaos':{
        const added=addedGemDamage(s, source, index);
        b.addedChaos.min+=added.min;b.addedChaos.max+=added.max;b.increased.chaos+=q;break;
      }
      case 'combustion':
        b.igniteChance+=source.constantStats['base_chance_to_ignite_%']/100;
        b.combustionFireResist=source.constantStats['ignites_apply_fire_resistance_+']/100;
        b.more.fire*=1+percent;b.increased.fire+=q;break;
      case 'burning-damage':b.igniteMore*=1+percent;b.increased.ignite+=q;break; // quality: burn damage
      case 'hypothermia':
        b.chilledMore*=1+percent;
        b.dotTyped={...(b.dotTyped||{}),cold:(b.dotTyped?.cold??1)*(1+percent)};
        b.chill={...(b.chill||{}),durationPct:(b.chill?.durationPct||0)+qualityInc(quality,1.5)};
        if(s.enemy?.chillTime>0)b.freezeChance=(b.freezeChance||0)+.2;
        break;
      case 'deadly-ailments':b.hitMore*=.2;b.ailmentMore*=1+percent;b.increased.dot+=q;break;
      case 'unbound-ailments':
        b.ailmentMore*=1+percent;
        b.ailmentDurationIncreased+=source.values[1][index]/100+q;
        b.nonDamagingAilmentEffect=(b.nonDamagingAilmentEffect||0)+source.values[1][index]/100;
        break;
      case 'vile-toxins':b.poisonMore*=1+percent;b.poisonHitMorePerStack+=.05;b.poisonHitStackLimit=source.values[1][index];b.increased.poison+=qualityInc(quality,1);break; // quality: 1% poison damage per point
      case 'crit-damage':b.multi+=percent+q;break; // quality: crit multiplier
      case 'faster-casting':b.castSpeed+=percent+q;break; // quality: cast speed
      case 'minion-damage':
        b.minionSupport.damageMore*=1+percent;
        b.minionSupport.lifeMore*=1+source.constantStats['support_minion_damage_minion_life_+%_final']/100;
        b.minionSupport.damagePct+=qualityInc(quality,source.qualityStats['minion_damage_+%']);
        break;
      case 'minion-life':
        b.minionSupport.lifeMore*=1+percent;
        b.minionSupport.lifePct+=qualityInc(quality,source.qualityStats['minion_maximum_life_+%']);
        break;
      case 'minion-speed':
        b.minionSupport.movementSpeed+=percent+qualityInc(quality,source.qualityStats['minion_movement_speed_+%']);
        b.minionSupport.attackSpeed+=source.values[1][index]/100;
        b.minionSupport.castSpeed+=source.values[2][index]/100;
        break;
      case 'elemental-army':
        b.minionSupport.elementalResistance+=source.values[0][index]/100;
        b.minionSupport.maximumElementalResistance+=source.values[1][index]/100+qualityInc(quality,source.qualityStats['minion_maximum_all_elemental_resistances_%']);
        b.minionSupport.elementalDamageMore*=1+source.values[2][index]/100;
        b.minionSupport.exposureOnHitChance+=source.constantStats['minions_inflict_exposure_on_hit_%_chance']/100;
        break;
      case 'divine-sentinel':
        b.minionSupport.lifePct+=qualityInc(quality,source.qualityStats['minion_maximum_life_+%']);
        b.minionSupport.divineSentinel={
          areaOfEffectPct:source.values[0][index],
          auraPool:source.divineSentinelAuras,
        };
        break;
      case 'summon-phantasm':
        b.minionSupport.phantasm.killChance+=percent+qualityInc(quality,source.qualityStats['chance_to_summon_support_ghost_on_killing_blow_%']);
        b.minionSupport.phantasm.rareUniqueHitChance+=source.constantStats['chance_to_summon_support_ghost_on_hitting_rare_or_unique_%']/100;
        b.minionSupport.phantasm.limit=Math.max(b.minionSupport.phantasm.limit,source.values[1][index]);
        b.minionSupport.phantasm.physicalDamageMinPerActive+=source.values[2][index];
        b.minionSupport.phantasm.physicalDamageMaxPerActive+=source.values[3][index];
        b.minionSupport.phantasm.durationMs=Math.max(b.minionSupport.phantasm.durationMs,source.constantStats['support_ghost_base_duration']);
        b.minionSupport.phantasm.ownsGhosts=source.constantFlags.includes('skill_can_own_support_ghosts');
        break;
      case 'feeding-frenzy':
        b.minionSupport.feedingFrenzy.chanceOnHit+=percent;
        // Quality extends the Frenzy buff (+50ms per point); it is not
        // unconditional minion movement speed.
        b.minionSupport.feedingFrenzy.durationMs=Math.max(b.minionSupport.feedingFrenzy.durationMs,
          source.values[1][index]+Math.trunc(quality*source.qualityStats['puppet_master_base_duration_ms']));
        b.minionSupport.feedingFrenzy.movementSpeed+=.1;
        b.minionSupport.feedingFrenzy.attackSpeed+=.1;
        b.minionSupport.feedingFrenzy.castSpeed+=.1;
        b.minionSupport.feedingFrenzy.damageMore*=1.1;
        b.minionSupport.feedingFrenzy.largerAggroRadius=source.constantFlags.includes('minion_larger_aggro_radius');
        break;
      case 'predator':
        b.minionSupport.damageMore*=1+source.values[1][index]/100;
        b.minionSupport.damagePct+=qualityInc(quality,source.qualityStats['minion_damage_+%']);
        b.minionSupport.predator.focusedTargetDamageMore*=1+source.values[0][index]/100;
        b.minionSupport.predator.focusCurrentTarget=source.constantFlags.includes('support_minion_use_focussed_target');
        break;
      case 'meat-shield':
        b.minionSupport.meatShield.damageTakenMore*=1+source.values[0][index]/100;
        // 3.19 quality: minions gain additional physical damage reduction.
        b.minionSupport.meatShield.physicalReductionPct+=qualityInc(quality,source.qualityStats['minion_additional_physical_damage_reduction_%']??0);
        b.minionSupport.meatShield.nearbyDamageMore*=1+source.values[1][index]/100;
        b.minionSupport.movementSpeed+=source.values[2][index]/100;
        b.minionSupport.meatShield.tauntChance+=source.constantStats['minion_chance_to_taunt_on_hit_%']/100;
        b.minionSupport.meatShield.defensive=source.constantFlags.includes('minions_are_defensive');
        break;
      case 'infernal-legion':{
        // Area burn is an effectiveness-interpolated (type 3) stat: the
        // raw per-minute row scales by the CalcTools curve at the gem's
        // requirement level (or actor override), then rounds, /60.
        const definition=source.sourceSkillDefinition;
        const scale=damageScale(s,{effectiveness:definition.baseEffectiveness.value,
          increment:definition.incrementalEffectiveness.value,requirements:source.requirements},index);
        b.minionSupport.infernalLegion.selfBurnLifePerSecond=source.constantStats['minion_fire_damage_%_of_maximum_life_taken_per_minute']/6000;
        b.minionSupport.infernalLegion.areaFireDamagePerSecond+=Math.round(source.values[0][index]*scale)/60;
        b.minionSupport.infernalLegion.burningRadiusBonus+=source.values[1][index];
        // Quality: minions take less fire damage (-1% per point).
        b.minionSupport.infernalLegion.fireDamageTakenPct+=qualityInc(quality,source.qualityStats['minion_fire_damage_taken_+%']);
        break;
      }
      case 'fresh-meat':
        b.minionSupport.freshMeat.durationPctOfSummonDuration=source.constantStats['support_recent_minions_effect_duration_is_%_summon_duration']/100;
        b.minionSupport.freshMeat.maxDurationMs=source.constantStats['support_recent_minions_max_effect_duration_ms'];
        b.minionSupport.freshMeat.criticalStrikeChancePctPoints=source.values[0][index]/100;
        b.minionSupport.freshMeat.criticalStrikeMultiplierPct=source.values[1][index];
        b.minionSupport.freshMeat.adrenalineDamage=1;
        b.minionSupport.freshMeat.adrenalineSpeed=.25;
        b.minionSupport.freshMeat.adrenalinePhysicalDamageReduction=.1;
        b.minionSupport.criticalStrikeChancePct+=qualityInc(quality,source.qualityStats['minion_critical_strike_chance_+%']);
        break;
      case 'more-duration':b.durationIncreased+=percent+q;break;
      case 'less-duration':b.durationMore*=1+percent+qualityInc(quality,-.5);b.damage*=1+source.values[1][index]/100;break;
      case 'melee-physical':{
        const more=1+percent;
        b.more.physical*=more;b.bleedPhysicalMore*=more;b.poisonPhysicalMore*=more;
        b.meleePhysicalMore*=more;b.meleePhysicalIncreased+=q;
        b.speed*=.9;b.increased.physical+=q;break;
      }
      case 'controlled':b.more.spell*=1+percent;b.critMore*=.2;b.increased.spell+=q;break;
      case 'brutality':b.more.physical*=1+percent;b.ailmentPhysicalMore*=1+percent;b.increased.physical+=q;b.brutality=1;break;
      case 'elemental-focus':b.more.elemental*=1+percent;b.increased.elemental+=q;b.elementalFocus=1;break;
      case 'added-fire':b.physicalToFire+=percent;b.increased.fire+=q;break;
      case 'added-lightning':{
        const added=addedGemDamage(s, source, index);
        b.addedLightning.min+=added.min;b.addedLightning.max+=added.max;
        b.increased.lightning+=q;break;
      }
      case 'poison-support':{
        b.poisonChance+=.4;b.increased.poison+=q;
        const added=addedGemDamage(s, source, index);
        b.addedChaos.min+=added.min;b.addedChaos.max+=added.max;break;
      }
      case 'bleed-support':{
        b.bleedChance+=source.constantStats['bleed_on_hit_with_attacks_%']/100;
        b.bleedMore*=1+percent;b.increased.bleed+=q;
        // Flat added physical with weapons, effectiveness-interpolated
        // like the other added-damage supports.
        const definition=source.sourceSkillDefinition;
        const scale=damageScale(s,{effectiveness:definition.baseEffectiveness.value,
          increment:definition.incrementalEffectiveness.value,requirements:source.requirements},index);
        const row=source.sourceLevelRows[index].statValues;
        b.addedPhysical.min+=Math.round(scale*row['attack_minimum_added_physical_damage_with_weapons']);
        b.addedPhysical.max+=Math.round(scale*row['attack_maximum_added_physical_damage_with_weapons']);
        break;
      }
      case 'swift-affliction':b.dotMore*=1+percent;b.durationMore*=.75;b.ailmentDurationMore*=.75;b.increased.dot+=q;break;
      case 'echo':
        // Spell Echo: repeat applies to spells only (for minions, the
        // minion's spells, not its melee/ranged attacks); the 10% less
        // damage is global to the supported skill/minions, so it rides
        // the damage channel instead of the repeat multipliers.
        b.repeat=2;b.repeatMultipliers=[1,1];b.repeatKind='spell';
        b.speed*=1+percent;b.damage*=.9;b.increased.spell+=q;break;
      case 'multistrike':{
        const base=1+source.values[1][index]/100;
        b.repeat=3;b.repeatMultipliers=[base,base*1.22,base*1.44];b.repeatKind='melee';
        b.speed*=1+percent;b.increased.physical+=q;b.meleePhysicalIncreased+=q;break; // quality: melee physical damage
      }
      case 'culling':b.culling=.1;b.increased.all+=percent+q;break; // level and quality both increased damage; no life recovery
      case ONSLAUGHT_SUPPORT_ID:{
        // 3.19 Onslaught Support: quality attack/cast speed joins the
        // increased speed pools; kill/unique-hit procs fold into stats
        // in getStats and fire through the shared onslaught state.
        const row=onslaughtSupportLevel(lv);
        b.onslaughtSupport={
          killChance:Math.max(b.onslaughtSupport?.killChance||0,row.killChance),
          killDuration:Math.max(b.onslaughtSupport?.killDuration||0,row.killDuration),
          uniqueHitChance:row.uniqueHitChance,
          uniqueHitDuration:row.uniqueHitDuration,
          // Quality attack/cast speed is a global player stat, folded
          // into both pools in getStats (not only the supported skill).
          qualitySpeed:Math.max(b.onslaughtSupport?.qualitySpeed||0,q),
        };
        break;
      }
      case 'fortify':{
        const more=1+percent;
        b.more.melee*=more;b.meleeAilmentMore*=more;
        b.fortify=1;b.increased.attack+=q;break; // quality: attack damage, not fortify duration
      }
    }
    if (source?.sourceSkillDefinition?.support && !handAuthoredSupportIds.has(id)) {
      applyPobSupportSourceEffects(b, pobSupportRuntimeEffect(id, lv, quality,
        s.actorLevel ?? source.requirements[index]),
supportConditionContext(s, stats));
    }
  }
  // Trap/mine supports (wired 2026-12-27): fold the deployment
  // channels into the shared damage/increased pools when the linked
  // skill actually is a trap/mine (native tag or support-converted).
  // Throw counts, limits and event chances stay on b.trap/b.mine/
  // b.assembly/b.charges for the engine deployment path.
  {
    const tags = skillFor(s)?.tags || [];
    if (b.trap?.enabled || tags.includes('陷阱')) {
      b.damage *= (b.trap?.damageMore ?? 1) * (b.deploymentDamageMore ?? 1);
      b.increased.all += b.trap?.damagePct || 0;
      b.trapMode = true;
    }
    if (b.mine?.enabled || tags.includes('地雷')) {
      b.damage *= (b.mine?.damageMore ?? 1) * (b.deploymentDamageMore ?? 1);
      b.increased.all += b.mine?.damagePct || 0;
      b.mineMode = true;
    }
  }
  // Seal Mender: Unleash seals gain faster.
  if (b.seals && stats?.sealGainFrequencyPct)
    b.seals = {...b.seals, intervalMs:b.seals.intervalMs/(1+stats.sealGainFrequencyPct)};
  // Kineticism: projectiles cannot pierce, fork or chain, including
  // support-granted topology.
  if (stats?.projectilesCannotPierceForkChain) {
    if (b.projectiles) b.projectiles = {...b.projectiles, pierce:0, fork:0, additionalForks:0, chains:0};
    b.additionalChains = 0;
  }
  // Increased duration sums in one pool, more/less duration multiplies
  // per source; socket order must not change the result.
  b.duration=(b.durationMore??1)*(1+(b.durationIncreased||0));
  b.ailmentDuration=(b.ailmentDurationMore??1)*(1+(b.ailmentDurationIncreased||0));
  if(cacheable)supportBonusCache.set(s,{stats,elapsed:s.elapsed,conditionSignature,bonuses:b});
  return b;
}
export function generateMap(s,tier=1,rarity='normal',layout){
  tier=clamp(Math.floor(tier),1,16);
  const pool=MAP_CATALOG.map((m,i)=>[m,i]).filter(([m])=>m.tier===tier&&!m.special);
  layout=layout??pool[Math.floor(random(s)*pool.length)][1];
  const def=MAP_CATALOG[layout];
  const map={id:allocateEntityId(s,'map'),tier,layout,name:def.name,boss:def.boss,level:67+tier,rarity,quality:0,mods:[],corrupted:false};
  rollMap(s,map,rarity);return map;
}
export function addMapMod(s,map){
  const mod=rollMapMod(map,()=>random(s));
  if(!mod)return false;
  map.mods.push(mod);return true;
}
export function rollMap(s,map,rarity){
  map.rarity=rarity;map.mods=[];
  // Rare maps share the equipment 8:3:1 affix-count shape. Magic
  // maps roll 1-2 affixes; the exact split is not published, so the
  // existing even split is retained and registered in docs/边界.md.
  const count=rarity==='rare'?rollRareAffixCount(()=>random(s))
    :rarity==='magic'?1+(random(s)<.5?1:0):0;
  for(let i=0;i<count;i++)addMapMod(s,map);
}
export function mapBonuses(s,map=s.activeMap?.item){
  if(!map){
    const exp=expeditionMods(s);
    if(!exp)return aggregateMapMods([]);
    // Expedition (self-created system, retained) speaks the same
    // channel shape: speed/boss were multipliers there.
    return {...aggregateMapMods([]),hp:exp.hp,damage:exp.damage,
      speed:exp.speed-1,lessDamage:exp.lessDamage||0,
      lessRegen:exp.lessRegen||0,maxResistAdd:-(exp.resistLoss||0),
      bossHp:exp.boss,bossDamage:exp.boss,quantity:exp.quantity,
      reward:exp.reward};
  }
  const b=aggregateMapMods(map.mods);
  b.quantity+=map.quality/100+(map.unidentified&&map.rarity!=='normal'?.3:0);
  if(map.delirium){b.quantity+=map.delirium*.1;b.hp*=1+map.delirium*.08;
    b.damage*=1+map.delirium*.08;}
  return b;
}
export const experienceSafeRange=playerLevel=>3+Math.floor(playerLevel/16);
export const effectiveMonsterLevel=areaLevel=>areaLevel>70
  ? -0.03*Math.min(areaLevel,84)**2+5.17*Math.min(areaLevel,84)-144.9
  : areaLevel;
const HIGH_LEVEL_XP_PENALTY={95:1.065,96:1.115,97:1.187,98:1.2825,99:1.4};
export function experienceMultiplier(playerLevel,areaLevel){
  // PoE original (3.19): safe zone, effective monster level above 70,
  // ((level+5)/(level+5+effectiveDifference^2.5))^1.5, 95+ extra
  // penalty, minimum 1%.
  const excess=Math.max(0,Math.abs(playerLevel-effectiveMonsterLevel(areaLevel))
    -experienceSafeRange(playerLevel));
  let multiplier=((playerLevel+5)/(playerLevel+5+excess**2.5))**1.5;
  if(playerLevel>=95)multiplier/= (1+.1*(playerLevel-94))
    *(HIGH_LEVEL_XP_PENALTY[playerLevel]||1);
  return Math.max(.01,multiplier);
}
// Only introductory T1 maps tune down; lock the level on entry, not on each kill.
export function mapLevel(s,map){
  if(map===s.activeMap?.item)return s.activeMap.entryLevel??map.level;
  return map.tier===1?Math.min(map.level,s.level+3):map.level;
}
export function experienceRewards(s,map=s.activeMap?.item){
  const expedition=map===undefined&&expeditionArea(s);
  const areaLevel=map?mapLevel(s,map):expedition?expedition.level:ZONES[s.zoneId].level;
  const reward=map?1+mapBonuses(s,map).quantity*.35:expedition?expeditionMods(s).reward:s.zoneId===FINAL_ZONE?1+(s.riftTier||0)*.1:1;
  const multiplier=experienceMultiplier(s.level,areaLevel),base=monsterBaseExperience(areaLevel)*multiplier*reward*LOOT_TUNING.monsterXpFactor;
  return {areaLevel,safeRange:experienceSafeRange(s.level),multiplier,reward,normal:Math.round(base),boss:Math.round(base*4)};
}
export function currentArea(s){
  if(!s.activeMap)return expeditionArea(s)??ZONES[s.zoneId];
  const map=s.activeMap.item,def=MAP_CATALOG[map.layout];return {id:FINAL_ZONE,act:11,level:mapLevel(s,map),name:`T${map.tier} · ${def?.name||map.name}`,boss:def?.boss||'',monsters:['骷髅','僵尸','蜘蛛'],color:'#c897e8',subtitle:def?.en||''};
}
export function storeMap(s,map){
  if(s.maps.length<48){s.maps.push(map);return true;}
  // Before the T2 XP band, keep a path back to level-adjusted T1 farming.
  const reserve=s.level<64&&s.activeMap?.item.tier!==1?s.maps.find(m=>m.tier===1):null;
  const candidates=reserve?s.maps.filter(m=>m!==reserve):s.maps;
  const worst=candidates.reduce((a,b)=>a.tier<b.tier?a:b);
  if(worst.tier<map.tier){s.maps.splice(s.maps.indexOf(worst),1,map);return true;}
  return false;
}
export function unlockMaps(s){
  if(s.bosses[FINAL_ZONE]>0&&!s.mapGiftClaimed){s.mapGiftClaimed=true;for(let i=0;i<3;i++)storeMap(s,generateMap(s,1));return true;}
  return false;
}
const currencyByLevel=new Map();
export function rollCurrencyDrops(s,level,{quantity=0,inMap=false,multiplier,memberFactor=1,collect=true}={}){
  const found=collect?[]:null;
  // 新口径：multiplier 为数量倍率，换算判定次数；memberFactor 为每成员基础率系数。
  // 旧调用（quantity/inMap）保留兼容：等价倍率 1+quantity*.5（封顶 2）。
  const mult=multiplier!==undefined?multiplier:(inMap?Math.min(2,1+quantity*.5):1);
  const rolls=Math.floor(mult)+(random(s)<mult-Math.floor(mult)?1:0);
  // Level-eligible currencies in original order: ineligible entries
  // never consumed a random roll (short-circuit), so prefiltering
  // keeps the RNG stream and every outcome bit-identical while the
  // offline loop stops scanning all currencies per roll.
  let eligible=currencyByLevel.get(level);
  if(!eligible){eligible=CURRENCIES.filter(c=>level>=c.minLevel);
    currencyByLevel.set(level,eligible);}
  const gains={};
  for(let i=0;i<rolls;i++)
    for(const c of eligible)
      if(random(s)<c.rate*memberFactor){
        gains[c.id]=(gains[c.id]||0)+1;
        if(found)found.push(c.id);
      }
  grantCurrency(s,gains);
  return found||[];
}
export function validateSystems(s,finite){
  if(!s.gemQuality||Object.keys(s.gemQuality).length!==GEM_IDS.length||GEM_IDS.some(id=>!Number.isInteger(s.gemQuality[id])||!finite(s.gemQuality[id],0,30))||!Number.isInteger(s.flaskQuality)||!finite(s.flaskQuality,0,20)||![.3,.4,.5].includes(s.flaskThreshold)||!finite(s.flaskEffect,0,.25))throw Error('宝石或药剂品质无效。');
  if(!s.gems||Object.keys(s.gems).length!==GEM_IDS.length||GEM_IDS.some(id=>{const g=s.gems[id],cap=gemTrainingCap(id);return !g||!Number.isInteger(g.level)||g.level<1||g.level>cap||!Number.isInteger(g.xp)||!finite(g.xp,0,g.level===cap?0:131072500);}))throw Error('技能等级或经验无效。');
  // This projection is rebuilt from equipped gems before validation.
  // Eligibility belongs to the shared link resolver, including supports
  // that add types (Spell Totem permits Multiple Totems on Fireball).
  if(!Array.isArray(s.supports)||s.supports.length>SUPPORT_LIMIT||new Set(s.supports).size!==s.supports.length||supportsConflict(s.supports)||s.supports.some(id=>!SUPPORTS.some(g=>g.id===id)))throw Error('辅助技能连接无效。');
  if(typeof s.autoFlask!=='boolean'||typeof s.autoMaps!=='boolean'||!finite(s.flaskCharges,0,30)||Math.round(s.flaskCharges*1000)/1000!==s.flaskCharges||!finite(s.flaskCooldown,0,10))throw Error('药剂或自动地图设置无效。');
  if(!Array.isArray(s.maps)||s.maps.length>48||typeof s.mapGiftClaimed!=='boolean'||!Array.isArray(s.mapCompletions)||s.mapCompletions.length!==16||s.mapCompletions.some(v=>typeof v!=='boolean'))throw Error('地图仓库或完成记录无效。');
  s.mapCompletionLayouts??=[];
  if(!Array.isArray(s.mapCompletionLayouts)||new Set(s.mapCompletionLayouts).size!==s.mapCompletionLayouts.length||s.mapCompletionLayouts.some(v=>!Number.isInteger(v)||!MAP_CATALOG[v]||MAP_CATALOG[v].special))throw Error('地图完成奖励记录无效。');
  // Legacy atlas-tree fields (s.atlas, map.atlasExtraMod) are ignored:
  // the atlas passive tree was removed, maps are only crafted with currency.
  delete s.atlas;
  const ids=new Set();
  for(const map of [...s.maps,...(s.activeMap?[s.activeMap.item]:[])]){
    if(!map||typeof map.id!=='string'||ids.has(map.id)||!Number.isInteger(map.tier)||map.tier<1||map.tier>16||!Number.isInteger(map.layout)||!MAP_CATALOG[map.layout]||map.level!==67+map.tier||!Number.isInteger(map.quality)||!finite(map.quality,0,20)||map.name!==MAP_CATALOG[map.layout].name||map.boss!==MAP_CATALOG[map.layout].boss||!['normal','magic','rare'].includes(map.rarity)||!Array.isArray(map.mods)||typeof map.corrupted!=='boolean'||(map.unidentified!==undefined&&(map.unidentified!==true||!map.corrupted||map.rarity==='normal'))||map.mods.length>(map.rarity==='normal'?0:map.rarity==='magic'?2:map.corrupted?8:6)||new Set(map.mods.map(m=>m.id)).size!==map.mods.length)throw Error('地图物品无效。');
    ids.add(map.id);
    const caps=mapAffixCaps(map),sideCounts={prefix:0,suffix:0},groups=new Set();
    for(const m of map.mods){
      const d=mapModDef(m?.id);
      if(!d||!validMapModInstance(m)||groups.has(d.group))throw Error('地图词缀无效。');
      groups.add(d.group);sideCounts[d.type]++;
    }
    if(sideCounts.prefix>caps.prefix||sideCounts.suffix>caps.suffix)throw Error('地图词缀前后缀数量无效。');
    delete map.atlasExtraMod;
    if(map.delirium!==undefined&&(!Number.isInteger(map.delirium)||map.delirium<0||map.delirium>5))throw Error('地图谵妄层数无效。');
  }
  if(s.activeMap?.entryLevel!==undefined){
    const {entryLevel,item}=s.activeMap;
    if(!Number.isInteger(entryLevel)||(item.tier===1?!finite(entryLevel,4,Math.min(item.level,s.level+3)):entryLevel!==item.level))throw Error('地图入场等级无效。');
  }
  if(s.activeMap&&(!Number.isInteger(s.activeMap.kills)||!finite(s.activeMap.kills,0,39)||!Number.isInteger(s.activeMap.portals)||!finite(s.activeMap.portals,1,6)||s.zoneId!==FINAL_ZONE||s.bosses[FINAL_ZONE]<1))throw Error('当前地图进度无效。');
}


