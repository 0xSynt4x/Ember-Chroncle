import {MINION_GEM_DATA} from '../data/minion-gem-data.mjs';
import {GEM_LEVEL_DATA} from '../data/gem-level-data.mjs';
import {MINION_ACTION_DATA, MINION_ACTOR_MODIFIERS, MINION_SCALING_CONSTANTS} from '../data/minion-action-data.mjs';

const ELEMENTS = ['fire', 'cold', 'lightning', 'chaos'];
const DAMAGE_TYPES = ['physical', ...ELEMENTS];

const ACTION_RULES = {
  Melee: {actionMode: 'melee'},
  // These actor actions are absent from PoB's Skills tables. Their names and
  // placement in Minions.lua identify them as movement or utility actions.
  MonsterQuickDodgeRunUnarmed: {actionMode: 'none', trigger: 'utility'},
  TeleportVaalDomination: {actionMode: 'none', trigger: 'utility'},
  ChampionTeleport: {actionMode: 'none', trigger: 'utility'},
  GSVaalAbsolutionEmerge: {actionMode: 'none', trigger: 'utility'},
  SummonedReaperDash: {actionMode: 'none', trigger: 'utility'},
  GASummonReaperDash: {actionMode: 'none', trigger: 'utility'},
  // PoB lists these actor actions but has no skill records for them. Reuse a
  // named, source-backed PoB attack as an explicit damage proxy.
  GAVaalDominationTeleportSlam: {proxyOf: 'GAVaalDominationLargeSlam',
    proxyReason: 'Minions.lua lists this attack, but PoB has no skill row. Reuse the large-slam damage from this actor.'},
  VaalDominationSunderMelee: {proxyOf: 'VaalDominationSunder',
    proxyReason: 'Minions.lua lists this attack, but PoB has no skill row. Reuse the source-backed Sunder hit.'},
  GTVaalAbsolutionLarge: {proxyOf: 'VaalAbsolutionDelayedBlast',
    proxyReason: 'Minions.lua lists this Vaal area attack, but PoB has no skill row. Reuse the delayed-blast damage from this actor.'},
  GASummonReaperUltimateRightSlash: {proxyOf: 'GASummonReaperUltimateLeftSlash',
    proxyReason: 'PoB defines the matching ultimate left slash only. Reuse its source-backed damage for the right slash.'},
  EAASummonedReaperComboAttack: {proxyOf: 'GASummonReaperComboWhirl',
    proxyReason: 'Minions.lua lists this combo attack without a skill row. Reuse the source-backed Reaper combo whirl damage.'},
  GASummonReaperComboRightSlash: {proxyOf: 'GASummonReaperComboLeftSlash',
    proxyReason: 'PoB defines the matching combo left slash only. Reuse its source-backed damage for the right slash.'},
  GASummonReaperDashImpactSlash: {proxyOf: 'SummonedReaperMelee',
    proxyReason: 'Minions.lua lists this dash impact without a skill row. Reuse the source-backed Reaper default attack damage.'},
  ZombieSlam: {actionMode: 'melee', cooldown: 6, baseMultiplier: 1.5, area: true},
  GAZombieCorpseGroundImpact: {
    actionMode: 'melee', trigger: 'on-summon', selfDestructsAfterUse: true,
    baseMultiplier: 2.5, area: true, alwaysHits: true,
  },
  SkeletonMinionProjectileCold: {actionMode: 'spell', damageType: 'cold'},
  SkeletonMinionProjectileFire: {actionMode: 'spell', damageType: 'fire'},
  SkeletonMinionProjectileLightning: {actionMode: 'spell', damageType: 'lightning'},
  SumonRagingSpiritMelee: {actionMode: 'melee'},
  AnimateGuardianSmite: {actionMode: 'melee', conversion: {physical: {lightning: 50}}},
  BlinkMirrorArrowMelee: {actionMode: 'ranged'},
  RainOfArrowsCloneShot: {actionMode: 'ranged', area: true},
  ElementalHitCloneShot: {
    actionMode: 'ranged', damageTypes: ['fire', 'cold', 'lightning'],
    ailmentChancePct: 20, choosesDifferentElementNextUse: true,
  },
  SandstormChaosElementalSummoned: {
    actionMode: 'spell', damageType: 'chaos', trigger: 'actor-ai',
    cooldown: 8, durationMs: 5000, areaRadiusIncPct: 20, damageOverTime: true,
  },
  SandstormChaosElementalSummonedEmpowered: {
    actionMode: 'spell', damageType: 'chaos', trigger: 'actor-ai',
    cooldown: 8, durationMs: 8000, areaRadiusIncPct: 50, damageOverTime: true,
    enemyChaosDamageTakenIncPct: 6, witherDoesNotExpire: true,
  },
  ChaosElementalCascadeSummoned: {
    actionMode: 'spell', conversion: {physical: {chaos: 100}}, area: true,
  },
  FireElementalFlameRedSummoned: {actionMode: 'spell', damageType: 'fire'},
  FireElementalConeSummoned: {actionMode: 'spell', damageType: 'fire', area: true},
  FireElementalMortarSummoned: {actionMode: 'spell', damageType: 'fire', area: true},
  FireElementalMeteorSummoned: {
    actionMode: 'ranged', trigger: 'on-summon', damageType: 'fire', area: true,
    conversion: {physical: {fire: 100}}, durationMs: 5000,
    areaRadiusIncPct: 80,
    castTime: 1.5, baseMultiplier: 6.8, damageEffectiveness: 6.8, leavesBurningGround: true,
  },
  IceElementalIceCyclone: {actionMode: 'melee', area: true},
  IceElementalSpearSummoned: {actionMode: 'spell', damageType: 'cold', cooldown: 4, projectile: true},
  IceElementalSpearSummonedDeathNova: {
    actionMode: 'spell', damageType: 'cold', trigger: 'low-life',
    projectile: true, nova: true, additionalProjectiles: 13, damageEffectiveness: 1.5,
  },
  DeathExplodeIceElementalSummoned: {
    actionMode: 'spell', damageType: 'cold', trigger: 'low-life',
    castTime: 1.33, baseEffectiveness: 5.4699997901917,
    incrementalEffectiveness: 0.034699998795986, area: true, selfDestructsAfterUse: true,
  },
  LightningGolemArcSummoned: {actionMode: 'spell', damageType: 'lightning', area: true},
  LightningGolemWrath: {actionMode: 'spell', damageType: 'lightning', area: true},
  MonsterProjectileSpellLightningGolemSummoned: {actionMode: 'spell', damageType: 'lightning', projectile: true},
  RelicTriggeredNova: {
    actionMode: 'spell', damageType: 'physical', trigger: 'owner-attack-hit',
    triggerChancePct: 100, cooldown: 0.3, damageEffectiveness: 2.5, area: true,
  },
  RelicTeleport: {actionMode: 'none', trigger: 'utility'},
  ReaperConsumeMinionForHeal: {actionMode: 'none', trigger: 'utility'},
  ReaperConsumeMinionForBuff: {
    actionMode: 'none', trigger: 'actor-ai', buff: {
      attackSpeedIncPct: 40, movementSpeedIncPct: 40, areaOfEffectIncPct: 30,
      durationMs: 6000, cooldown: 25,
    },
  },
  HolyStrikeMinionAttack: {actionMode: 'melee', weaponProxy: 'owner-main-hand', usesOwnerWeaponDamage: true},
  EGBoneGolemConsumeCorpse: {actionMode: 'none', trigger: 'nearby-corpse', cooldown: 5},
  BoneGolemCascadeEmpowered: {actionMode: 'melee', trigger: 'nearby-corpse'},
  SkitterbotDetonateMines: {actionMode: 'none', trigger: 'mine-detonation'},
  SkitterbotWait: {actionMode: 'none', trigger: 'actor-ai'},
};

