import {conversionPlan, resolveConversions} from '../combat/conversion.mjs';
import {elements, sourceConversions, hitEffects} from './pob-active-source.mjs';

const types = ['physical', ...elements, 'chaos'];
const empty = () => ({physical:0, fire:0, cold:0, lightning:0, chaos:0});
const more = (percent = 0, stacks = 1) => 1 + percent * stacks / 100;

// Shared min/max endpoint selection for scalar or {min,max} ranges.
export function rangeEndpoints(value) {
  return typeof value === 'number'
    ? {min:value, max:value} : {min:value.min, max:value.max};
}
function addParts(base, parts, scale = 1) {
  if (!parts) return;
  for (const type of types) {
    const value = parts[type];
    if (value === undefined) continue;
    const {min, max} = rangeEndpoints(value);
    if (!Number.isFinite(min) || !Number.isFinite(max) || min < 0 || max < min) {
      throw new RangeError('Invalid ' + type + ' damage range');
    }
    base.minimum[type] += min * scale;
    base.maximum[type] += max * scale;
  }
}

function shieldDamage(base, stats, shield) {
  const armour = shield?.armour ?? 0;
  const evasion = shield?.evasion ?? 0;
  for (const type of ['physical', 'fire', 'cold']) {
    for (const endpoint of ['minimum', 'maximum']) {
      const flat = stats['off_hand_local_' + endpoint + '_added_' + type + '_damage'];
      if (flat === undefined) continue;
      const per = 'off_hand_' + endpoint + '_added_' + type + '_damage_per_15_shield_';
      base[endpoint][type] += flat
        + Math.floor((armour + evasion) / 15) * (stats[per + 'armour_and_evasion_rating'] ?? 0)
        + Math.floor(armour / 15) * (stats[per + 'armour'] ?? 0)
        + Math.floor(evasion / 15) * (stats[per + 'evasion'] ?? 0);
    }
  }
}

function resourceDamage(base, source, context, effectiveness) {
  const {stats} = source;
  const life = context.maxLife ?? 0;
  const mana = context.maxMana ?? 0;
  const energyShield = context.maxEnergyShield ?? 0;
  const missing = Math.max(0, (context.unreservedMana ?? mana) - (context.mana ?? mana));
  addParts(base, {
    fire:life * (stats['spell_base_fire_damage_%_maximum_life'] ?? 0) / 100,
    chaos:(life * (stats['skill_base_chaos_damage_%_maximum_life'] ?? 0)
      + energyShield * (stats['skill_base_chaos_damage_%_maximum_energy_shield'] ?? 0)) / 100,
    lightning:missing * (stats['mana_void_gain_%_missing_unreserved_mana_as_base_lightning_damage'] ?? 0) / 100,
  });
  addParts(base, {
    fire:life * (stats['added_fire_damage_to_attacks_equal_to_%_maximum_life'] ?? 0) / 100,
    physical:mana * (stats['added_physical_damage_to_attacks_equal_to_%_maximum_mana'] ?? 0) / 100,
    lightning:mana * (stats['attack_skills_have_added_lightning_damage_equal_to_%_of_maximum_mana'] ?? 0) / 100,
  }, effectiveness);
  if (context.atMaxRuin && stats['dark_pact_sacrifice_%_life_from_max_ruin']) {
    const sacrificed = life * stats['dark_pact_sacrifice_%_life_from_max_ruin'] / 100;
    addParts(base, {chaos:sacrificed * stats['dark_pact_chaos_damage_added_from_sacrifice_+%'] / 100});
  }
  if (context.dagger && stats['gain_%_of_base_dagger_damage_as_added_spell_damage']) {
    addParts(base, context.dagger, stats['gain_%_of_base_dagger_damage_as_added_spell_damage'] / 100 * effectiveness);
  }
  if (context.burning && stats.global_minimum_added_fire_damage_vs_burning_enemies !== undefined) {
    addParts(base, {fire:{min:stats.global_minimum_added_fire_damage_vs_burning_enemies,
      max:stats.global_maximum_added_fire_damage_vs_burning_enemies}}, effectiveness);
  }
  if (source.origin !== 'unarmed') return;
  for (const [flask, type] of [['sapphire', 'cold'], ['topaz', 'lightning']]) {
    const suffix = type + '_damage_if_used_' + flask + '_flask';
    if (context.flasks?.[flask] && stats['flask_throw_minimum_' + suffix] !== undefined) {
      addParts(base, {[type]:{min:stats['flask_throw_minimum_' + suffix], max:stats['flask_throw_maximum_' + suffix]}}, effectiveness);
    }
  }
  const recovery = context.flasks?.lifeRecovery ?? 0;
  addParts(base, {chaos:recovery * (stats['flask_throw_added_chaos_damage_%_of_flask_life_to_recover'] ?? 0) / 100}, effectiveness);
}

