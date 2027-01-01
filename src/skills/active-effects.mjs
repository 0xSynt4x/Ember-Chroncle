// Timed active effects: curses, marks, warcries and guard/buff gems that
// deal no direct damage. Casting, expiry, empowered attacks and guard
// absorption live here; the engine applies the resolved stats. Values come
// from imported PoB level rows and constant stats.
import {GEM_LEVEL_DATA, DAMAGE_BASE, DAMAGE_INCREMENT} from '../data/gem-level-data.mjs';
import {pctEffect as pct, gemSourceValue as sourceValue, gemLevelRow} from './gem-source.mjs';
import {vaalBaseSkillId} from './vaal-base.mjs';
import {mergeStatValue} from '../core/util.mjs';

// effect: [sourceStat, source, targetStatsField, scale]
const radiusNote = 'active_skill_base_radius_+ 只影响范围，单遭遇不建模距离';

export const ACTIVE_EFFECT_DEFINITIONS = {
  // Curses (enemy debuffs; boss uses the rare/unique variant where present)
  'mechanic-curse-chains': {name: '时空锁链', kind: 'curse', bossStat: 'temporal_chains_action_speed_+%_vs_rare_or_unique_final',
    effects: [pct('temporal_chains_action_speed_+%_final', 'enemyActionSpeedPct')],
    unsupported: [radiusNote, 'buff_time_passed_+%_other_than_temporal_chains 延长敌人增益/减益持续，单遭遇未建模']},
  'mechanic-curse-frailty': {name: '元素要害', kind: 'curse',
    effects: [pct('base_resist_all_elements_%', 'enemyElementalResistance')], unsupported: [radiusNote]},
  'mechanic-curse-abyss': {name: '绝望', kind: 'curse',
    effects: [pct('base_chaos_damage_resistance_%', 'enemyChaosResistance')], unsupported: [radiusNote]},
  'pob-enfeeble': {name: '衰弱', kind: 'curse', bossStat: 'enfeeble_damage_+%_vs_rare_or_unique_final',
    effects: [pct('accuracy_rating_+%', 'enemyAccuracyPct'), pct('enfeeble_damage_+%_final', 'enemyDamagePct')],
    unsupported: [radiusNote]},
  'pob-flammability': {name: '易燃', kind: 'curse',
    effects: [pct('base_fire_damage_resistance_%', 'enemyFireResistance'), pct('chance_to_be_ignited_%', 'enemyIgniteChancePct', 'const')],
    unsupported: [radiusNote]},
  'pob-frostbite': {name: '冻伤', kind: 'curse',
    effects: [pct('base_cold_damage_resistance_%', 'enemyColdResistance'), pct('chance_to_be_frozen_%', 'enemyFreezeChancePct', 'const')],
    unsupported: [radiusNote]},
  'pob-conductivity': {name: '导电', kind: 'curse',
    effects: [pct('base_lightning_damage_resistance_%', 'enemyLightningResistance'), pct('chance_to_be_shocked_%', 'enemyShockChancePct', 'const')],
    unsupported: [radiusNote]},
  'pob-vulnerability': {name: '脆弱', kind: 'curse',
    effects: [pct('physical_damage_taken_+%', 'enemyPhysicalDamageTakenPct'), pct('receive_bleeding_chance_%_when_hit_by_attack', 'enemyBleedChancePct', 'const')],
    unsupported: [radiusNote]},
  'pob-punishment': {name: '惩戒', kind: 'curse',
    effects: [pct('damage_taken_+%_on_low_life', 'enemyLowLifeDamageTakenPct')],
    unsupported: [radiusNote, 'debilitate_self_for_x_milliseconds_on_hit 击中玩家时虚弱，单遭遇未建模']},
  'pob-wither': {name: '凋零', kind: 'curse', stacking: {max: 15, durationStat: 'active_skill_withered_base_duration_ms'},
    effects: [pct('base_movement_velocity_+%', 'enemyActionSpeedPct'), pct('chaos_damage_taken_+%', 'enemyChaosDamageTakenPct', 'const')],
    unsupported: ['base_skill_area_of_effect_+% 只影响范围，单遭遇不建模距离']},
  // Marks (single-target debuffs, refreshed by recasting)
  'pob-assassins-mark': {name: '刺客印记', kind: 'mark', durationMs: 10000,
    effects: [['enemy_additional_critical_strike_chance_against_self', 'const', 'critChance', 0.0001],
      ['enemy_additional_critical_strike_multiplier_against_self', 'row', 'critMulti', 0.01]],
    onKill: [['life_granted_when_killed', 'lifeOnKill'], ['mana_granted_when_killed', 'manaOnKill']],
    unsupported: ['chance_to_grant_power_charge_on_death_% 击杀给暴击球由充能系统另行处理']},
  'pob-warlords-mark': {name: '督军印记', kind: 'mark', durationMs: 10000,
    effects: [['life_leech_on_any_damage_when_hit_by_attack_permyriad', 'row', 'lifeLeechPct', 0.0001],
      ['mana_leech_on_any_damage_when_hit_by_attack_permyriad', 'row', 'manaLeechPct', 0.0001]],
    unsupported: ['enemy_chance_to_double_stun_duration_%_vs_self 与击杀耐力球未建模']},
  'pob-snipers-mark': {name: '狙击印记', kind: 'mark', durationMs: 10000,
    effects: [pct('projectile_damage_taken_+%', 'enemyProjectileDamageTakenPct')],
    unsupported: ['projectiles_hitting_self_split_into_x 投射物分裂，多敌人上线时再建模']},
  'pob-poachers-mark': {name: '盗猎者印记', kind: 'mark', durationMs: 10000,
    effects: [pct('base_additional_physical_damage_reduction_%', 'enemyPhysicalReductionPct', 'const'),
      ['life_granted_when_hit_by_attacks', 'row', 'lifeOnHitAmount', 1],
      ['mana_granted_when_hit_by_attacks', 'row', 'manaOnHitAmount', 1]],
    unsupported: ['minimum/maximum_added_physical_damage_taken 附加物理伤害未建模', '击杀狂怒球未建模']},
  'pob-alchemists-mark': {name: '炼金印记', kind: 'mark',
    effects: [pct('alchemists_mark_igniter_creates_burning_ground_%_ignite_damage', 'igniteGroundPct'),
      pct('alchemists_mark_poisoner_creates_caustic_ground_%_poison_damage', 'poisonGroundPct')],
    unsupported: ['alchemists_mark_grant_attacker_x_flask_charges_when_hit_once_per_3s 药剂充能未建模']},
  // Warcries (PoE 3.19 / PoB v2.21.1 stat keys). Power is counted at
  // cast time (boss 20 / other 10, user decision) and snapshotted;
  // per-5-power lines step in whole tiers. Enemy-side fields (enemy*)
  // are debuffs: warcry buff effect does not amplify them and
  // autoexerted casts still apply them, while buffs to you/allies do
  // not apply when autoexerted.
  'pob-enduring-cry': {name: '坚决战吼', kind: 'warcry',
    // Buff: +2% all elemental resistances and +2% additional physical
    // damage reduction per endurance charge; on use, regenerate the
    // level-row life over 1 second (burst, snapshotted in cast).
    effects: [],
    charges: {type: 'endurance', perPowerStat: 'endurance_charge_granted_per_X_monster_power_during_endurance_warcry'},
    unsupported: []},
  'pob-rallying-cry': {name: '集结战吼', kind: 'warcry', empowerStat: 'skill_empowers_next_x_melee_attacks',
    // Buff is on allies, not the player: added damage equal to 3% of
    // main-hand weapon damage per 5 power (all damage types),
    // snapshotted from the weapon at cast; minions get double effect.
    effects: [],
    unsupported: []},
  'pob-infernal-cry': {name: '炼狱战吼', kind: 'warcry', empowerStat: 'skill_empowers_next_x_melee_attacks',
    // Covered in Ash: 3% increased fire damage taken per 5 power
    // (ash effect capped at 20%), 20% less movement speed; ash
    // enemies explode on death for 8% of max life as fire, and
    // exerted attacks trigger Combust (engine settles both).
    effects: [['infernal_cry_covered_in_ash_fire_damage_taken_%_per_5_monster_power', 'const', 'enemyAshFireTakenPct', 0.01, 7]],
    unsupported: []},
  'pob-intimidating-cry': {name: '威吓战吼', kind: 'warcry', empowerStat: 'skill_empowers_next_x_melee_attacks',
    empowerDamageMultiplier: 2,
    // Buff lowers enemy physical damage reduction against your hits
    // by 5% per 5 power, up to 30% (6 tiers).
    effects: [['intimidating_cry_enemy_phys_reduction_%_penalty_vs_hit_per_5_MP', 'const', 'enemyPhysicalReductionPct', -0.01, 6]],
    unsupported: []},
  'pob-seismic-cry': {name: '地震战吼', kind: 'warcry', empowerStat: 'skill_empowers_next_x_melee_attacks',
    // Buff: enemy stun threshold reduced 5% per 5 power, up to 30%.
    // Exerted slams gain area (engine pack fold).
    effects: [['seismic_cry_+%_enemy_stun_threshold_per_5_MP', 'const', 'stunThresholdReduction', 0.01, 6]],
    unsupported: []},
  'pob-ancestral-cry': {name: '先祖战吼', kind: 'warcry', empowerStat: 'skill_empowers_next_x_melee_attacks',
    // Buff: flat armour per 5 power up to the level-row cap, plus
    // melee range (pack fold via exerted strike extra targets).
    effects: [['ancestral_cry_physical_damage_reduction_rating_per_5_MP', 'row', 'armor', 1]],
    unsupported: []},
  'pob-battlemages-cry': {name: '战斗法师战吼', kind: 'warcry', empowerStat: 'skill_empowers_next_x_melee_attacks',
    // Buff: 10% increased critical strike chance per 5 power (cap
    // 30%); increases to spell damage apply to attack damage at 25%
    // value per 5 power (cap 150%). Exerted attacks trigger a
    // supported spell (engine).
    effects: [['divine_cry_critical_strike_chance_+%_per_5_power_up_to_cap%', 'const', 'critChancePct', 0.01, 3],
      ['divine_cry_additive_spell_damage_modifiers_apply_to_attack_damage_at_%_value_per_5_power_up_to_150%', 'const', 'battlemageSpellApplyPct', 0.01, 6]],
    unsupported: []},
  'pob-generals-cry': {name: '将军战吼', kind: 'warcry',
    // Summons Mirage Warriors from corpses: 2 corpses per 5 power
    // (minimum 1), maximum 5 warriors (constantStats
    // spiritual_cry_doubles_summoned_per_5_MP /
    // maximum_number_of_spiritual_cry_warriors); corpses are not
    // consumed. Warriors use linked melee attack skills once at
    // 45%->36% less damage (levels 1->20, 3.19) and count as exerted;
    // the engine settles the warrior attacks at cast time on the
    // Desecrate-gated corpse pool (combat/corpses.mjs).
    effects: [],
    unsupported: []},
  'pob-devouring-totem': {name: '吞噬图腾', kind: 'totem', devouring: true,
    // Totem lasts 8s (base_totem_duration); while the player is
    // missing life or mana it consumes a nearby corpse each second,
    // leeching the level-row life/mana to the player (engine tick on
    // the Desecrate-gated corpse pool).
    effects: [],
    unsupported: ['base_totem_range 吞噬范围，单遭遇不建模距离']},
  'pob-vengeful-cry': {name: '复仇战吼', kind: 'warcry',
    effects: [['rage_warcry_maximum_rage_+', 'const', 'maxRageBonus', 1]],
    ragePerSecondStat: 'rage_warcry_gain_X_rage_per_minute_per_5_monster_power_max_25_power',
    unsupported: ['retaliation_base_use_window_duration_ms 反击窗口未建模']},
  // Guard and timed player buffs
  'pob-immortal-call': {name: '不朽怒嚎', kind: 'guard', enduranceDuration: true, endurancePerCharge: true,
    effects: [pct('mortal_call_physical_damage_taken_+%_final', 'physicalDamageTakenPct'),
      pct('mortal_call_elemental_damage_taken_+%_final', 'elementalDamageTakenPct')],
    unsupported: []},
  'pob-quick-guard': {name: '钢铁之肤', kind: 'guard', bleedImmune: true,
    absorb: {pctStat: 'quick_guard_damage_absorbed_%', steelskin: true},
    effects: [], unsupported: []},
  'pob-molten-shell': {name: '熔岩护盾', kind: 'guard', molten: true,
    absorb: {pctStat: 'molten_shell_damage_absorbed_%', molten: true},
    effects: [], unsupported: []},
  'pob-vaal-molten-shell': {name: '瓦尔·熔岩护盾', kind: 'guard', molten: true, explodeEachHit: true,
    absorb: {pctStat: 'molten_shell_damage_absorbed_%', pctSource: 'row', molten: true},
    effects: [], unsupported: []},
  'pob-arcane-cloak': {name: '秘术斗篷', kind: 'guard', arcaneCloak: true, effects: [], unsupported: []},
  'pob-blood-rage': {name: '血怒', kind: 'buff',
    effects: [pct('attack_speed_+%_granted_from_skill', 'attackSpeed'),
      ['life_leech_from_physical_attack_damage_permyriad', 'const', 'lifeLeechPct', 0.0001]],
    degen: {lifePctPerMinuteStat: 'base_physical_damage_%_of_maximum_life_to_deal_per_minute'},
    unsupported: ['add_frenzy_charge_on_kill_%_chance 击杀狂怒球未建模']},
  // Berserk has no fixed duration in 3.19: it ends when accelerating
  // Rage consumption empties the pool (combat/rage.mjs).
  'pob-berserk': {name: '狂暴', kind: 'buff', berserk: true,
    effects: [pct('berserk_attack_damage_+%_final', 'berserkAttackMorePct'),
      pct('berserk_attack_speed_+%_final', 'attackSpeedMorePct'),
      pct('berserk_movement_speed_+%_final', 'movementSpeedMorePct'),
      ['berserk_base_damage_taken_+%_final', 'row', 'lessDamageTaken', -0.01],
      pct('base_actor_scale_+%', 'characterSizePct', 'const')], unsupported: []},
  // Frost Shield is not a Guard skill in the original (no Guard tag):
  // it neither shares the guard cooldown nor takes guard modifiers.
  'pob-frost-shield': {name: '寒霜之盾', kind: 'buff', frost: true,
    absorb: {pctStat: 'frost_globe_absorb_damage_%_enemy_in_bubble', stageHealthStat: 'frost_globe_health_per_stage', maxStagesStat: 'frost_globe_max_stages'},
    effects: [['frost_globe_additional_spell_base_critical_strike_chance_per_stage', 'row', 'critChance', 0.0001]],
    unsupported: ['frost_globe_absorb_damage_%_enemy_outside_bubble 距离未建模，怪群按在泡内结算']},
  'pob-sigil-of-power': {name: '力量符印', kind: 'buff',
    effects: [['circle_of_power_min_added_lightning_per_stage', 'row', 'addedLightningMin', 4],
      ['circle_of_power_max_added_lightning_per_stage', 'row', 'addedLightningMax', 4],
      pct('circle_of_power_enemy_damage_+%_final_at_max_stages', 'enemyDamagePct')],
    unsupported: ['base_circle_of_power_mana_spend_per_upgrade 阶段由耗魔提升，单遭遇按满阶段结算']},
  // Decoy Totem has no stat effect: the deployed totem itself taunts
  // (combat/threat.mjs) and takes the hits on its own life pool.
  'pob-decoy-totem': {name: '诱饵图腾', kind: 'totem', taunt: true, effects: [],
    unsupported: ['base_totem_range 嘲讽范围，单遭遇不建模距离']},
};

