// Trap / mine / banner runtime rules (wired 2026-12-27, user decision
// after the pack abstraction). Pure helpers shared by the engine, the
// settings UI and the tests; combat settlement itself stays in engine.
//
// Original anchors:
// - Base trap limit and base mine limit are both 15
//   (characterConstants.base_number_of_remote_mines_allowed; traps use
//   the same base cap, Multiple/Cluster Traps raise it per support).
// - Trap throw time is 1s, mine throw time 0.3s (PoB CalcSetup clocks),
//   scaled by throwing speed. Cooldown trap skills recover through
//   trap cooldown recovery on top of global recovery.
// - Mines detonate in placement order as one sequence; Blastchain Mine
//   grants more damage per prior mine in the sequence (source row
//   support_remote_mine_damage_+%_final_per_mine_detonation_cascade).
// - Banners: placing consumes all Valour (base max 50, raised by
//   stats.maxValourBonus); the placed aura's effect and area grow per
//   Valour consumed (source rows
//   banner_buff_effect_+%_final_per_resource /
//   banner_area_of_effect_+%_final_per_resource). While a banner is
//   placed you cannot gain Valour unless a modifier says otherwise
//   (Worthy Causes: stats.placedBannerGainValour). Perfidy (3.19)
//   raises the placed-banner limit to 2 and melee hits grant stages
//   to carried banners, up to 5 per second.
import {GEM_LEVEL_DATA} from '../data/gem-level-data.mjs';

export const TRAP_BASE_LIMIT = 15;
export const MINE_BASE_LIMIT = 15;
// One fixed tick: a thrown trap triggers on the pack in front of it.
export const TRAP_TRIGGER_DELAY = 0.25;
export const VALOUR_MAX = 50;
export const BANNER_IDS = Object.freeze(['pob-war-banner', 'pob-dread-banner', 'pob-defiance-banner']);
export const isBannerId = id => BANNER_IDS.includes(id);
export const DETONATE_MINES_ID = 'pob-gem-detonate-mines';

// Stats contract consumed by this system (legendary/passive batches
// produce these keys; fractions, not percent points). Existing mod
// channels (trapPct/minePct from passives, equipment and cluster
// jewels; trapThrowSpeed, trapCooldownRecovery, mineThrowSpeed)
// merge into the contract keys in mergeTrapMineBannerStats.
export const TRAP_MINE_BANNER_STAT_KEYS = Object.freeze([
  'trapDamagePct', 'mineDamagePct', 'trapThrowSpeedPct', 'mineThrowSpeedPct',
  'trapLimit', 'mineLimit', 'trapDurationPct', 'mineDurationPct',
  'trapCooldownRecoveryPct', 'additionalTraps', 'additionalMines',
  'valourGainPct', 'bannerEffectPct', 'bannerDurationPct',
  'bannerAreaPct', 'maxValourBonus',
  // Worthy Causes hook; Perfidy 3.19 limit/stage/random-mod keys.
  'placedBannerGainValour', 'bannerLimitBonus', 'meleeHitBannerStage',
  'perfidyBannerMods', 'warBannerAdrenalineDurationPct',
  'dreadBannerFortifyMaxBonus', 'defianceBannerTauntDurationPct',
  // Banner notables: Defiant Stand (charges at maximum Valour),
  // Rallying Icon (elemental resistances), Bannerman (linger),
  // Awe and Terror (explode near the banner).
  'enduranceChargeOnFullValourBanner', 'frenzyChargeOnFullValourBanner',
  'bannerElementalResistancePct', 'bannerLingerSeconds',
  'bannerExplodeChance', 'bannerExplodeLifePct',
  // Trap/mine notables: Clever Construction / Efficient Explosives
  // extra trigger/detonation chances, Blast Waves (area + area damage
  // after a recent detonation), Successive Detonations (crit per mine
  // detonated recently, capped).
  'trapAdditionalTriggerChance', 'mineAdditionalDetonationChance',
  'mineAreaIfDetonatedPct', 'mineAreaDamageIfDetonatedPct',
  'critChancePerMineDetonatedPct', 'critChancePerMineDetonatedCapPct',
  'critMultiPerMineDetonatedPct', 'critMultiPerMineDetonatedCapPct',
  // Trap trigger/throw event hooks for legendaries (fractions/chances).
  'powerChargeOnTrapTriggerChance', 'frenzyChargeOnTrapTriggerChance',
  'enduranceChargeOnTrapTriggerChance', 'lifeOnTrapTriggerPct',
  'energyShieldOnTrapTriggerPct', 'phasingOnTrapTriggerSeconds',
  'powerChargeOnTrapThrowChance', 'frenzyChargeOnTrapThrowChance',
  'enduranceChargeOnTrapThrowChance',
  'powerChargeOnMineDetonateChance', 'frenzyChargeOnMineDetonateChance',
  // Legendary recovery batch (2026-12-27): flat trigger recovery,
  // random-charge trigger, throw movement speed, chance-based extra
  // traps, Sunblast trigger/scatter rules, Tremor Rod re-detonation,
  // Slavedriver life cost + trap area, Machina mine leech / charge
  // loss, Curtain Call detonation speed.
  'lifeOnTrapTriggerFlat', 'energyShieldOnTrapTriggerFlat',
  'phasingOnTrapTriggerChance', 'randomChargeOnTrapTriggerChance',
  'movementSpeedOnTrapThrowPct', 'movementSpeedOnTrapThrowSeconds',
  'additionalTrapsChance', 'additionalTrapsMax',
  'trapsCannotBeTriggeredByEnemies', 'trapsThrownRandomly',
  'mineDetonateAdditionalTimes', 'trapSkillsCostLife',
  'trapAreaOfEffectPct', 'mineDamageLifeLeechPct',
  'losePowerChargePerSecondNoDetonate', 'mineDetonationSpeed',
]);