const GOLEM_BUFF_STATS = {
  'summon-chaos-golem': {
    damageOverTimeMultiplier: 'chaos_golem_grants_dot_multiplier_+',
    chaosResistancePct: 'chaos_golem_grants_chaos_resistance_%',
  },
  'summon-ice-golem': {
    criticalStrikeChancePct: 'ice_golem_grants_critical_strike_chance_+%',
    accuracy: 'ice_golem_grants_accuracy_rating_+',
  },
  'summon-flame-golem': {
    damagePct: 'fire_golem_grants_damage_+%',
    areaOfEffectPct: 'fire_golem_grants_area_of_effect_+%',
  },
  'summon-lightning-golem': {
    attackAndCastSpeedPct: 'lightning_golem_grants_attack_and_cast_speed_+%',
    manaRegenerationPerMinute: 'lightning_golem_grants_base_mana_regeneration_rate_per_minute',
  },
  'summon-stone-golem': {
    lifeRegenerationPerMinute: 'stone_golem_grants_base_life_regeneration_rate_per_minute',
    defencesPct: 'stone_golem_grants_defences_+%',
  },
  'summon-carrion-golem': {
    addedPhysicalDamageMin: 'bone_golem_grants_minion_minimum_added_physical_damage',
    addedPhysicalDamageMax: 'bone_golem_grants_minion_maximum_added_physical_damage',
  },
};