export const isActiveEffectGem = id => Object.hasOwn(ACTIVE_EFFECT_DEFINITIONS, id);


// PoB interpolation type 3: the stored raw value (usually 1) scales
// with the gem level requirement through the damage-effectiveness
// curve (Steelskin absorb cap, Molten Shell armour grant).
export function scaledGemRowValue(id, stat, level) {
  const data = GEM_LEVEL_DATA[id];
  const row = gemLevelRow(id, level);
  const raw = row?.statValues?.[stat];
  if (!Number.isFinite(raw)) return null;
  const interpolation = row.statInterpolation?.[data.sourceSkillDefinition?.stats?.indexOf(stat)];
  if (interpolation !== 3) return raw;
  const steps = Math.max(0, Math.min(99, row.levelRequirement - 1));
  const scale = (DAMAGE_BASE + DAMAGE_INCREMENT * steps)
    * (data.sourceSkillDefinition.baseEffectiveness?.value ?? 1)
    * (1 + (data.sourceSkillDefinition.incrementalEffectiveness?.value ?? 0)) ** steps;
  return Math.round(raw * scale);
}

export function resolveActiveEffect(id, level = 20, quality = 0, {boss = false, power = 10, enduranceCharges = 0} = {}) {
  const definition = ACTIVE_EFFECT_DEFINITIONS[id];
  const data = GEM_LEVEL_DATA[id];
  if (!definition || !data) return null;
  const clampedLevel = Math.max(1, Math.min(level, data.levelRows?.length || level));
  let durationMs = definition.durationMs
    ?? sourceValue(id, 'base_skill_effect_duration', 'row', clampedLevel)
    ?? sourceValue(id, 'base_skill_effect_duration', 'const', clampedLevel)
    ?? sourceValue(id, 'base_totem_duration', 'const', clampedLevel);
  if (definition.stacking) {
    durationMs = sourceValue(id, definition.stacking.durationStat, 'const', clampedLevel);
  }
  if (!definition.berserk && !Number.isFinite(durationMs)) return null;
  const qualityDurationPct = (data.qualityStats?.['skill_effect_duration_+%'] ?? 0) * quality;
  const stats = {};
  const fields = [];
  for (const [stat, source, field, scale, capSteps] of definition.effects) {
    let raw = sourceValue(id, stat, source, clampedLevel);
    if (raw === null) return null;
    if (boss && definition.bossStat && stat !== definition.bossStat
      && /_final$/.test(stat)) {
      const bossRaw = sourceValue(id, definition.bossStat, 'row', clampedLevel);
      if (bossRaw !== null) raw = bossRaw;
    }
    const powerScale = /per_10_power/.test(stat)
      ? Math.min(capSteps ?? 3, Math.floor(power / 10))
      : /per_5_(power|MP|monster_power)/.test(stat)
        ? Math.min(capSteps ?? 5, Math.floor(power / 5)) : 1;
    let value = raw * scale * powerScale;
    // Ancestral Cry armour caps at the level-row maximum; ash fire
    // damage taken caps at 20% total.
    if (stat === 'ancestral_cry_physical_damage_reduction_rating_per_5_MP') {
      const cap = sourceValue(id, 'ancestral_cry_max_physical_damage_reduction_rating', 'row', clampedLevel);
      if (cap !== null) value = Math.min(value, cap);
    }
    if (field === 'enemyAshFireTakenPct') value = Math.min(value, .2);
    stats[field] = (stats[field] ?? 0) + value;
    fields.push({stat, source, field, value});
  }
  if (definition.berserk) {
    const value = (data.qualityStats?.['attack_damage_+%'] ?? 0) * quality / 100;
    stats.attackPct = value;
    fields.push({stat: 'attack_damage_+%', source: 'quality', field: 'attackPct', value});
  }
  for (const [stat, field] of definition.onKill ?? []) {
    const raw = sourceValue(id, stat, 'row', clampedLevel);
    if (raw === null) return null;
    stats[field] = (stats[field] ?? 0) + raw;
    fields.push({stat, source: 'row', field, value: raw});
  }
  if (definition.molten) {
    const armour = scaledGemRowValue(id, 'base_physical_damage_reduction_rating', clampedLevel);
    if (armour === null) return null;
    stats.armor = (stats.armor ?? 0) + armour;
    fields.push({stat: 'base_physical_damage_reduction_rating', source: 'row', field: 'armor', value: armour});
  }
  if (definition.endurancePerCharge && enduranceCharges > 0) {
    const perCharge = sourceValue(id,
      'mortal_call_physical_damage_taken_per_endurance_charge_consumed_final_permyriad',
      'const', clampedLevel);
    if (perCharge === null) return null;
    const value = perCharge / 10000 * enduranceCharges;
    stats.physicalDamageTakenPct = (stats.physicalDamageTakenPct ?? 0) + value;
    fields.push({stat: 'mortal_call_physical_damage_taken_per_endurance_charge_consumed_final_permyriad',
      source: 'const', field: 'physicalDamageTakenPct', value});
  }
  if (definition.bleedImmune) {
    stats.bleedImmune = (stats.bleedImmune ?? 0) + 1;
    fields.push({stat: 'display_skill_buff_grants_bleeding_immunity', source: 'definition',
      field: 'bleedImmune', value: 1});
  }
  return {
    id, name: definition.name, kind: definition.kind,
    level: clampedLevel, quality,
    duration: definition.berserk ? null : durationMs / 1000 * (1 + qualityDurationPct / 100),
    ...(definition.berserk ? {durationType: 'rage'} : {}),
    stats, fields,
    empowerCount: definition.empowerStat
      ? sourceValue(id, definition.empowerStat, 'const', clampedLevel) : null,
    empowerDamageMultiplier: definition.empowerDamageMultiplier ?? null,
    unsupported: definition.unsupported,
  };
}