function attackBase(base, source, context, multiplier) {
  const {stats, flags, origin} = source;
  if (origin === 'shield') return shieldDamage(base, stats, context.shield);
  if (origin === 'unarmed') return addParts(base, context.unarmed, multiplier);
  if (origin !== 'weapon') return;
  const both = context.offHand && flags.includes('skill_double_hits_when_dual_wielding');
  const mergedScale = both ? more(stats['active_skill_merged_damage_+%_final_while_dual_wielding'])
    * more(stats['viper_strike_dual_wield_damage_+%_final']) : 1;
  const offHand = !both && context.hand === 'off' && context.offHand;
  const mainScale = offHand ? 1 : more(stats['active_skill_main_hand_weapon_damage_+%_final']);
  addParts(base, offHand || context.weapon, multiplier * mergedScale * mainScale);
  if (both) addParts(base, context.offHand, multiplier * mergedScale);
}

function conditionalScale(source, context) {
  const {stats, flags, effectId} = source;
  // Elemental Hit carries its per-ailment bonus as a flag
  // (elemental_hit_damage_+10%_final_per_enemy_elemental_ailment); only the
  // AltX variant exposes it as a stat (10 + quality). Read both names.
  const elementalHitPerAilment = stats['elemental_hit_damage_+%_final_per_enemy_elemental_ailment']
    ?? (flags.includes('elemental_hit_damage_+10%_final_per_enemy_elemental_ailment') ? 10 : 0);
  const frenzy = context.charges?.frenzy ?? 0;
  const endurance = context.charges?.endurance ?? 0;
  const trauma = context.trauma ?? 0;
  let scale = more(stats['frenzy_skill_attack_damage_+%_final_per_frenzy_charge'], frenzy)
    * more(stats['active_skill_attack_damage_+%_final_per_endurance_charge'], endurance)
    * more(stats['endurance_charge_slam_damage_+%_final_per_endurance_charge_consumed'], context.enduranceSpent ?? 0)
    * more(elementalHitPerAilment, context.elementalAilments ?? 0)
    // Cobra Lash remaining-chain bonus (stat name aligned in hitEffects);
    // applied only when the caller states this hit's remaining chains, so
    // per-hop segment scaling stays the caller's job and is not doubled.
    * more(stats['active_skill_projectile_damage_+%_final_for_each_remaining_chain'], context.remainingChains ?? 0)
    * (context.pierced ? more(stats['projectile_damage_+%_final_if_pierced_enemy']) : 1)
    * more(stats['blood_scythe_damage_+%_final_per_charge'], context.bloodCharges ?? 0)
    * more(stats['voltaxic_burst_hit_and_ailment_damage_+%_final_per_stack'], context.pendingBursts ?? 0)
    * more(stats['trauma_strike_damage_+%_final_per_trauma'], trauma)
    * more(stats['trauma_strike_damage_+%_final_per_trauma_capped'], Math.min(trauma, stats.lose_all_trauma_at_X_trauma ?? trauma))
    * more(stats['disintegrate_damage_+%_final_per_intensity'], context.intensity ?? 0)
    * more(stats['energy_release_damage_+%_final_per_5%_increased_damage_taken_from_shock_on_target'], Math.floor((context.shockPct ?? 0) / 5))
    * more(stats['galvanic_field_damage_+%_final_per_5%_increased_damage_taken_from_shock'], Math.floor((context.shockPct ?? 0) / 5))
    * more(stats['frostblink_damage_+%_final_per_5%_chill_effect_on_target'], Math.floor((context.chillPct ?? 0) / 5));
  if (context.closeRange) scale *= more(stats['groundslam_damage_to_close_targets_+%_final']);
  if (context.fullLifeEnemy) scale *= more(stats['dual_strike_damage_+%_final_against_enemies_on_full_life']);
  if (context.burning) scale *= more(stats['flame_whip_damage_+%_final_vs_burning_enemies'])
    * more(stats['flamethrower_trap_damage_+%_final_vs_burning_enemies']);
  if (context.stunned) scale *= more(stats['active_skill_damage_+%_final_vs_stunned_enemies']);
  if (context.maxRange) scale *= more(stats['shield_crush_damage_+%_final_from_distance']);
  if (context.attached) scale *= more(stats['sigil_attached_target_hit_damage_+%_final']);
  if (context.stance === 'blood') scale *= more(stats['blood_spears_damage_+%_final_in_blood_stance']);
  if (context.castOnFrostbolt) scale *= more(stats['ice_nova_damage_when_cast_on_frostbolt_+%_final'])
    * more(stats['active_skill_if_used_through_frostbolt_damage_+%_final']);
  if (effectId === 'IceCrash') {
    if (context.wave === 2) scale *= more(stats['ice_crash_second_hit_damage_+%_final']);
    if (context.wave === 3) scale *= more(stats['ice_crash_third_hit_damage_+%_final']);
  }
  return scale;
}

