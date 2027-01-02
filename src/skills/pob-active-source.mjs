import {POB_ACTIVE_GEMS} from '../data/pob-active-gem-catalog.mjs';
import {GEM_LEVEL_DATA} from '../data/gem-level-data.mjs';
import {pobGemRuntimeProfile} from './pob-gem-runtime-profile.mjs';
import {isWiredGemId} from './gem-scope.mjs';
import {indexById} from '../core/util.mjs';

const minionTypes = new Set(['Minion', 'CreatesMinion', 'Offering']);
const damageTypes = new Set(['Attack', 'Damage', 'DamageOverTime']);
const conditionalDamage = new Set(['MoltenShell', 'VaalMoltenShell', 'PlagueBearer']);
const sourceCache = new Map();

export const damageGems = POB_ACTIVE_GEMS.filter(gem => gem.category === 'active'
  && (gem.phaseStatus === 'in-scope' || isWiredGemId(gem.id))
  && !gem.skillTypes.some(type => minionTypes.has(type))
  && (gem.skillTypes.some(type => damageTypes.has(type)) || conditionalDamage.has(gem.effectId)));
export const damageGemById = indexById(damageGems);

export function damageOrigin(gem) {
  const source = GEM_LEVEL_DATA[gem.id].sourceSkillDefinition;
  if (source.baseFlags.includes('shieldAttack')) return 'shield';
  if (gem.weaponRequirements?.weaponTypes?.length === 1 && gem.weaponRequirements.weaponTypes[0] === 'None') return 'unarmed';
  if (gem.skillTypes.includes('Attack')) return 'weapon';
  if (source.stats.includes('secondary_minimum_base_physical_damage')) return 'secondary';
  if (source.stats.some(stat => stat.startsWith('spell_minimum_base_'))) return 'spell';
  if (gem.effectId === 'DetonateDeadAltX') return 'corpse';
  if (gem.effectId === 'InfernalCry') return 'on-death';
  if (gem.skillTypes.includes('Guard')) return 'reflect';
  return 'dot';
}

// CalcTools.lua adds each positional value AFTER rounding. A keyed statValues
// table alone loses the first column on Vortex, Exsanguinate and Essence Drain variants.
function positionalValues(raw) {
  const values = {...raw.stats.merged};
  const row = raw.sourceEvidence.sourceLevelRow;
  const names = raw.sourceEvidence.sourceStatNames;
  for (const [index, value] of row.values.entries()) {
    const name = names[index];
    if (names.lastIndexOf(name) === index) continue;
    const mode = row.statInterpolation?.[index] ?? 1;
    if (mode !== 3 && mode !== 1) throw new Error('Unexpected duplicate interpolation for ' + raw.id);
    values[name] += mode === 3 ? Math.floor(raw.damage.nativeEffectiveness.resolvedValue * value + 0.5) : value;
  }
  return values;
}

// Generic "increased damage" stats carried by the gem itself (level row,
// constant or quality). These are increased-pool fractions, NOT more
// multipliers: combat must add them into the same increased pool as
// support.increased (identical key names) before scaling hit/ailment
// packets. Applying them as a factor on the base hit would mis-stack.
const increasedDamageStats = {
  all:'damage_+%', physical:'physical_damage_+%', fire:'fire_damage_+%', cold:'cold_damage_+%',
  lightning:'lightning_damage_+%', chaos:'chaos_damage_+%', elemental:'elemental_damage_+%',
  area:'area_damage_+%', projectile:'projectile_damage_+%', spell:'spell_damage_+%',
  attack:'attack_damage_+%', melee:'melee_damage_+%', dot:'damage_over_time_+%', burn:'burn_damage_+%',
};
export function sourceIncreasedDamage(source) {
  const stats = source?.stats ?? source ?? {};
  const increased = {};
  for (const [key, stat] of Object.entries(increasedDamageStats)) {
    increased[key] = (stats[stat] ?? 0) / 100;
  }
  return Object.freeze(increased);
}