// Original: guard skills share one cooldown, and the cooldown does
// not recover while the guard buff is active - it starts when the
// buff expires or its absorb pool is depleted.
export function guardOnCooldown(state, definitionId) {
  return ACTIVE_EFFECT_DEFINITIONS[definitionId]?.kind === 'guard'
    && (state.guardCooldownUntil || 0) > state.elapsed;
}

// Preflight for the engine pay step: a cast that would fail here
// must not be paid for (failed casts cost no mana / charges).
// Absorb validation mirrors castActiveEffect's guard definitions
// (Steelskin cap, Molten Shell armour cap/reflect, Frost stages).
export function canCastActiveEffect(state, instance, level, quality, context = {}) {
  const definition = ACTIVE_EFFECT_DEFINITIONS[instance?.definitionId];
  if (!definition || guardOnCooldown(state, instance.definitionId)) return false;
  const resolved = resolveActiveEffect(instance.definitionId, level, quality, context);
  if (!resolved) return false;
  if (definition.berserk && ((state.rage?.value ?? 0) <
      sourceValue(instance.definitionId, 'berserk_minimum_rage', 'const', resolved.level)
      || liveActiveEffects(state).some(effect => effect.definitionId === instance.definitionId))) return false;
  if (definition.absorb) {
    if (sourceValue(instance.definitionId, definition.absorb.pctStat,
      definition.absorb.pctSource ?? 'const', resolved.level) === null)
      return false;
    if (definition.absorb.steelskin) {
      if (scaledGemRowValue(instance.definitionId,
        'quick_guard_damage_absorb_limit', resolved.level) === null)
        return false;
    } else if (definition.absorb.molten) {
      for (const [stat, source] of [
        ['molten_shell_damage_absorb_limit_%_of_armour', 'const'],
        ['molten_shell_max_damage_absorbed', 'const'],
        ['molten_shell_%_of_absorbed_damage_dealt_as_reflected_fire', 'row']])
        if (sourceValue(instance.definitionId, stat, source, resolved.level) === null)
          return false;
    } else if (definition.absorb.stageHealthStat) {
      if (sourceValue(instance.definitionId, definition.absorb.stageHealthStat, 'row', resolved.level) === null
        || sourceValue(instance.definitionId, definition.absorb.maxStagesStat, 'const', resolved.level) === null
        || sourceValue(instance.definitionId, 'energy_shield_lost_per_minute', 'row', resolved.level) === null)
        return false;
    } else if (definition.absorb.limitStat) {
      if (sourceValue(instance.definitionId, definition.absorb.limitStat, 'row', resolved.level) === null)
        return false;
    }
  }
  if (definition.arcaneCloak) {
    for (const stat of ['arcane_cloak_consume_%_of_mana',
      'arcane_cloak_gain_%_of_consumed_mana_as_lightning_damage',
      'arcane_cloak_damage_absorbed_%'])
      if (sourceValue(instance.definitionId, stat, stat.endsWith('absorbed_%') ? 'const' : 'row', resolved.level) === null)
        return false;
  }
  return true;
}