/** Default every contract key to 0 and fold legacy alias channels in. */
export function mergeTrapMineBannerStats(result) {
  for (const key of TRAP_MINE_BANNER_STAT_KEYS) result[key] = result[key] || 0;
  // Passive/equipment/cluster trap & mine damage (trapPct/minePct)
  // join the legendary contract keys; without this fold those nodes
  // and mods never reached trap/mine damage.
  result.trapDamagePct += result.trapPct || 0;
  result.mineDamagePct += result.minePct || 0;
  result.trapThrowSpeedPct += result.trapThrowSpeed || 0;
  result.mineThrowSpeedPct += result.mineThrowSpeed || 0;
  result.trapCooldownRecoveryPct += result.trapCooldownRecovery || 0;
  return result;
}

/** Current maximum Valour: base 50 plus passive/equipment bonus. */
export const maxValourOf = stats =>
  VALOUR_MAX + Math.max(0, Math.trunc(stats?.maxValourBonus || 0));

// Supports that convert the linked skill into a trap/mine skill. The
// converted skill counts as a trap/mine skill for tag-scoped passive
// conditions (crit, penetration, area) even though its own tags do
// not carry 陷阱/地雷.
export const TRAP_CONVERSION_SUPPORT_IDS = Object.freeze([
  'mechanic-rune-trap', 'pob-support-trap',
]);
export const MINE_CONVERSION_SUPPORT_IDS = Object.freeze([
  'mechanic-rune-mine', 'pob-support-blastchain-mine',
  'pob-support-high-impact-mine',
]);

/** Skill tags plus 陷阱/地雷 when a conversion support is linked. */
export function effectiveDeploymentTags(tags, supportIds = []) {
  const out = [...(tags || [])];
  if (supportIds.some(id => TRAP_CONVERSION_SUPPORT_IDS.includes(id))
      && !out.includes('陷阱')) out.push('陷阱');
  if (supportIds.some(id => MINE_CONVERSION_SUPPORT_IDS.includes(id))
      && !out.includes('地雷')) out.push('地雷');
  return out;
}

/**
 * Mines detonated within the last `seconds` (Recently = 4s). The log
 * holds one timestamp per detonation, pruned by the engine.
 */
export function recentMineDetonationCount(state, seconds = 4) {
  const log = state?.mineDetonationLog;
  if (!Array.isArray(log)) return 0;
  return log.filter(at => state.elapsed - at < seconds).length;
}

/** Current trap cap: base + stats + linked support extra limit. */
export const trapLimitOf = (stats, support) =>
  Math.max(1, TRAP_BASE_LIMIT + Math.trunc(stats?.trapLimit || 0)
    + Math.trunc(support?.trap?.extraLimit || 0));