export function activeSource(gem, options = {}) {
  const {level = 1, quality = 0, actorLevel} = options;
  const key = [gem.id, level, quality, actorLevel].join(':');
  if (sourceCache.has(key) && Number.isInteger(level) && Number.isInteger(quality)
    && (actorLevel === undefined || Number.isInteger(actorLevel))) return sourceCache.get(key);
  const raw = pobGemRuntimeProfile(gem.id, {level, quality, actorLevel});
  const row = raw.sourceEvidence.sourceLevelRow;
  const stats = positionalValues(raw);
  const flags = raw.sourceEvidence.sourceStatNames.filter(stat => !Object.hasOwn(row.statValues, stat));
  const ranges = raw.damage.hitRanges.map(range => ({
    ...range, minimum:stats[range.minimumSourceStat], maximum:stats[range.maximumSourceStat],
  }));
  if (stats.secondary_minimum_base_physical_damage !== undefined) {
    ranges.push({category:'base', damageType:'physical', status:'present',
      minimumSourceStat:'secondary_minimum_base_physical_damage', maximumSourceStat:'secondary_maximum_base_physical_damage',
      minimum:stats.secondary_minimum_base_physical_damage, maximum:stats.secondary_maximum_base_physical_damage});
  }
  const source = {
    id:gem.id, effectId:gem.effectId, metadataId:gem.metadataId, source:gem.source,
    origin:damageOrigin(gem), level, quality, actorLevel:raw.actorLevel, skillTypes:gem.skillTypes,
    flags, stats, fields:row.sourceFields, ranges, increasedDamage:sourceIncreasedDamage({stats}), damageOverTime:raw.damage.damageOverTime.map(dot => ({
      ...dot, value:stats[dot.stat], damagePerSecond:stats[dot.stat] / 60,
    })),
    castTime:raw.timing.castTime.value, costs:row.sourceFields.cost,
    cooldownSeconds:raw.timing.cooldown.value, storedUses:row.sourceFields.storedUses,
    weaponRequirements:gem.weaponRequirements, vaal:gem.skillTypes.includes('Vaal') ? {
      soulCost:raw.vaal.soulCost.value, storedUseCapacity:raw.vaal.storedUses.value,
      soulPreventionDuration:raw.vaal.soulPreventionDuration.value,
    } : null,
  };
  // Keep only compact profiles, never the full sequence for every requested level.
  if (sourceCache.size >= 2048) sourceCache.delete(sourceCache.keys().next().value);
  sourceCache.set(key, source);
  return source;
}

export function sourceTiming(source, context) {
  const {fields, stats, origin, effectId} = source;
  const frenzy = context.charges?.frenzy ?? 0;
  const isAttack = source.skillTypes.includes('Attack');
  const speed = context.speedMultiplier ?? 1;
  if (!Number.isFinite(speed) || speed <= 0) throw new RangeError('speedMultiplier must be positive');
  if (!isAttack) {
    const castSpeed = (1 + (stats['base_cast_speed_+%'] ?? 0) / 100)
      * (1 + (stats['active_skill_cast_speed_+%_final'] ?? 0) / 100);
    return source.castTime / (speed * castSpeed);
  }
  const interval = origin === 'shield' ? fields.attackTime / 1000 : context.weaponIntervalSeconds;
  if (interval == null) return null;
  if (!Number.isFinite(interval) || interval <= 0) throw new RangeError('weaponIntervalSeconds must be positive');
  let attackSpeed = 1 + ((stats['attack_speed_+%'] ?? 0) + frenzy * (stats['base_attack_speed_+%_per_frenzy_charge'] ?? 0)) / 100;
  attackSpeed *= 1 + frenzy * (stats['frenzy_skill_attack_speed_+%_final_per_frenzy_charge'] ?? 0) / 100;
  if (context.offHand) attackSpeed *= 1 + (stats['viper_strike_dual_wield_attack_speed_+%_final'] ?? 0) / 100;
  if (effectId === 'CycloneAltX') {
    const stages = Math.min(stats.cyclone_max_number_of_stages,
      Math.floor((context.channelSeconds ?? 0) * 1000 / stats.cyclone_gain_stage_every_x_ms_while_channelling));
    attackSpeed *= 1 + stages * stats['cyclone_attack_speed_+%_final_per_stage'] / 100;
  }
  if (stats.double_strike_max_stages) {
    attackSpeed *= 1 + Math.min(context.stages ?? 0, stats.double_strike_max_stages) * stats['double_strike_attack_speed_+%_final_per_stage'] / 100;
  }
  const base = interval / (1 + (fields.attackSpeedMultiplier ?? 0) / 100)
    + (stats.additional_weapon_base_attack_time_ms ?? 0) / 1000;
  const time = base / (speed * attackSpeed);
  return effectId === 'ScourgeArrow' && !context.state?.stage ? time / 2 : time;
}

export const elements = ['fire', 'cold', 'lightning'];