function queueGuardExplosion(state, effect, absorbed) {
  if (!(absorbed > 0) || !(effect.reflectPct > 0)) return;
  (state.pendingGuardExplosions ??= []).push({
    definitionId: effect.definitionId,
    amount: absorbed * effect.reflectPct,
    at: state.elapsed,
  });
}

export function castActiveEffect(state, instance, level, quality, context = {}) {
  const definition = ACTIVE_EFFECT_DEFINITIONS[instance.definitionId];
  if (!canCastActiveEffect(state, instance, level, quality, context)) return null;
  const resolved = resolveActiveEffect(instance.definitionId, level, quality, context);
  if (!resolved) return null;
  let duration = resolved.duration * (context.durationFactor ?? 1);
  if (definition.enduranceDuration && context.enduranceCharges > 0) {
    const perCharge = sourceValue(instance.definitionId,
      'buff_effect_duration_+%_per_removable_endurance_charge_limited_to_5', 'const', resolved.level);
    duration *= 1 + (perCharge ?? 0) / 100 * Math.min(5, context.enduranceCharges);
  }
  const effect = {
    instanceId: instance.id,
    definitionId: instance.definitionId,
    level: resolved.level,
    quality,
    at: state.elapsed,
    // Finite open end survives JSON saving; only Rage depletion ends
    // Berserk, so duration modifiers cannot extend or shorten it.
    until: definition.berserk ? Number.MAX_SAFE_INTEGER : state.elapsed + duration,
    ...(definition.berserk ? {rageLossProgress: 0} : {}),
    ...(definition.kind === 'warcry' && Number.isFinite(context.power)
      ? {power: context.power} : {}),
    ...(context.autoexerted ? {autoexerted: true} : {}),
    ...(definition.endurancePerCharge && context.enduranceCharges > 0
      ? {enduranceCharges: context.enduranceCharges} : {}),
  };
  // Enduring Cry life burst: level-row life regenerated over 1 second
  // from cast (manual casts only; autoexerted grants no buff).
  if (instance.definitionId === 'pob-enduring-cry' && !context.autoexerted) {
    const burst = sourceValue(instance.definitionId,
      'regenerate_x_life_over_1_second_on_skill_use_or_trigger', 'row', resolved.level);
    if (burst !== null) {
      effect.regenRate = burst * (1 + (context.buffEffect || 0));
      effect.regenUntil = state.elapsed + 1;
    }
  }
  // Rallying Cry ally buff snapshot: added damage equal to 3% of
  // main-hand weapon damage per 5 power, all damage types, scaled by
  // warcry buff effect at cast. Minions receive double at consumption.
  if (instance.definitionId === 'pob-rallying-cry' && !context.autoexerted
      && context.weaponDamage) {
    const steps = Math.floor((context.power ?? 10) / 5);
    const scale = .03 * steps * (1 + (context.buffEffect || 0));
    const added = {};
    for (const [type, range] of Object.entries(context.weaponDamage)) {
      const min = (range?.[0] || 0) * scale, max = (range?.[1] || 0) * scale;
      if (max > 0) added[type] = [min, max];
    }
    if (Object.keys(added).length) effect.rallyingAdded = added;
  }
  if (definition.absorb) {
    const pctValue = sourceValue(instance.definitionId, definition.absorb.pctStat,
      definition.absorb.pctSource ?? 'const', resolved.level);
    let limit = null;
    if (definition.absorb.steelskin) {
      limit = scaledGemRowValue(instance.definitionId,
        'quick_guard_damage_absorb_limit', resolved.level);
    } else if (definition.absorb.molten) {
      const armourPct = sourceValue(instance.definitionId,
        'molten_shell_damage_absorb_limit_%_of_armour', 'const', resolved.level);
      const cap = sourceValue(instance.definitionId,
        'molten_shell_max_damage_absorbed', 'const', resolved.level);
      const reflect = sourceValue(instance.definitionId,
        'molten_shell_%_of_absorbed_damage_dealt_as_reflected_fire', 'row', resolved.level);
      if (armourPct === null || cap === null || reflect === null) return null;
      // Capacity snapshots armour at cast, including the shell's own
      // armour grant scaled by increased armour.
      const armour = Math.max(0, (context.armour ?? 0)
        + (resolved.stats.armor ?? 0) * (1 + (context.armourPct ?? 0)));
      limit = Math.min(cap, armour * armourPct / 100);
      effect.reflectPct = reflect / 100;
      effect.absorbedTotal = 0;
      if (definition.explodeEachHit) effect.explodeEachHit = true;
    } else if (definition.absorb.stageHealthStat) {
      const perStage = sourceValue(instance.definitionId, definition.absorb.stageHealthStat, 'row', resolved.level);
      const stages = sourceValue(instance.definitionId, definition.absorb.maxStagesStat, 'const', resolved.level);
      const drain = sourceValue(instance.definitionId, 'energy_shield_lost_per_minute', 'row', resolved.level);
      if (perStage === null || stages === null || drain === null) return null;
      // Starts at one stage; further stages (and their life) arrive
      // every 0.3s while energy shield is being drained (first 1s).
      limit = perStage;
      effect.stage = 1;
      effect.maxStages = stages;
      effect.stageHealth = perStage;
      effect.drainRate = drain / 60;
      effect.drainUntil = state.elapsed + 1;
    }
    if (pctValue === null || limit === null) return null;
    effect.absorbPct = pctValue / 100;
    effect.absorbLeft = limit;
    effect.absorbCapacity = limit;
  }
  if (definition.arcaneCloak) {
    const consumePct = sourceValue(instance.definitionId, 'arcane_cloak_consume_%_of_mana', 'row', resolved.level);
    const gainPct = sourceValue(instance.definitionId, 'arcane_cloak_gain_%_of_consumed_mana_as_lightning_damage', 'row', resolved.level);
    const absorbPct = sourceValue(instance.definitionId, 'arcane_cloak_damage_absorbed_%', 'const', resolved.level);
    if (consumePct === null || gainPct === null || absorbPct === null) return null;
    const consumed = Math.floor((context.mana ?? 0) * consumePct / 100);
    effect.absorbPct = absorbPct / 100;
    effect.absorbLeft = consumed;
    effect.absorbCapacity = consumed;
    effect.addedLightning = consumed * gainPct / 100;
    effect.manaConsumed = consumed;
  }
  // Recasting replaces the same effect; a replaced Molten Shell
  // explodes for what it had absorbed, as on expiry.
  for (const old of state.activeEffects ?? []) {
    if (old.definitionId === instance.definitionId && !definition.stacking
        && !old.explodeEachHit)
      queueGuardExplosion(state, old, old.absorbedTotal ?? 0);
  }
  state.activeEffects = (state.activeEffects ?? [])
    .filter(entry => entry.definitionId !== instance.definitionId || definition.stacking);
  // Exerts live in their own pool (state.warcryExerts), separate from
  // the timed buff: they do not expire with it. Recasting the same cry
  // resets its pool entry to the new count, never stacks (重置,
  // 2026-12-29 decision); different cries hold separate entries.
  if (definition.kind === 'warcry' && resolved.empowerCount) {
    const left = resolved.empowerCount + (context.extraExerts || 0);
    state.warcryExerts = (state.warcryExerts ?? [])
      .filter(entry => entry.definitionId !== instance.definitionId);
    state.warcryExerts.push({definitionId: instance.definitionId,
      instanceId: instance.id, left, level: resolved.level,
      ...(context.corruptingCry ? {corruptingCry: context.corruptingCry} : {}),
      ...(context.autoexerted ? {autoexerted: true} : {})});
  }
  if (definition.stacking) {
    const existing = state.activeEffects.filter(entry => entry.definitionId === instance.definitionId);
    if (existing.length >= definition.stacking.max) {
      existing.sort((a, b) => a.until - b.until)[0].until = effect.until;
      return existing[0];
    }
  }
  if (definition.kind === 'guard') {
    const cooldown = GEM_LEVEL_DATA[instance.definitionId]?.cooldowns?.[resolved.level - 1] || 0;
    const qualityRecovery = (GEM_LEVEL_DATA[instance.definitionId]
      ?.qualityStats?.['base_cooldown_speed_+%'] ?? 0) * quality / 100;
    const recovery = (context.cooldownRecovery || 0) + qualityRecovery;
    effect.cooldownDuration = cooldown / Math.max(.01, 1 + recovery);
    state.guardCooldownUntil = effect.until + effect.cooldownDuration;
  }
  state.activeEffects.push(effect);
  return effect;
}