const GEM_BY_ID = new Map(MINION_GEM_DATA.map(gem => [gem.id, gem]));
const GEM_BY_EFFECT = new Map(MINION_GEM_DATA.map(gem => [gem.grantedEffect, gem]));

const ACTOR_PRIMARY_ACTION = {
  RaisedSkeletonCaster: 'SkeletonMinionProjectileCold',
  AxisEliteSoldierDominatingBlowVaal: 'VaalDominationMelee',
  SummonedFlameGolem: 'FireElementalFlameRedSummoned',
  SummonedLightningGolem: 'MonsterProjectileSpellLightningGolemSummoned',
  HolyLivingRelic: 'RelicTriggeredNova',
  SummonedCarrionGolem: 'BoneGolemMultiAttack',
  AbsolutionTemplarJudge: 'AbsolutionMinion',
  AbsolutionTemplarJudgeVaal: 'AbsolutionMinionVaal',
  SummonedReaper: 'SummonedReaperMelee',
};

function immutable(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) immutable(child);
  return Object.freeze(value);
}

function selectedRow(gem, level) {
  const rows = gem.pob.levelRows || [];
  const normalizedLevel = Number.isFinite(level)
    ? Math.max(1, Math.min(rows.length || 1, Math.trunc(level)))
    : 1;
  return {normalizedLevel, row: rows[normalizedLevel - 1] || rows[0] || null};
}

function sourceStatValues(source, row, actorLevel) {
  const result = {...source.constantStats};
  const effectiveness = (MINION_SCALING_CONSTANTS.SkillDamageBaseEffectiveness +
    MINION_SCALING_CONSTANTS.SkillDamageIncrementalEffectiveness * (actorLevel - 1)) *
    (source.baseEffectiveness ?? 1) * (1 + (source.incrementalEffectiveness || 0)) ** (actorLevel - 1);
  for (const [index, stat] of (source.stats || []).entries()) {
    const value = row?.statValues?.[stat] ?? 1;
    let statValue = value;
    if (row?.statInterpolation?.[index] === 3) statValue = Math.round(effectiveness * value);
    if (row?.statInterpolation?.[index] === 2 && source.levelRows?.length > 1) {
      const nextIndex = Math.max(1, Math.min(source.levelRows.length - 1, source.levelRows.indexOf(row) + 1));
      const previous = source.levelRows[nextIndex - 1];
      const next = source.levelRows[nextIndex];
      const span = next.levelRequirement - previous.levelRequirement;
      if (span > 0) statValue = Math.round(previous.statValues[stat] +
        (next.statValues[stat] - previous.statValues[stat]) * (actorLevel - previous.levelRequirement) / span);
    }
    result[stat] = (result[stat] || 0) + statValue;
  }
  return result;
}