export function chosenElement(source, context) {
  const stats = source.stats;
  if (!(stats['elemental_strike_physical_damage_%_to_convert'] || stats['skill_convert_%_physical_damage_to_random_element']
      || source.flags.includes('elemental_hit_no_damage_of_unchosen_elemental_type'))) return null;
  if (context.element != null) {
    if (!elements.includes(context.element)) throw new RangeError('Expected fire, cold or lightning');
    return context.element;
  }
  // Deterministic auto-combat selection if the engine has no seeded roll for this use.
  if (context.elementRoll === undefined) return elements[(elements.indexOf(context.state?.lastElement) + 1) % elements.length];
  const candidates = elements.filter(type => type !== context.state?.lastElement);
  const roll = context.elementRoll;
  if (!(roll >= 0 && roll < 1)) throw new RangeError('elementRoll must be in [0, 1)');
  return candidates[Math.floor(roll * candidates.length)];
}

export function sourceConversions(source, context, element) {
  const {stats, effectId} = source;
  const physical = {};
  for (const type of [...elements, 'chaos']) {
    const value = stats['skill_physical_damage_%_to_convert_to_' + type];
    if (value > 0) physical[type] = value / 100;
  }
  const randomConversion = stats['elemental_strike_physical_damage_%_to_convert'] ?? stats['skill_convert_%_physical_damage_to_random_element'];
  if (randomConversion && element) physical[element] = randomConversion / 100;
  if (effectId === 'Hydrosphere' && context.sphereShocked) {
    physical.lightning = context.sphereFrozen ? 0.5 : 1;
    physical.cold = 1 - physical.lightning;
  }
  return physical;
}

export function nativeDotRule(source, dot) {
  const {effectId, flags, stats} = source;
  const secondary = dot.stat.startsWith('secondary_') || effectId === 'StormCallAltX' || effectId === 'CorruptingFever';
  let durationStat = secondary ? 'base_secondary_skill_effect_duration' : 'base_skill_effect_duration';
  if (effectId === 'SearingBond') durationStat = 'base_totem_duration';
  if (effectId === 'VaalFirestorm') durationStat = 'firestorm_drop_burning_ground_duration_ms';
  const type = dot.stat.match(/base_(physical|fire|cold|lightning|chaos)_damage/)[1];
  let maxStacks = stats.display_max_blight_stacks;
  if (effectId === 'CorruptingFever') maxStacks = 10;
  if (effectId === 'Exsanguinate' || effectId === 'ExsanguinateAltX') maxStacks = 3;
  const stacking = maxStacks || effectId === 'ToxicRain' || effectId === 'ToxicRainAltY';
  const rule = {
    kind:'native-dot', type, levelStat:dot.stat, durationStat,
    hitless:source.origin === 'dot', repeatPolicy:stacking ? 'stacking' : 'strongest',
    spellDamage:flags.includes('spell_damage_modifiers_apply_to_skill_dot'),
    projectileDamage:flags.includes('projectile_damage_modifiers_apply_to_skill_dot'),
  };
  if (maxStacks) rule.maxStacks = maxStacks;
  if (stats.display_max_fire_beam_stacks) {
    rule.stageCountStat = 'display_max_fire_beam_stacks';
    rule.stageDamageStat = 'fire_beam_additional_stack_damage_+%_final';
  }
  return rule;
}