export function liveActiveEffects(state) {
  return (state?.activeEffects ?? []).filter(effect => effect.until > state.elapsed);
}

// Expire timed effects; Molten Shell explodes on expiry. Returns the
// expired entries so the engine can settle side effects.
export function expireActiveEffects(state) {
  const expired = (state.activeEffects ?? [])
    .filter(effect => effect.until <= state.elapsed);
  if (!expired.length) return expired;
  state.activeEffects = state.activeEffects
    .filter(effect => effect.until > state.elapsed);
  for (const effect of expired)
    if (!effect.explodeEachHit)
      queueGuardExplosion(state, effect, effect.absorbedTotal ?? 0);
  return expired;
}

export function activeEffectSignature(state) {
  const effects = liveActiveEffects(state)
    .map(effect => effect.definitionId + ':' + effect.level + ':'
      + (effect.power ?? '') + ':' + (effect.autoexerted ? 1 : 0)
      + ':' + (effect.absorbLeft > 0 ? 1 : 0)
      + ':' + (effect.regenUntil > state.elapsed ? 1 : 0)
      + ':' + (effect.rallyingAdded ? 1 : 0)
      + ':' + (effect.stage ?? '') + ':' + (effect.enduranceCharges ?? ''))
    .join(',');
  const exerts = exertPool(state)
    .map(entry => entry.definitionId + ':' + entry.left).join(',');
  const recent = recentWarcryCount(state);
  const sacrificed = warBringerSacrificedRecently(state) ? 1 : 0;
  const endurance = state.charges?.stacks?.endurance?.length ?? 0;
  if (!effects && !exerts && !recent && !sacrificed) return '';
  return effects + '|' + exerts + '|' + recent + '|' + sacrificed + '|' + endurance;
}