function damageParts(conversion = {}) {
  const physicalTargets = conversion.physical || {};
  const convertedTotal = Object.values(physicalTargets).reduce((sum, value) => sum + value, 0);
  const scale = convertedTotal > 100 ? 100 / convertedTotal : 1;
  const parts = {physical: Math.max(0, 1 - convertedTotal * scale / 100)};
  for (const type of ELEMENTS) parts[type] = (physicalTargets[type] || 0) * scale / 100;
  return parts;
}

function directDamageParts(type) {
  return Object.fromEntries(DAMAGE_TYPES.map(damageType => [damageType, damageType === type ? 1 : 0]));
}

function gemConversion(stats) {
  const targets = {};
  for (const type of ELEMENTS) {
    const value = Object.entries(stats).find(([key]) =>
      /^(?:skill|base)_physical_damage_%_to_convert_to_/.test(key) && key.endsWith(`_${type}`),
    )?.[1];
    if (Number.isFinite(value) && value > 0) targets[type] = value;
  }
  return Object.keys(targets).length ? {physical: targets} : null;
}

function actorMode(actor, sourceSkills) {
  const tags = actor.monsterTags || [];
  const firstDamageSkill = sourceSkills.find(skill => skill.actionMode !== 'none');
  if (firstDamageSkill) return firstDamageSkill.actionMode;
  if (tags.includes('non_attacking')) return 'none';
  if (actor.weaponType1 === 'Bow') return 'ranged';
  if (tags.includes('ranged')) return 'ranged';
  if (tags.includes('caster')) return 'spell';
  if (tags.includes('melee')) return 'melee';
  return 'none';
}

function actionFor(skillId, actor, fallbackParts, actorLevel) {
  const source = ACTION_RULES[skillId] || {};
  const pobActionId = source.proxyOf || skillId;
  const pob = MINION_ACTION_DATA[pobActionId];
  const row = pob?.levelRows?.findLast(levelRow => (levelRow.levelRequirement || 0) <= actorLevel) || pob?.levelRows?.[0];
  const values = pob ? sourceStatValues(pob, row, actorLevel) : {};
  const flags = pob?.baseFlags || [];
  let mode = source.actionMode ?? (!pob ? 'none' : flags.includes('spell') ? 'spell' : flags.includes('attack') ?
    flags.includes('projectile') && !flags.includes('melee') ? 'ranged' : 'melee' :
    actor.monsterTags?.includes('non_attacking') ? 'none' :
    actor.weaponType1 === 'Bow' || actor.monsterTags?.includes('ranged') ? 'ranged' :
      actor.monsterTags?.includes('caster') && !actor.monsterTags?.includes('melee') ? 'spell' :
        actor.monsterTags?.includes('melee') ? 'melee' : 'none');
  if (skillId === 'Melee' && actor.weaponType1 === 'Bow') mode = 'ranged';
  const conversion = gemConversion(values) || source.conversion || null;
  const nativeElement = ELEMENTS.find(type => Object.keys(values).some(key =>
    key === `spell_minimum_base_${type}_damage` || key === `base_${type}_damage_to_deal_per_minute`));
  const parts = conversion ? damageParts(conversion) : nativeElement || source.damageType
    ? directDamageParts(nativeElement || source.damageType)
    : source.damageTypes ? null : mode === 'none' ? null : fallbackParts;
  return {
    id: skillId, actionMode: mode, trigger: source.trigger || (mode === 'none' ? 'utility' : 'actor-ai'),
    ...(source.proxyOf ? {proxyOf: source.proxyOf, proxyReason: source.proxyReason} : {}),
    ...(pob ? {pobActionId} : {}),
    ...(parts ? {damageParts: parts} : {}),
    ...(source.damageTypes ? {damageTypes: [...source.damageTypes]} : {}),
    ...(conversion ? {damageConversion: conversion} : {}),
    ...(pob ? {sourceStats: values, sourceFlags: [...flags], castTime: pob.castTime,
      baseEffectiveness: pob.baseEffectiveness, incrementalEffectiveness: pob.incrementalEffectiveness,
      baseMultiplier: row?.baseMultiplier ?? 1, damageEffectiveness: row?.damageEffectiveness ?? 1,
      cooldown: row?.cooldown ?? 0, critChancePct: row?.critChance ?? 5,
      sourceModifiers: pob.modifiers,
    } : {}),
    ...Object.fromEntries(Object.entries(source).filter(([key]) =>
      !['actionMode', 'trigger', 'damageType', 'damageTypes', 'conversion', 'proxyOf', 'proxyReason'].includes(key))),
  };
}