/** Current mine cap: base + stats + linked support extra limit. */
export const mineLimitOf = (stats, support) =>
  Math.max(1, MINE_BASE_LIMIT + Math.trunc(stats?.mineLimit || 0)
    + Math.trunc(support?.mine?.extraLimit || 0));

/**
 * Detonation-threshold choices (user定版): the ceiling is the current
 * mine limit; when one throw places several mines the choices are
 * multiples of the per-throw count, capped at the limit (the cap
 * itself is always offered so the full stack stays reachable).
 */
export function mineThresholdOptions(limit, perThrow = 1) {
  const cap = Math.max(1, Math.trunc(limit) || 1);
  const step = Math.max(1, Math.trunc(perThrow) || 1);
  const options = [];
  for (let value = step; value < cap; value += step) options.push(value);
  options.push(cap);
  return options;
}

/** Clamp a stored threshold into the current options (limit changes). */
export function clampMineThreshold(threshold, limit, perThrow = 1) {
  const options = mineThresholdOptions(limit, perThrow);
  const value = Math.trunc(threshold) || options[0];
  if (value >= options.at(-1)) return options.at(-1);
  return options.find(option => option >= value) ?? options.at(-1);
}

/**
 * Valour gained for one cleared encounter (pack abstraction: settled
 * per encounter, not per member trigger). Normal members grant 1,
 * magic members 2, a rare leader 5 plus its minions, a boss 20 —
 * mirroring the original per-kill rarity weighting at pack scale.
 */
export function valourGainForEncounter(enemy) {
  if (!enemy) return 0;
  if (enemy.isBoss) return 20;
  const size = Math.max(1, enemy.pack?.size || 1);
  if (enemy.rarity === 'rare') return 5 + Math.max(0, size - 1);
  if (enemy.rarity === 'magic') return size * 2;
  return size;
}

/** Placed-banner aura values from the source level row. */
export function bannerAura(id, level = 1, quality = 0) {
  const data = GEM_LEVEL_DATA[id];
  if (!data || !isBannerId(id)) return null;
  const index = Math.max(0, Math.min(data.sourceLevelRows.length - 1, Math.trunc(level) - 1));
  const row = data.sourceLevelRows[index].statValues;
  const durationMs = (data.constantStats?.base_skill_effect_duration ?? 10000)
    + Math.trunc(quality) * (data.qualityStats?.base_skill_effect_duration ?? 0);
  return {
    id,
    duration: durationMs / 1000,
    // 3.19 aura rows (the newer Valour-rework field names this read
    // before do not exist in the 3.19 rows, so every banner aura
    // settled as zero). Quality is aura effect 0.5%/point.
    qualityEffectPct: (data.qualityStats?.['aura_effect_+%'] ?? 0) * quality / 100,
    meleePhysicalMorePct: 0,
    accuracyPct: (row['accuracy_rating_+%'] ?? 0) / 100,
    // War Banner: enemies take increased physical damage.
    physicalTakenPct: (row['physical_damage_taken_+%'] ?? 0) / 100,
    // Dread Banner: enemies have less accuracy, impale chance/effect.
    enemyAccuracyLessPct: -(row['puresteel_banner_accuracy_rating_+%_final'] ?? 0) / 100,
    impaleChancePct: (data.constantStats?.['attacks_impale_on_hit_%_chance'] ?? 0) / 100,
    impaleEffectPct: (row['impale_debuff_effect_+%'] ?? 0) / 100,
    // Defiance Banner: armour/evasion increased, enemies less crit.
    armourEvasionPct: (row['evasion_and_physical_damage_reduction_rating_+%'] ?? 0) / 100,
    enemyCritLessPct: -(row['armour_evasion_banner_critical_strike_chance_+%'] ?? 0) / 100,
    blockPct: 0,
    lifeOnBlock: 0,
    movementSpeedPct: 0,
    suppressionPct: 0,
    suppressedDamageTakenFlat: 0,
    effectPerValourPct: data.constantStats?.['banner_buff_effect_+%_per_stage'] ?? 0,
    areaPerValourPct: data.constantStats?.['banner_area_of_effect_+%_per_stage'] ?? 0,
  };
}

/**
 * Effective placed-banner aura: base rows scaled by consumed Valour,
 * banner effect and aura effect. Area per Valour feeds the pack
 * multiplier channel (wider banner covers more of the pack).
 */