export function applyActiveEffectStats(state, stats) {
  stats.activeEffectSignature = activeEffectSignature(state);
  const boss = Boolean(state.enemy?.isBoss);
  for (const effect of liveActiveEffects(state)) {
    const power = effect.power ?? (boss ? 20 : 10);
    const resolved = resolveActiveEffect(effect.definitionId, effect.level, effect.quality,
      {boss, power, enduranceCharges: effect.enduranceCharges ?? 0});
    if (!resolved) continue;
    const definition = ACTIVE_EFFECT_DEFINITIONS[effect.definitionId];
    const buffScale = resolved.kind === 'warcry'
      ? 1 + (stats.warcryBuffEffect || 0) : 1;
    for (const [field, value] of Object.entries(resolved.stats)) {
      // Enemy-side debuffs are not amplified by warcry buff effect,
      // and autoexerted casts still apply them; buffs to you/allies
      // neither apply nor scale that way.
      const enemySide = field.startsWith('enemy');
      if (effect.autoexerted && !enemySide) continue;
      const scale = enemySide ? 1 : buffScale;
      // Frost Shield crit is per stage actually gained.
      const scaled = definition?.frost && field === 'critChance'
        ? value * (effect.stage ?? 1) : value;
      if (field === 'lessDamageTaken')
        stats[field] = 1 - (1 - (stats[field] ?? 0)) * (1 - scaled * scale);
      else mergeStatValue(stats, field, scaled * scale);
      if (field === 'maxElementalResistance') {
        for (const key of ['maxFireResistance', 'maxColdResistance',
          'maxLightningResistance'])
          stats[key] = (stats[key] ?? 0) + value * scale;
      }
    }
    if (!effect.autoexerted && effect.definitionId === 'pob-enduring-cry') {
      const charges = state.charges?.stacks?.endurance?.length ?? 0;
      const resist = sourceValue(effect.definitionId,
        'resist_all_elements_%_per_endurance_charge', 'const', effect.level) ?? 0;
      const pdr = sourceValue(effect.definitionId,
        'physical_damage_reduction_%_per_endurance_charge', 'const', effect.level) ?? 0;
      stats.resistance = (stats.resistance ?? 0) + resist / 100 * charges * buffScale;
      stats.physicalReduction = (stats.physicalReduction ?? 0)
        + pdr / 100 * charges * buffScale;
      if (effect.regenUntil > state.elapsed)
        stats.regen = (stats.regen ?? 0) + (effect.regenRate || 0);
    }
    if (!effect.autoexerted && effect.rallyingAdded)
      stats.rallyingAllyAdded = effect.rallyingAdded;
    if (effect.addedLightning) {
      stats.addedLightningMin = (stats.addedLightningMin ?? 0) + effect.addedLightning;
      stats.addedLightningMax = (stats.addedLightningMax ?? 0) + effect.addedLightning;
    }
    if (definition?.degen) {
      const perMinute = sourceValue(effect.definitionId, definition.degen.lifePctPerMinuteStat, 'const', effect.level);
      if (perMinute !== null) stats.bloodRageDegenPctPerSecond = perMinute / 100 / 60;
    }
    if (definition?.ragePerSecondStat) {
      const perMinute = sourceValue(effect.definitionId, definition.ragePerSecondStat, 'const', effect.level);
      if (perMinute !== null) stats.warcryRagePerSecond = perMinute / 60 * Math.min(1, Math.floor(power / 5) / 5);
    }
  }
  return stats;
}

