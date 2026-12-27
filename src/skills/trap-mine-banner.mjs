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
// - Banners: placing consumes all Valour (max 50); the placed aura's
//   effect and area grow per Valour consumed (source rows
//   banner_buff_effect_+%_final_per_resource /
//   banner_area_of_effect_+%_final_per_resource). While a banner is
//   placed you cannot gain Valour unless a modifier says otherwise
//   (Perfidy / Inspirational: stats.placedBannerGainValour).
import {GEM_LEVEL_DATA} from '../data/gem-level-data.mjs';

export const TRAP_BASE_LIMIT = 15;
export const MINE_BASE_LIMIT = 15;
export const TRAP_THROW_SECONDS = 1;
export const MINE_THROW_SECONDS = 0.3;
// One fixed tick: a thrown trap triggers on the pack in front of it.
export const TRAP_TRIGGER_DELAY = 0.25;
export const VALOUR_MAX = 50;
export const BANNER_IDS = Object.freeze(['pob-war-banner', 'pob-dread-banner', 'pob-defiance-banner']);
export const isBannerId = id => BANNER_IDS.includes(id);
export const DETONATE_MINES_ID = 'pob-gem-detonate-mines';

// Stats contract consumed by this system (legendary/passive batches
// produce these keys; fractions, not percent points). Existing mod
// channels (trapThrowSpeed, trapCooldownRecovery, mineThrowSpeed,
// mineDurationPct, bannerDurationPct from ascendancy) merge into the
// contract keys in mergeTrapMineBannerStats.
export const TRAP_MINE_BANNER_STAT_KEYS = Object.freeze([
  'trapDamagePct', 'mineDamagePct', 'trapThrowSpeedPct', 'mineThrowSpeedPct',
  'trapLimit', 'mineLimit', 'trapDurationPct', 'mineDurationPct',
  'trapCooldownRecoveryPct', 'additionalTraps', 'additionalMines',
  'valourGainPct', 'bannerEffectPct', 'bannerDurationPct',
  // Perfidy / Inspirational hooks.
  'placedBannerGainValour',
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
  result.trapThrowSpeedPct += result.trapThrowSpeed || 0;
  result.mineThrowSpeedPct += result.mineThrowSpeed || 0;
  result.trapCooldownRecoveryPct += result.trapCooldownRecovery || 0;
  return result;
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
    // Aura magnitude rows (percent points in the source).
    meleePhysicalMorePct: row['war_banner_physical_damage_+%_final_with_melee_skills'] ?? 0,
    accuracyPct: (row['accuracy_rating_+%'] ?? 0) / 100,
    blockPct: (row['additional_block_%'] ?? 0) / 100,
    lifeOnBlock: row.recover_X_life_on_block ?? 0,
    movementSpeedPct: (row['base_movement_velocity_+%'] ?? 0) / 100,
    suppressionPct: (row['base_spell_suppression_chance_%'] ?? 0) / 100,
    suppressedDamageTakenFlat: row['damage_taken_+_from_suppressed_hits'] ?? 0,
    effectPerValourPct: row['banner_buff_effect_+%_final_per_resource'] ?? 0,
    areaPerValourPct: row['banner_area_of_effect_+%_final_per_resource'] ?? 0,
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
  const valour = Math.max(0, Math.min(VALOUR_MAX, placed.valour || 0));
  const scale = (1 + valour * aura.effectPerValourPct / 100)
    * (1 + (stats.bannerEffectPct || 0)) * (1 + (stats.auraEffectPct || 0));
  return {
    ...aura,
    valour,
    scale,
    meleePhysicalMorePct: aura.meleePhysicalMorePct * scale,
    accuracyPct: aura.accuracyPct * scale,
    blockPct: aura.blockPct * scale,
    lifeOnBlock: aura.lifeOnBlock * scale,
    movementSpeedPct: aura.movementSpeedPct * scale,
    suppressionPct: aura.suppressionPct * scale,
    suppressedDamageTakenFlat: aura.suppressedDamageTakenFlat * scale,
    areaOfEffectPct: valour * aura.areaPerValourPct / 100
      * (1 + (stats.bannerEffectPct || 0)),
  };
}