function actorRulesFor(gem, conversion, values) {
  const result = {};
  for (const [actorId, actor] of Object.entries(gem.pob.actors || {})) {
    const actorConversion = conversion || actorConversionFor(actorId);
    const actorParts = actorConversion ? damageParts(actorConversion) : damageParts();
    const skills = (actor.skillList || []).filter(skillId => actionEnabled(gem, skillId)).map(skillId => actionFor(skillId, actor,
      actorParts, values.base_display_minion_actor_level || values.raised_spectre_level || 1,
    ));
    for (const action of skills) {
      const slamRecovery = action.id === 'ZombieSlam' ? values['zombie_slam_cooldown_speed_+%'] || 0 : 0;
      if (action.cooldown > 0) action.cooldown /= 1 + ((values['minion_cooldown_recovery_+%'] || 0) + slamRecovery) / 100;
    }
    const primaryId = primaryActionFor(gem, actorId);
    const primary = skills.find(skill => skill.id === primaryId) || skills.find(skill => skill.actionMode !== 'none');
    result[actorId] = {
      actorId, profile: {...actor},
      attackMode: actorHasAutomaticAttacks(gem) ? primary?.actionMode || actorMode(actor, skills) : 'none',
      damageParts: primary?.damageParts || actorParts, primaryAction: primary?.id || null,
      ...(actorConversion ? {damageConversion: actorConversion} : {}),
      guaranteedCrit: (gem.pob.stats || []).includes('minion_always_crit'),
      criticalStrikeMultiplierBonusPct: values['minion_critical_strike_multiplier_+'] || 0,
      actorModifiers: MINION_ACTOR_MODIFIERS[actorId] || [],
      actions: skills,
    };
  }
  return result;
}

function primaryActionFor(gem, actorId) {
  if (gem.sourceFamily === 'raise-zombie') {
    if (gem.variant === 'falling') return 'GAZombieCorpseGroundImpact';
    if (gem.variant === 'slamming') return 'ZombieSlam';
  }
  if (gem.sourceFamily === 'animate-guardian' && gem.variant === 'smiting') return 'AnimateGuardianSmite';
  if (gem.sourceFamily === 'summon-flame-golem' && gem.variant === 'meteor') return 'FireElementalMeteorSummoned';
  return ACTOR_PRIMARY_ACTION[actorId];
}

function actorHasAutomaticAttacks(gem) {
  if (gem.sourceFamily === 'raise-zombie' && gem.variant === 'falling') return false;
  if (gem.sourceFamily === 'summon-reaper' && gem.variant === 'eviscerating') return false;
  return true;
}

function actorConversionFor(actorId) {
  const targets = {};
  for (const modifier of MINION_ACTOR_MODIFIERS[actorId] || []) {
    const match = modifier.stat.match(/^PhysicalDamageConvertTo(Fire|Cold|Lightning|Chaos)$/);
    if (match && modifier.type === 'BASE') targets[match[1].toLowerCase()] = modifier.value;
  }
  return Object.keys(targets).length ? {physical: targets} : null;
}