// Guard/Frost absorption: returns damage remaining. A depleted pool
// ends the buff immediately (guard cooldown starts then, not at the
// original expiry) and Molten Shell explodes for absorbed damage;
// Vaal Molten Shell explodes on every hit instead.
export function guardAbsorb(state, damage) {
  let remaining = damage;
  for (const effect of [...liveActiveEffects(state)]) {
    if (!(effect.absorbLeft > 0) || remaining <= 0) continue;
    const absorbed = Math.min(effect.absorbLeft, remaining * (effect.absorbPct ?? 0));
    if (absorbed <= 0) continue;
    effect.absorbLeft -= absorbed;
    remaining -= absorbed;
    if (effect.reflectPct) {
      effect.absorbedTotal = (effect.absorbedTotal ?? 0) + absorbed;
      if (effect.explodeEachHit) queueGuardExplosion(state, effect, absorbed);
    }
    if (effect.absorbLeft <= 1e-9) {
      if (!effect.explodeEachHit)
        queueGuardExplosion(state, effect, effect.absorbedTotal ?? 0);
      state.activeEffects = state.activeEffects.filter(entry => entry !== effect);
      if (ACTIVE_EFFECT_DEFINITIONS[effect.definitionId]?.kind === 'guard'
          && effect.cooldownDuration !== undefined)
        state.guardCooldownUntil = state.elapsed + effect.cooldownDuration;
    }
  }
  return remaining;
}