// Weapon base and added damage enter separate terms in CalcOffence.lua. Callers
// can supply scalar or {min,max} parts, including non-physical weapon bases.
export function buildHit(source, context, element) {
  const {stats, fields, flags} = source;
  const base = {minimum:empty(), maximum:empty()};
  const weaponMultiplier = fields.baseMultiplier ?? 1;
  const addedEffectiveness = fields.damageEffectiveness ?? 1;
  attackBase(base, source, context, weaponMultiplier);
  for (const range of source.ranges) {
    if (range.status !== 'present') throw new Error('Incomplete hit endpoints for ' + source.id);
    const key = range.sourceSuffix?.match(/^per_removable_(power|frenzy|endurance)_charge$/)?.[1];
    const count = key ? context.charges?.[key] ?? 0 : 1;
    const scale = range.category === 'added' ? addedEffectiveness : 1;
    addParts(base, {[range.damageType]:{min:range.minimum, max:range.maximum}}, count * scale);
  }
  addParts(base, context.added, addedEffectiveness);
  // Skill-granted flat added damage (Smite/Vaal Smite lightning) is a level
  // row, scaled by added-damage effectiveness like other added damage.
  for (const type of types) {
    const minimum = stats['minimum_added_' + type + '_damage_from_skill'];
    const maximum = stats['maximum_added_' + type + '_damage_from_skill'];
    if (minimum !== undefined && maximum !== undefined) {
      addParts(base, {[type]:{min:minimum, max:maximum}}, addedEffectiveness);
    }
  }
  resourceDamage(base, source, context, addedEffectiveness);
  const convert = sourceConversions(source, context, element);
  const conversions = conversionPlan({skill:convert, supports:context.conversions});
  if (stats['skill_lightning_damage_%_to_convert_to_chaos']) {
    const firstElement = conversions.findIndex(edge => edge.from !== 'physical');
    conversions.splice(firstElement < 0 ? conversions.length : firstElement, 0,
      {from:'lightning', to:'chaos', amount:stats['skill_lightning_damage_%_to_convert_to_chaos'] / 100, source:source.id, skill:true});
  }
  const gained = [...(context.gained ?? [])];
  if (stats['physical_damage_%_to_add_as_cold']) {
    gained.push({from:'physical', to:'cold', amount:stats['physical_damage_%_to_add_as_cold'] / 100, source:source.id});
  }
  const damageTypes = flags.includes('elemental_hit_no_physical_chaos_damage') ? element ? [element] : elements : types;
  const scale = conditionalScale(source, context);
  // Hexblast (3.19): 40% more hit / 15% more ailment damage per 5 Doom
  // on the consumed hex (constant stats), not the 3.20 if-hexed bonus.
  const doomStacks = (context.hexDoom || 0) / 5;
  const hitMore = scale
    * more(stats['hexblast_hit_damage_+%_final_per_5_doom_on_consumed_curse'], doomStacks);
  const ailmentMore = scale * more(stats['active_skill_ailment_damage_+%_final'])
    * more(stats['hexblast_ailment_damage_+%_final_per_5_doom_on_consumed_curse'], doomStacks);
  return {
    base, convert, conversions, gained, damageTypes, hitMore, ailmentMore,
    // Increased-pool fractions from the gem itself; combat adds them to the
    // increased pool (same keys as support.increased), never as a factor.
    sourceIncreasedDamage:source.increasedDamage,
    effects:hitEffects(source, context), weaponMultiplier, addedEffectiveness,
    extraElementChaos:context.extraElementChaos, extraNonChaosChaos:context.extraNonChaosChaos, includePackets:context.includePackets,
  };
}

export function resolvedHit(hit, changes = {}) {
  const conversions = changes.conversions ?? hit.conversions;
  const parts = empty();
  const spreads = empty();
  const base = changes.base ?? hit.base;
  const means = Object.fromEntries(types.map(type => [type, (base.minimum[type] + base.maximum[type]) / 2]));
  const resolved = resolveConversions({parts:means, conversions, gained:hit.gained, extraElementChaos:hit.extraElementChaos, extraNonChaosChaos:hit.extraNonChaosChaos});
  const packets = [];
  for (const packet of resolved.packets) {
    const type = packet.path.at(-1);
    if (!hit.damageTypes.includes(type)) continue;
    const from = packet.path[0];
    const width = packet.amount * (base.maximum[from] - base.minimum[from]) / (2 * means[from]);
    parts[type] += packet.amount;
    spreads[type] += width;
    if (hit.includePackets) packets.push({...packet, minimum:packet.amount - width, maximum:packet.amount + width});
  }
  const result = {hitParts:parts, hitSpreads:spreads, hit:Object.values(parts).reduce((sum, value) => sum + value, 0)};
  if (hit.includePackets) result.packets = packets;
  return result;
}

export function explosionHit(hit, amount, addedFire = 0) {
  const base = {minimum:empty(), maximum:empty()};
  for (const type of types) {
    base.minimum[type] = hit.base.minimum[type] * amount;
    base.maximum[type] = hit.base.maximum[type] * amount;
  }
  addParts(base, {fire:addedFire});
  return resolvedHit(hit, {base});
}

export function fixedHit(damageType, amount) {
  const hitParts = empty();
  hitParts[damageType] = amount;
  return {hit:amount, hitParts, hitSpreads:empty()};
}

export function pobActiveExposure(segment, dealtParts) {
  if (!segment.effects?.exposure || !dealtParts) return null;
  const highest = Math.max(...elements.map(type => dealtParts[type] ?? 0));
  if (highest <= 0) return null;
  return {...segment.effects.exposure, types:elements.filter(type => dealtParts[type] === highest)};
}