function actorModifier(actorId, stat, type) {
  return (MINION_ACTOR_MODIFIERS[actorId] || []).find(modifier => modifier.stat === stat && modifier.type === type)?.value;
}

function actionModifier(actionId, stat, type) {
  return MINION_ACTION_DATA[actionId]?.modifiers.find(modifier => modifier.stat === stat && modifier.type === type)?.value;
}

function actionEnabled(gem, skillId) {
  if (gem.sourceFamily === 'raise-zombie') {
    if (gem.variant === 'falling') return skillId === 'GAZombieCorpseGroundImpact';
    return skillId === 'Melee' || (gem.variant === 'slamming' && skillId === 'ZombieSlam');
  }
  if (gem.sourceFamily === 'animate-guardian') return skillId !== 'AnimateGuardianSmite' || gem.variant === 'smiting';
  if (gem.sourceFamily === 'summon-chaos-golem') {
    if (gem.variant === 'maelstrom') return ['Melee', 'SandstormChaosElementalSummonedEmpowered'].includes(skillId);
    return skillId !== 'SandstormChaosElementalSummonedEmpowered';
  }
  if (gem.sourceFamily === 'summon-flame-golem') {
    if (gem.variant === 'meteor') return skillId !== 'FireElementalMortarSummoned';
    return skillId !== 'FireElementalMeteorSummoned';
  }
  if (gem.sourceFamily === 'summon-ice-golem' && gem.variant !== 'shattering') {
    return !['DeathExplodeIceElementalSummoned', 'IceElementalSpearSummonedDeathNova'].includes(skillId);
  }
  if (gem.sourceFamily === 'summon-carrion-golem' && gem.variant !== 'scavenging') {
    return !['EGBoneGolemConsumeCorpse', 'BoneGolemCascadeEmpowered'].includes(skillId);
  }
  return true;
}

function golemBuffs(gem, values, qualityValues) {
  const fields = GOLEM_BUFF_STATS[gem.sourceFamily];
  if (!fields || (gem.pob.stats || []).includes('active_skill_no_golem_aura')) return null;
  const effectMultiplier = 1 + (qualityValues['golem_buff_effect_+%'] || 0) / 100;
  const buffs = {effectMultiplier};
  for (const [name, stat] of Object.entries(fields)) {
    if (!Number.isFinite(values[stat])) continue;
    const value = values[stat];
    buffs[name] = value * effectMultiplier;
  }
  if (gem.sourceFamily === 'summon-stone-golem') {
    const sharePct = gem.pob.constantStats['stone_golem_grants_melee_damage_removed_from_stone_golem_before_life_or_es_%'];
    if (Number.isFinite(sharePct)) buffs.meleeDamageTakenSharePct = sharePct * effectMultiplier;
  }
  return buffs;
}