// Gem warcry state: buffs live on activeEffects, exerts in the
// separate non-expiring pool state.warcryExerts, and every cast
// (manual or autoexerted) appends to the independent event log
// state.warcryEvents. "Recently" is a 4-second sliding window over
// that log counted by casts, never derived from live buffs, so a
// recast, an expired buff or an autoexerted cry all count the same
// for every consumer.
export function liveWarcryEffects(state) {
  return liveActiveEffects(state)
    .filter(effect => ACTIVE_EFFECT_DEFINITIONS[effect.definitionId]?.kind === 'warcry');
}
export function exertPool(state) {
  return (state?.warcryExerts ?? []).filter(entry => entry.left > 0);
}
export function empoweredAttackCount(state) {
  return exertPool(state).reduce((sum, entry) => sum + entry.left, 0);
}
// Distinct warcries currently exerting (Echoes/Overexertion count
// cries, not remaining attacks, and never double-count one cry).
export function exertingWarcryCount(state) {
  return new Set(exertPool(state).map(entry => entry.definitionId)).size;
}
export function recordWarcryEvent(state, event) {
  const events = (state.warcryEvents ??= []);
  events.push({at: state.elapsed, ...event});
  // Only the 4s recent window is ever read; prune older casts.
  state.warcryEvents = events.filter(entry => state.elapsed - entry.at < 4);
  return state.warcryEvents[state.warcryEvents.length - 1];
}
export function recentWarcryEvents(state, seconds = 4) {
  return (state?.warcryEvents ?? [])
    .filter(entry => state.elapsed - entry.at >= 0
      && state.elapsed - entry.at < seconds);
}
export function recentWarcryCount(state, seconds = 4) {
  return recentWarcryEvents(state, seconds).length;
}
export function warBringerSacrificedRecently(state, seconds = 4) {
  return recentWarcryEvents(state, seconds).some(entry => entry.sacrificed);
}

export function validateActiveEffects(state) {
  if (!Array.isArray(state.activeEffects)) throw Error('主动效果状态无效。');
  for (const effect of state.activeEffects) {
    const sourceDefinitionId = state.gemInstances?.[effect?.instanceId]?.definitionId;
    if (!effect || !isActiveEffectGem(effect.definitionId)
      || typeof effect.instanceId !== 'string'
      // A Vaal gem owns both versions; a soulless cast keeps the
      // Vaal instance id while producing its normal skill's effect.
      || (sourceDefinitionId !== effect.definitionId
        && vaalBaseSkillId(sourceDefinitionId) !== effect.definitionId)
      || !Number.isInteger(effect.level) || effect.level < 1 || effect.level > 40
      || !Number.isFinite(effect.quality) || effect.quality < 0 || effect.quality > 30
      || !Number.isFinite(effect.at) || effect.at < 0 || effect.at > state.elapsed
      || !Number.isFinite(effect.until) || effect.until <= state.elapsed
      || (ACTIVE_EFFECT_DEFINITIONS[effect.definitionId]?.berserk
        && (effect.until !== Number.MAX_SAFE_INTEGER
          || !Number.isFinite(effect.rageLossProgress)))
      || (effect.power !== undefined && (!Number.isFinite(effect.power)
        || effect.power < 0 || effect.power > 1000))
      || (effect.autoexerted !== undefined && typeof effect.autoexerted !== 'boolean')
      || (effect.absorbLeft !== undefined && (!Number.isFinite(effect.absorbLeft) || effect.absorbLeft < 0))
      || (effect.regenRate !== undefined && (!Number.isFinite(effect.regenRate) || effect.regenRate < 0))
      || (effect.regenUntil !== undefined && !Number.isFinite(effect.regenUntil))
      || (effect.rageLossProgress !== undefined && (!Number.isFinite(effect.rageLossProgress)
        || effect.rageLossProgress < 0 || effect.rageLossProgress >= 1
        || !ACTIVE_EFFECT_DEFINITIONS[effect.definitionId]?.berserk))
      || (effect.rallyingAdded !== undefined && (typeof effect.rallyingAdded !== 'object'
        || effect.rallyingAdded === null
        || Object.values(effect.rallyingAdded).some(range => !Array.isArray(range)
          || range.length !== 2 || range.some(v => !Number.isFinite(v) || v < 0))))
      || ['absorbPct','absorbCapacity','absorbedTotal','reflectPct','cooldownDuration',
        'stageHealth','drainRate','drainUntil','addedLightning','manaConsumed']
        .some(key => effect[key] !== undefined
          && (!Number.isFinite(effect[key]) || effect[key] < 0))
      || ['stage','maxStages','enduranceCharges','warriors'].some(key =>
        effect[key] !== undefined
        && (!Number.isInteger(effect[key]) || effect[key] < 0 || effect[key] > 100))
      || (effect.explodeEachHit !== undefined && typeof effect.explodeEachHit !== 'boolean')) {
      throw Error('主动效果状态无效。');
    }
  }
  if (state.warcryExerts !== undefined) {
    if (!Array.isArray(state.warcryExerts)) throw Error('战吼竭尽池无效。');
    for (const entry of state.warcryExerts) {
      if (!entry || ACTIVE_EFFECT_DEFINITIONS[entry.definitionId]?.kind !== 'warcry'
        || typeof entry.instanceId !== 'string'
        || (entry.level !== undefined && (!Number.isInteger(entry.level)
          || entry.level < 1 || entry.level > 40))
        || !Number.isInteger(entry.left) || entry.left < 0 || entry.left > 1000)
        throw Error('战吼竭尽池无效。');
    }
  }
  if (state.warcryEvents !== undefined) {
    if (!Array.isArray(state.warcryEvents) || state.warcryEvents.length > 1000)
      throw Error('战吼事件日志无效。');
    for (const entry of state.warcryEvents) {
      if (!entry || !Number.isFinite(entry.at) || entry.at < 0
        || entry.at > state.elapsed
        || ACTIVE_EFFECT_DEFINITIONS[entry.definitionId]?.kind !== 'warcry'
        || (entry.power !== undefined && (!Number.isFinite(entry.power)
          || entry.power < 0 || entry.power > 1000)))
        throw Error('战吼事件日志无效。');
    }
  }
}