export function hitEffects(source, context = {}) {
  const {stats, flags} = source;
  const combined = stats['chance_to_freeze_shock_ignite_%'] ?? 0;
  const blood = context.stance === 'blood';
  const chance = value => Math.min(1, Math.max(0, value / 100));
  const third = (context.useIndex ?? 1) % 3 === 0;
  const power = context.charges?.power ?? 0;
  const shocked = context.shocked ?? (context.shockPct > 0);
  // Crit: criticalChanceIncrease / criticalMultiplierBonus are the fields
  // pob-active-combat already consumes per segment. The source* aliases carry
  // the same values for segment kinds that override the plain fields with a
  // stage-specific bonus (Ice Spear second form, Bladefall stages), so combat
  // can sum source + stage instead of losing the gem's own crit stats.
  const criticalChanceIncrease = ((stats['critical_strike_chance_+%'] ?? 0)
    + power * (stats['critical_strike_chance_+%_per_power_charge'] ?? 0)
    + (context.bleeding ? stats['critical_strike_chance_+%_vs_bleeding_enemies'] ?? 0 : 0)
    + (shocked ? stats['critical_strike_chance_+%_vs_shocked_enemies'] ?? 0 : 0)) / 100;
  const criticalMultiplierBonus = ((stats['base_critical_strike_multiplier_+'] ?? 0)
    + power * (stats['critical_strike_multiplier_+_per_power_charge'] ?? 0)) / 100;
  return {
    // Increased-pool fractions from the gem's own stats (see
    // sourceIncreasedDamage); combat adds these to support.increased.
    sourceIncreasedDamage:source.increasedDamage ?? sourceIncreasedDamage(source),
    criticalChanceIncrease, sourceCriticalChanceIncrease:criticalChanceIncrease,
    criticalMultiplierBonus, sourceCriticalMultiplierBonus:criticalMultiplierBonus,
    // Flat addition to base crit chance as a fraction (600 -> +6% base).
    criticalBaseChanceBonus:(stats.additional_base_critical_strike_chance ?? 0) / 10000,
    criticalMultiplierBonusAtMaxStages:(stats['blade_flurry_critical_strike_multiplier_+_while_at_max_stages'] ?? 0) / 100,
    // Ailment duration / effect are increased-pool fractions; dot multipliers
    // are additive fractions for the dot-multiplier pool (1 + total), and
    // *More fields are true more factors. Combat adds the fractions to the
    // matching character stats (ailmentDurationPct, poisonDotMultiplier, ...)
    // and multiplies rates/durations by the More factors.
    ailmentDurationIncreased:((stats['base_all_ailment_duration_+%'] ?? 0)
      + (stats['ailment_duration_+%'] ?? 0)) / 100,
    elementalAilmentDurationIncreased:(stats['base_elemental_status_ailment_duration_+%'] ?? 0) / 100,
    coldAilmentDurationIncreased:(stats['cold_ailment_duration_+%'] ?? 0) / 100,
    lightningAilmentDurationIncreased:(stats['lightning_ailment_duration_+%'] ?? 0) / 100,
    poisonDurationIncreased:(stats['base_poison_duration_+%'] ?? 0) / 100,
    poisonDurationMore:1 + (stats['active_skill_poison_duration_+%_final'] ?? 0) / 100,
    shockDurationIncreased:((stats['shock_duration_+%'] ?? 0)
      + (stats['skill_buff_grants_shock_duration_+%'] ?? 0)) / 100,
    nonDamagingAilmentEffectIncreased:(stats['non_damaging_ailment_effect_+%'] ?? 0) / 100,
    coldAilmentEffectIncreased:(stats['cold_ailment_effect_+%'] ?? 0) / 100,
    lightningAilmentEffectIncreased:(stats['lightning_ailment_effect_+%'] ?? 0) / 100,
    chillEffectIncreased:(stats['chill_effect_+%'] ?? 0) / 100,
    shockEffectIncreased:(stats['shock_effect_+%'] ?? 0) / 100,
    shockMaxMagnitudeBonus:(stats['shock_maximum_magnitude_+'] ?? 0) / 100,
    chillAsThough:1 + (stats['active_skill_chill_as_though_damage_+%_final'] ?? 0) / 100,
    shockAsThough:1 + (stats['active_skill_shock_as_though_damage_+%_final'] ?? 0) / 100,
    poisonDotMultiplier:(stats['poison_dot_multiplier_+'] ?? 0) / 100,
    criticalPoisonDotMultiplier:(stats['critical_poison_dot_multiplier_+'] ?? 0) / 100,
    fireDotMultiplier:(stats['fire_dot_multiplier_+'] ?? 0) / 100,
    coldDotMultiplier:(stats['cold_dot_multiplier_+'] ?? 0) / 100,
    bleedFaster:(stats['faster_bleed_%'] ?? 0) / 100,
    // Segment-scoped more factors. projectileDamageMore is the gem's own
    // projectile-only factor (Molten Strike balls -50%); it must NOT scale
    // the melee part. hitAilmentDamageWithProjectileMore is already applied
    // as segment scale for melee-projectile skills in pob-active-segments,
    // and sourceAreaDamageMore as cluster-explosion scale there; combat must
    // not apply those two again to segments that already carry them.
    projectileDamageMore:1 + (stats['active_skill_projectile_damage_+%_final'] ?? 0) / 100,
    projectileDotDamageMore:1 + (stats['active_skill_damage_over_time_from_projectile_hits_+%_final'] ?? 0) / 100,
    hitAilmentDamageWithProjectileMore:1 + (stats['active_skill_hit_ailment_damage_with_projectile_+%_final'] ?? 0) / 100,
    sourceAreaDamageMore:1 + (stats['active_skill_area_damage_+%_final'] ?? 0) / 100,
    // Cobra Lash's remaining-chain bonus lives in this stat name, not the
    // cobra_lash_* name pob-active-segments looks up. Fraction per remaining
    // chain, same linear convention as Arc: factor = 1 + value * remaining.
    hitMorePerRemainingChain:(stats['active_skill_projectile_damage_+%_final_for_each_remaining_chain'] ?? 0) / 100,
    piercedEnemyProjectileDamageMore:1 + (stats['projectile_damage_+%_final_if_pierced_enemy'] ?? 0) / 100,
    alwaysPierce:flags.includes('always_pierce') || flags.includes('base_arrows_always_pierce'),
    pierces:flags.includes('always_pierce') || flags.includes('base_arrows_always_pierce') ? 'all'
      : Math.max(0, Math.trunc(stats.projectile_base_number_of_targets_to_pierce
        ?? stats.arrow_base_number_of_targets_to_pierce ?? 0)),
    alwaysHit:flags.includes('global_always_hit'),
    guaranteedCrit:third && flags.includes('glacial_hammer_third_hit_always_crits'),
    freeze:flags.includes('always_freeze') ? 1 : chance((stats['base_chance_to_freeze_%'] ?? 0) + combined),
    // Smite/Vaal Smite carry their shock chance in the _from_skill column
    // (10% at gem level 1, growing per level). Galvanic Field uses the same
    // column as its wait-for-shock event chance, so it is not a hit chance.
    shockChance:chance((stats['base_chance_to_shock_%'] ?? 0) + combined
      + (source.effectId === 'Smite' || source.effectId === 'VaalSmite'
        ? stats['base_chance_to_shock_%_from_skill'] ?? 0 : 0)),
    igniteChance:chance((stats['base_chance_to_ignite_%'] ?? 0) + combined),
    poisonChance:chance(stats['base_chance_to_poison_on_hit_%'] ?? 0),
    bleedChance:flags.includes('global_bleed_on_hit') ? 1 : chance((stats['bleed_on_hit_with_attacks_%'] ?? 0)
      + (blood ? stats['chance_to_bleed_on_hit_%_chance_in_blood_stance'] ?? 0 : 0)),
    impaleChance:chance(stats['attacks_impale_on_hit_%_chance'] ?? stats['impale_on_hit_%_chance'] ?? 0),
    doubleDamage:chance((stats['chance_to_deal_double_damage_%'] ?? 0)
      + (context.bleeding ? stats['chance_to_deal_double_damage_%_vs_bleeding_enemies'] ?? 0 : 0)
      + Math.floor((context.intelligence ?? 0) / 10) * (stats['chance_to_deal_double_damage_%_per_10_intelligence'] ?? 0)),
    freezeAsThough:1 + ((stats['freeze_as_though_dealt_damage_+%'] ?? stats['ice_nova_freeze_as_though_damage_+%_final'] ?? 0)
      + (third ? stats['glacial_hammer_third_hit_freeze_as_though_dealt_damage_+%'] ?? 0 : 0)) / 100,
    poisonMore:1 + (stats['active_skill_poison_damage_+%_final'] ?? 0) / 100,
    igniteMore:1 + (stats['active_skill_ignite_damage_+%_final'] ?? 0) / 100,
    bleedMore:1 + ((stats['active_skill_bleeding_damage_+%_final'] ?? 0)
      + (stats['puncture_bleeding_damage_+%_final'] ?? 0)
      + (blood ? stats['active_skill_bleeding_damage_+%_final_in_blood_stance'] ?? 0 : 0)) / 100,
    bleedDuration:flags.includes('bleed_duration_is_skill_duration') ? stats.base_skill_effect_duration / 1000 : undefined,
    blindChance:chance(stats['global_chance_to_blind_on_hit_%'] ?? 0),
    frenzyChance:source.effectId.startsWith('Frenzy') ? 1 : chance(stats['add_frenzy_charge_on_skill_hit_%'] ?? 0),
    powerOnCritChance:chance(stats['add_power_charge_on_critical_strike_%'] ?? 0),
    powerOnRareHitChance:chance(stats['chance_to_gain_power_charge_on_rare_or_unique_enemy_hit_%'] ?? 0),
    corpseFireFractionOnKill:stats['corpse_explosion_monster_life_%'] === undefined ? undefined : stats['corpse_explosion_monster_life_%'] / 100,
    poisonDuration:source.effectId.startsWith('ViperStrike') ? stats.base_skill_effect_duration / 1000 : undefined,
    elementalPenetration:(stats['base_penetrate_elemental_resistances_%'] ?? 0) / 100,
    firePenetration:(stats['base_reduce_enemy_fire_resistance_%'] ?? 0) / 100,
    cull:flags.includes('kill_enemy_on_hit_if_under_10%_life') ? 0.1 : 0,
    rage:stats.gain_x_rage_on_attack_hit ?? 0,
  };
}