export function placedBannerEffect(placed, stats = {}) {
  if (!placed) return null;
  const aura = bannerAura(placed.id, placed.level, placed.quality);
  if (!aura) return null;
  const valour = Math.max(0, Math.min(maxValourOf(stats), placed.valour || 0));
  const scale = (1 + valour * aura.effectPerValourPct / 100)
    * (1 + (stats.bannerEffectPct || 0)) * (1 + (stats.auraEffectPct || 0))
    * (1 + (aura.qualityEffectPct || 0));
  return {
    ...aura,
    valour,
    scale,
    meleePhysicalMorePct: aura.meleePhysicalMorePct * scale,
    accuracyPct: aura.accuracyPct * scale,
    physicalTakenPct: aura.physicalTakenPct * scale,
    enemyAccuracyLessPct: aura.enemyAccuracyLessPct * scale,
    impaleChancePct: aura.impaleChancePct,
    impaleEffectPct: aura.impaleEffectPct * scale,
    armourEvasionPct: aura.armourEvasionPct * scale,
    enemyCritLessPct: aura.enemyCritLessPct * scale,
    blockPct: aura.blockPct * scale,
    lifeOnBlock: aura.lifeOnBlock * scale,
    movementSpeedPct: aura.movementSpeedPct * scale,
    suppressionPct: aura.suppressionPct * scale,
    suppressedDamageTakenFlat: aura.suppressedDamageTakenFlat * scale,
    // Rallying Icon: flat elemental resistances granted by the banner,
    // scaled by banner/aura effect but not by consumed Valour.
    attackPct: (stats.bannerPlacedAttackPct || 0) * scale,
    elementalResistancePct: (stats.bannerElementalResistancePct || 0)
      * (1 + (stats.bannerEffectPct || 0)) * (1 + (stats.auraEffectPct || 0)),
    // Banner area: per-Valour area plus increased banner area of
    // effect, both feeding the pack multiplier channel.
    areaOfEffectPct: valour * aura.areaPerValourPct / 100
      * (1 + (stats.bannerEffectPct || 0))
      + (stats.bannerAreaPct || 0),
  };
}


/** Placed-banner limit: 1 base, +1 from Perfidy. */
export const bannerLimitOf = stats =>
  1 + Math.max(0, Math.trunc(stats?.bannerLimitBonus || 0));

/** All placed banners (placedBanners array, legacy placedBanner). */
export function placedBannersOf(state) {
  if (Array.isArray(state?.placedBanners) && state.placedBanners.length)
    return state.placedBanners;
  return state?.placedBanner ? [state.placedBanner] : [];
}

/** Aggregate aura of every active placed banner (Perfidy: two). */
export function placedBannersEffect(state, stats = {}) {
  const now = state?.elapsed ?? 0;
  const effects = placedBannersOf(state)
    .filter(banner => banner.until > now || (banner.lingerUntil || 0) > now)
    .map(banner => placedBannerEffect(banner, stats))
    .filter(Boolean);
  if (!effects.length) return null;
  const sum = key => effects.reduce((total, e) => total + (e[key] || 0), 0);
  return {
    ...effects[effects.length - 1],
    valour: sum('valour'),
    scale: Math.max(...effects.map(e => e.scale || 1)),
    meleePhysicalMorePct: sum('meleePhysicalMorePct'),
    accuracyPct: sum('accuracyPct'),
    physicalTakenPct: sum('physicalTakenPct'),
    enemyAccuracyLessPct: sum('enemyAccuracyLessPct'),
    impaleChancePct: sum('impaleChancePct'),
    impaleEffectPct: sum('impaleEffectPct'),
    armourEvasionPct: sum('armourEvasionPct'),
    enemyCritLessPct: sum('enemyCritLessPct'),
    blockPct: sum('blockPct'),
    lifeOnBlock: sum('lifeOnBlock'),
    movementSpeedPct: sum('movementSpeedPct'),
    suppressionPct: sum('suppressionPct'),
    suppressedDamageTakenFlat: sum('suppressedDamageTakenFlat'),
    attackPct: sum('attackPct'),
    elementalResistancePct: sum('elementalResistancePct'),
    areaOfEffectPct: sum('areaOfEffectPct'),
    banners: effects,
  };
}