function specialRules(gem, values, qualityValues, actorRules, quality = 0) {
  const special = {};
  if (gem.sourceFamily === 'summon-raging-spirit') {
    special.ragingSpirit = {
      convertsPhysicalToFirePct: actorConversionFor('SummonedRagingSpirit')?.physical.fire || 0,
      guaranteedCrit: (gem.pob.stats || []).includes('minion_always_crit'),
      attackSpeedMore: 1 + (actorModifier('SummonedRagingSpirit', 'Speed', 'MORE') || 0) / 100,
      additionalMinionChancePct: qualityValues['summoned_raging_spirit_chance_to_spawn_additional_minion_%'] || 0,
      addedPhysicalDamage: {
        min: actorModifier('SummonedRagingSpirit', 'PhysicalMin', 'BASE') || 0,
        max: actorModifier('SummonedRagingSpirit', 'PhysicalMax', 'BASE') || 0,
      },
    };
  }
  if (gem.sourceFamily === 'summon-carrion-golem') {
    special.carrion = {
      damagePerNearbyNonGolemMinionPct: values['bone_golem_damage_+%_final_per_non_golem_minion_nearby'] || 0,
      maximumNearbyMinionDamagePct: values['bone_golem_damage_per_non_golem_minion_nearby_maximum_%'] || 0,
      ...(gem.variant === 'scavenging' ? {consumeCorpseAction: 'EGBoneGolemConsumeCorpse',
        empoweredAction: 'BoneGolemCascadeEmpowered', consumesCorpse: true} : {}),
    };
  }
  if (gem.sourceFamily.startsWith('summon-') && gem.kind === 'golem') {
    const buffs = golemBuffs(gem, values, qualityValues);
    if (buffs) special.golemBuffs = buffs;
    if (gem.variant === 'safeguarding') {
      special.damageTakenSharePct = (gem.pob.constantStats['stone_golem_grants_melee_damage_removed_from_stone_golem_before_life_or_es_%'] || 0) *
        (1 + (qualityValues['golem_buff_effect_+%'] || 0) / 100);
    }
  }
  if (gem.sourceFamily === 'raise-zombie' && gem.variant === 'falling') {
    special.noCorpseRequired = (gem.pob.stats || []).includes('raise_zombie_does_not_use_corpses');
    special.onSummon = {skillId: 'GAZombieCorpseGroundImpact', selfDestructsAfterUse: true};
  }
  if (gem.sourceFamily === 'raise-zombie' && gem.variant === 'slamming') {
    special.primaryAction = 'ZombieSlam';
  }
  if (gem.sourceFamily === 'summon-flame-golem' && gem.variant === 'meteor') {
    special.onSummon = {skillId: 'FireElementalMeteorSummoned'};
  }
  if (gem.sourceFamily === 'summon-ice-golem' && gem.variant === 'shattering') {
    special.lowLifeActions = actorRules.SummonedIceGolem?.actions.filter(action => action.trigger === 'low-life') || [];
  }
  if (gem.sourceFamily === 'summon-reaper') {
    const isEviscerating = gem.variant === 'eviscerating';
    special.reaper = {
      nonReaperMinionDamagePct: values['active_skill_non_reaper_minion_damage_+%_final'],
      nonReaperMinionLifePct: values['active_skill_non_reaper_minion_maximum_life_+%_final'],
      bleedDamagePct: values['active_skill_minion_bleeding_damage_+%_final'] || 0,
      // 3.19 quality: Minion's Attacks have +1% chance to inflict
      // Bleeding per quality (aggravate quality is 3.25, cleaned
      // 2026-12-29 per user decision).
      bleedChancePct: (values['bleed_on_hit_with_attacks_%'] || 0) + quality,
      passiveUntilRecast: isEviscerating,
      recastAction: gem.variant === 'revenants' ? null : 'SummonedReaperUltimate',
      consumeSkills: ['ReaperConsumeMinionForHeal', 'ReaperConsumeMinionForBuff'],
      consumeBuff: {
        attackSpeedIncPct: actionModifier('ReaperConsumeMinionForBuff', 'Speed', 'INC') || 0,
        movementSpeedIncPct: actionModifier('ReaperConsumeMinionForBuff', 'MovementSpeed', 'INC') || 0,
        areaOfEffectIncPct: actionModifier('ReaperConsumeMinionForBuff', 'AreaOfEffect', 'INC') || 0,
        durationMs: MINION_ACTION_DATA.ReaperConsumeMinionForBuff.constantStats.base_skill_effect_duration || 0,
        cooldown: MINION_ACTION_DATA.ReaperConsumeMinionForBuff.levelRows[0]?.cooldown || 0,
      },
    };
    if (isEviscerating && actorRules.SummonedReaper) actorRules.SummonedReaper.attackMode = 'none';
  }
  if (gem.sourceFamily === 'summon-holy-relic') {
    const nova = actorRules.HolyLivingRelic?.actions.find(action => action.id === 'RelicTriggeredNova');
    special.holyRelic = {
      attackHitTriggerChancePct: nova?.sourceStats['holy_relic_trigger_on_parent_attack_%'] || 100,
      cooldown: nova?.cooldown ?? 0.3, damageEffectiveness: nova?.damageEffectiveness ?? 2.5,
      playerLifeRegenerationPerMinute: values.holy_relic_nova_life_regeneration_rate_per_minute || 0,
      minionLifeRegenerationPerSecond: values.holy_relic_nova_minion_life_regeneration_rate_per_second || 0,
      skillBuffEffectMultiplier: 1 + (qualityValues['skill_buff_effect_+%'] || 0) / 100,
      targetNearestEnemy: gem.pob.constantStats.holy_relic_targets_nearest_enemy === true || gem.pob.stats.includes('holy_relic_targets_nearest_enemy'),
    };
  }
  if (gem.sourceFamily === 'summon-skitterbots') {
    special.skitterbots = {
      actors: ['SkitterbotCold', 'SkitterbotLightning'],
      chillEffectIncPct: values['chill_effect_+%'] || 0,
      shockEffectIncPct: values['shock_effect_+%'] || 0,
      trapAndMineDamageMorePct: values['skitterbots_trap_mine_damage_+%_final'] || 0,
      minionMovementSpeedIncPct: values['minion_movement_speed_+%'] || 0,
      appliesChill: (gem.pob.skillTypes || []).includes('NonHitChill'),
      appliesShock: (gem.pob.stats || []).includes('display_skitterbot_shocking_aura'),
    };
  }
  if (gem.sourceFamily === 'holy-strike') {
    special.holyArmament = {usesOwnerWeaponDamage: true, weaponSlot: 'main-hand', damageConversion: gemConversion(values)};
  }
  return special;
}

/**
 * Resolve PoB-backed behavior for a minion gem. `level` selects its imported
 * PoB level row and `quality` applies the imported per-quality stats. Actor
 * actions carry attackMode, damageParts and event triggers for the summon
 * runtime. Unknown gem IDs return null.
 */
export function minionFamilyRulesFor(gemId, options = {}) {
  const {level = 1, quality = 0} = options || {};
  const gem = GEM_BY_ID.get(gemId) || GEM_BY_EFFECT.get(gemId);
  if (!gem) return null;
  const selected = selectedRow(gem, level);
  const levelStats = sourceStatValues(gem.pob, selected.row, selected.row?.levelRequirement || 1);
  const qualityAmount = Number.isFinite(quality) ? Math.max(0, quality) : 0;
  const alignedQuality = GEM_LEVEL_DATA[gem.id==='summon-skeletons'?'summon':gem.id]?.qualityStats || GEM_LEVEL_DATA[gem.grantedEffect]?.qualityStats || GEM_LEVEL_DATA['pob-'+gem.id]?.qualityStats;
  const qualityStats = Object.fromEntries(Object.entries(alignedQuality || gem.pob.qualityStats || {}).map(([stat, perQuality]) => [stat, Math.trunc(perQuality * qualityAmount)]));
  const sourceStats = {...levelStats};
  for (const [stat, value] of Object.entries(qualityStats)) sourceStats[stat] = (sourceStats[stat] || 0) + value;
  const conversion = gemConversion(sourceStats);
  const actorRules = actorRulesFor(gem, conversion, sourceStats);
  const special = specialRules(gem, sourceStats, qualityStats, actorRules, qualityAmount);
  const selectedActor = Object.values(actorRules)[0] || null;
  const actorDamageConversion = Object.values(actorRules).find(actor => actor.damageConversion)?.damageConversion;
  const resolvedConversion = conversion || actorDamageConversion || null;
  return immutable({
    sourceId: gem.id, sourceFamily: gem.sourceFamily, variant: gem.variant,
    level: selected.normalizedLevel, quality: qualityAmount,
    levelStats, qualityStats, sourceStats,
    ...(resolvedConversion ? {damageConversion: resolvedConversion, damageParts: damageParts(resolvedConversion)} : {}),
    attackMode: selectedActor?.attackMode || 'none', actorRules, special,
  });
}
