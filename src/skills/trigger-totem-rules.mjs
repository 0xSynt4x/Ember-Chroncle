import {GEM_LEVEL_DATA} from '../data/gem-level-data.mjs';
import {POB_SUPPORT_SECONDARY} from './pob-support-link-rules.mjs';
import {ancestorTotemLevel} from './ancestral-totems.mjs';
import {equippedGemGroups} from './gem-loadout.mjs';

// Original trigger/totem support mechanics. Damage/cooldown values come from
// the PoB secondary-effect rows in pob-support-link-rules.mjs and the
// GEM_LEVEL_DATA level rows; nothing here invents numbers.
const rowValue = (id, level, stat) =>
  GEM_LEVEL_DATA[id]?.levelRows?.[Math.min(20, Math.max(1, level)) - 1]?.statValues?.[stat];

const secondaryValue = (effect, level) =>
  POB_SUPPORT_SECONDARY[effect]?.values?.[Math.min(40, Math.max(1, level)) - 1];

// Awakened Cast On Critical Strike secondary rows (SupportCastOnCritTriggeredPlus
// in PoB sup_dex.lua): damage % final and base spell cooldown speed %.
const AWAKENED_COC_DAMAGE = [-9,-9,-8,-8,-7,-7,-6,-6,-5,-5,-5,-4,-4,-4,-3,-3,-3,-3,-3,-2];
const AWAKENED_COC_CDR = [10,13,16,19,22,25,28,31,34,37,38,40,41,43,44,46,47,49,50,52];

export const TRIGGER_SUPPORTS = {
  'pob-support-cast-on-critical-strike': {
    event:'crit', partner:'attack', cooldown:.15, manaMultiplier:1.2,
    damagePct:level => secondaryValue('SupportCastOnCriticalStrike', level) ?? 0,
  },
  'pob-support-awakened-cast-on-critical-strike': {
    event:'crit', partner:'attack', manaMultiplier:1.2,
    cooldown:level => .15 / (1 + (AWAKENED_COC_CDR[Math.min(20, Math.max(1, level)) - 1] ?? 0) / 100),
    damagePct:level => AWAKENED_COC_DAMAGE[Math.min(20, Math.max(1, level)) - 1] ?? 0,
  },
  'pob-support-cast-on-melee-kill': {
    event:'meleeKill', partner:'melee', cooldown:.15, manaMultiplier:1.2,
    damagePct:level => secondaryValue('SupportCastOnMeleeKill', level) ?? 0,
  },
  'pob-support-cast-on-death': {
    event:'death', partner:null, cooldown:0, manaMultiplier:0,
    damagePct:level => rowValue('pob-support-cast-on-death', level,
      'cast_on_death_damage_+%_final_while_dead') ?? 0,
  },
  'pob-support-cast-on-ward-break': {
    event:'wardBreak', partner:null, cooldown:1, manaMultiplier:2,
    damagePct:level => rowValue('pob-support-cast-on-ward-break', level,
      'cast_on_ward_break_damage_+%_final') ?? 0,
  },
  'pob-support-cast-while-channelling': {
    // 3.19: triggered spells deal 30% less Damage (constant).
    event:'channel', partner:'channel', manaMultiplier:1.2, damagePct:() => -30,
    period:level => (rowValue('pob-support-cast-while-channelling', level,
      'cast_while_channelling_time_ms') ?? 400) / 1000,
  },
  'pob-support-awakened-cast-while-channelling': {
    event:'channel', partner:'channel', manaMultiplier:1.2, damagePct:() => 0,
    period:level => (rowValue('pob-support-awakened-cast-while-channelling', level,
      'cast_while_channelling_time_ms') ?? 340) / 1000,
  },
  // Cast when Damage Taken: cumulative hit damage taken reaches the level
  // row threshold (528 at lv1, 3272 at lv20), quality lowers it by
  // 0.5%/point. The -65..-27% final damage row already flows through
  // supportBonuses (cast_on_damage_taken_damage_+%_final), so damagePct
  // stays 0 here to avoid double-counting. Supported spells must have a
  // level requirement no higher than the row cap (38..70).
  'pob-support-cast-when-damage-taken': {
    event:'damageTaken', partner:null, cooldown:.25, manaMultiplier:2.5,
    damagePct:() => 0,
    threshold:(level, quality = 0) => Math.floor(
      (rowValue('pob-support-cast-when-damage-taken', level,
        'cast_on_damage_taken_threshold') ?? 528) * (1 - .005 * quality)),
    maxSpellLevelRequirement:level => rowValue('pob-support-cast-when-damage-taken',
      level, 'local_support_gem_max_skill_level_requirement_to_support') ?? 38,
  },
  // Cast when Stunned: each supported spell rolls cast_on_stunned_%
  // (50..69 by level, +1%/quality point) when the player is stunned.
  // Cost multiplier is 0 in the level rows (free triggered cast).
  'pob-support-cast-when-stunned': {
    event:'stun', partner:null, cooldown:.1, manaMultiplier:0,
    damagePct:() => 0,
    chance:(level, quality = 0) => Math.min(1,
      ((rowValue('pob-support-cast-when-stunned', level, 'cast_on_stunned_%') ?? 50)
        + quality) / 100),
  },
  // Manaforged Arrows: triggers the supported bow skill after mana spent
  // on other bow skills reaches 300% of its mana cost (constantStats
  // threshold). The (40..31)% less damage row already flows through
  // supportBonuses; the constant +1% final damage per point of the
  // triggered skill's mana cost is applied at trigger time. Quality
  // grants 0.5%/point cooldown recovery.
  'pob-support-manaforged-arrows': {
    event:'manaforged', partner:null, target:'bow', manaMultiplier:2,
    damagePct:() => 0,
    cooldown:(level, quality = 0) => .5 / (1 + .005 * quality),
    manaThresholdFactor:3,
  },
};

export const EARTHBREAKER_ID = 'pob-support-earthbreaker';

export const TOTEM_SUPPORTS = {
  'pob-support-spell-totem': {kind:'spell', speedFinal:-40, extraLimit:0},
  'pob-support-ballista-totem': {kind:'ballista', speedFinal:-50, extraLimit:2},
  // Earthbreaker: the supported slam is used by an ancestor totem
  // instead of the owner. Constant rows give 12s duration, 50%
  // increased placement speed and -30% final totem attack speed.
  // `duration` (12s) replaces the generic TOTEM_DURATION on placement.
  [EARTHBREAKER_ID]: {kind:'ancestor', speedFinal:-30, extraLimit:0, duration:12},
  // Crab Totem (Craiceann's Pincers): spell totem, -40% final cast
  // speed, -50% final damage (PoB SupportCrabTotem).
  'unique-crab-totem': {kind:'spell', speedFinal:-40, extraLimit:0},
};

export const MULTIPLE_TOTEMS_ID = 'pob-support-multiple-totems';
export const FOCUSED_BALLISTA_ID = 'pob-support-focused-ballista';

// Earthbreaker level rows continue past 20 when other sources raise
// the support level, so this helper clamps to the imported row count
// rather than the generic trigger/totem helper's training cap.
const earthbreakerRowValue = (level, stat) => {
  const rows = GEM_LEVEL_DATA[EARTHBREAKER_ID]?.levelRows;
  if (!rows?.length || !Number.isFinite(level)) return undefined;
  const index = Math.max(0, Math.min(rows.length - 1, Math.trunc(level) - 1));
  return rows[index]?.statValues?.[stat];
};

// Original Earthbreaker channels at an effective support level:
// ancestor-slam damage is a final multiplier, owner melee area is an
// increased pool granted while the totem is active, quality is
// increased totem damage (truncated per quality point), and the
// totem actor level comes from totem_support_gem_level.
export function earthbreakerMods(level, quality = 0) {
  const constants = GEM_LEVEL_DATA[EARTHBREAKER_ID]?.constantStats ?? {};
  const qualityPerPoint = GEM_LEVEL_DATA[EARTHBREAKER_ID]
    ?.sourceSkillDefinition?.qualityStats?.value?.['totem_damage_+%'] ?? 0;
  return {
    duration: (constants.base_totem_duration ?? 12000) / 1000,
    attackSpeedMore: 1
      + (constants['support_ancestor_slam_totem_attack_speed_+%_final'] ?? -30) / 100,
    damageMore: 1 + (earthbreakerRowValue(level,
      'support_ancestor_slam_totem_damage_+%_final') ?? 0) / 100,
    damageIncreasedPct: Math.trunc(qualityPerPoint * Math.max(0, quality)) / 100,
    ownerMeleeAreaPct: (earthbreakerRowValue(level,
      'ancestor_totem_grants_owner_area_of_effect_+%_with_melee_skills') ?? 0) / 100,
    placementSpeedPct: (constants['summon_totem_cast_speed_+%'] ?? 50) / 100,
    actorLevel: earthbreakerRowValue(level, 'totem_support_gem_level') ?? null,
  };
}

// Focused Ballista level rows: ballista totems have (25..35)% more attack
// speed and deal (0..9)% more damage; summoning them has (40..68)%
// increased cast speed. Quality grants 0.5%/point increased totem damage,
// which belongs in the increased-damage pool (damageIncreasedPct), not
// folded into the more multiplier: callers add it to the totem's
// increased damage before applying damageMore. The original also makes
// ballistae fire at the targeted enemy, which the single-enemy model
// already does.
export function focusedBallistaMods(level, quality = 0) {
  return {
    attackSpeedMore: 1 + (rowValue(FOCUSED_BALLISTA_ID, level,
      'support_focused_ballista_totem_attack_speed_+%_final') ?? 0) / 100,
    damageMore: 1 + (rowValue(FOCUSED_BALLISTA_ID, level,
      'support_focused_ballista_totem_damage_+%_final') ?? 0) / 100,
    damageIncreasedPct: Math.trunc((GEM_LEVEL_DATA[FOCUSED_BALLISTA_ID]
      ?.sourceSkillDefinition?.qualityStats?.value?.['totem_damage_+%'] ?? 0)
      * Math.max(0, quality)) / 100,
    placementSpeedPct: (rowValue(FOCUSED_BALLISTA_ID, level,
      'summon_totem_cast_speed_+%') ?? 0) / 100,
  };
}
// Earthbreaker owner scope: while an Earthbreaker totem is active,
// the owner (not the totem's own slam) has increased area of effect
// with melee skills. Several totems grant the strongest single value,
// matching ancestor-totem buff behaviour. The deployment's source is
// the supported slam instance; its link group supplies the support
// level. No live totem means no owner area, even if Earthbreaker is
// socketed. Activation range has no distance model in this game.
export function earthbreakerOwnerMeleeAreaPct(s) {
  const activeSources = new Set((s?.deployments?.instances ?? [])
    .filter(deployment => deployment.kind === 'totem'
      && deployment.status === 'active' && deployment.count > 0)
    .map(deployment => deployment.sourceId));
  if (!activeSources.size) return 0;
  let strongest = 0;
  for (const group of equippedGemGroups(s)) {
    if (!group.active.some(member => activeSources.has(member.instance?.id))) continue;
    for (const support of group.supports) {
      if (support.definition?.id !== EARTHBREAKER_ID || !support.instance) continue;
      const level = support.instance.level + (support.levelBonus || 0);
      strongest = Math.max(strongest,
        earthbreakerMods(level).ownerMeleeAreaPct);
    }
  }
  return strongest;
}

export const TOTEM_DURATION = 8; // base_totem_duration 8000ms in PoB rows.

// Original maximum summoned totems (3.19): base 1, plus every "+1 to
// maximum number of Summoned Totems" source (stats.totemLimit, already
// net of Runebinder's -1), Ancestral Bond's +1, the Ballista Totem
// support's +2 (extraLimit) and Multiple Totems' +2. A same-type cap
// (e.g. "cannot have more than 2 Summoned Totems of the same type")
// bounds the total. Never negative, never unbounded stacking.
export function totemLimitFor(stats, {extraLimit = 0, multiple = false} = {}) {
  const limit = 1 + extraLimit + (multiple ? 2 : 0)
    + (stats?.ancestralBond ? 1 : 0)
    + Math.trunc(stats?.totemLimit || 0);
  const cap = stats?.totemSameTypeCap;
  return Math.max(0, cap ? Math.min(limit, cap) : limit);
}

// Totem support damage rows are "% final" (more/less) multipliers, so
// Spell/Ballista Totem and Multiple Totems multiply each other instead
// of adding: level 20 Spell Totem (-40%) with level 20 Multiple Totems
// (-21%) deals 0.6 * 0.79 = 47.4% damage, not 39%. Returned as a
// combined percent so existing (1 + pct / 100) callers stay correct.
export function totemDamagePct(supportId, level, multipleLevel) {
  // Earthbreaker names its final-damage row for the ancestor slam
  // totem rather than using the generic support-totem row.
  const ownPct = supportId === EARTHBREAKER_ID
    ? earthbreakerRowValue(level,
      'support_ancestor_slam_totem_damage_+%_final') ?? 0
    : rowValue(supportId, level, 'support_totem_damage_+%_final') ?? 0;
  let factor = 1 + ownPct / 100;
  if (multipleLevel) {
    factor *= 1 + (rowValue(MULTIPLE_TOTEMS_ID, multipleLevel,
      'support_additional_totem_damage_+%_final') ?? 0) / 100;
  }
  return (factor - 1) * 100;
}

// High-Impact Mine: mines have 2% chance to deal Double Damage against
// enemies near them, per mine near the enemy. As a detonation sequence
// consumes mines, the remaining mines near the enemy shrink, so each
// successive detonation rolls against a smaller count (the detonating
// mine itself is still present for its own hit). Callers must pass the
// remaining count for that detonation, not the sequence's starting
// total, and the panel expectation averages over the shrinking counts.
export function highImpactDoubleDamageChance(perMine, remainingMines) {
  return Math.min(1, Math.max(0, perMine || 0)
    * Math.max(0, Math.trunc(remainingMines || 0)));
}
export function highImpactExpectedFactor(perMine, sequenceMines) {
  const count = Math.max(0, Math.trunc(sequenceMines || 0));
  if (!count) return 1;
  let total = 0;
  for (let remaining = count; remaining >= 1; remaining--) {
    total += 1 + highImpactDoubleDamageChance(perMine, remaining);
  }
  return total / count;
}

// Totem life, original model: a totem is an actor whose level comes from
// the gem that made it (native totem gems: the level requirement of the
// gem level row, e.g. Decoy Totem level 20 -> actor level 70; Spell/
// Ballista Totem support: the totem_support_gem_level row value, also
// 70 at gem level 20). Its base life is the monster life table entry
// for that actor level, scaled by increased Totem Life: the gem row's
// totem_life_+% (Decoy/Rejuvenation/Devouring: 0% at level 1 to 76% at
// level 20) plus other increased sources, and quality's
// totem_life_+%_final as a more multiplier where the gem has it.
//
// This game scales ally life off the player's fullLife instead of PoE's
// absolute numbers (see minionMaxLife in combat/allies.mjs: fullLife *
// 0.3 * actorLife[actorLevel] / actorLife[playerLevel]). Totems use the
// same reference so a level-appropriate totem lands near the previous
// flat 0.55 * fullLife ally-totem pool (0.3 * 1.76 = 0.528 for a level
// 20 Decoy Totem on a level 70 character) while still following the
// original gem-level scaling.
// PoB Data/Misc.lua monster life table, indexed by actor level minus
// one; same table as actorLifeTable in combat/allies.mjs.
const ACTOR_LIFE_TABLE = [15,16,18,20,22,24,27,29,32,35,38,41,44,48,52,56,60,65,70,75,81,87,93,99,106,114,121,130,138,148,158,168,179,190,203,215,229,244,259,275,292,310,328,348,369,392,415,440,465,493,522,552,584,618,653,691,730,772,816,862,910,961,1015,1072,1131,1194,1260,1329,1402,1478,1559,1644,1733,1827,1926,2029,2138,2253,2373,2500,2633,2773,2919,3074,3236,3406,3585,3773,3970,4178,4395,4624,4864,5116,5381,5659,5951,6257,6578,6916];
const actorLife = level =>
  ACTOR_LIFE_TABLE[Math.max(0, Math.min(99, Math.trunc(level || 1) - 1))];

const clampedRow = (id, level) => {
  const rows = GEM_LEVEL_DATA[id]?.levelRows;
  if (!rows?.length) return null;
  return rows[Math.max(1, Math.min(level || 1, rows.length)) - 1];
};

export function totemActorLevel({definitionId, level = 20, supportId = null, supportLevel = null}) {
  if (supportId) {
    const supportLevelValue = rowValue(supportId, supportLevel ?? level, 'totem_support_gem_level');
    if (Number.isFinite(supportLevelValue)) return supportLevelValue;
  }
  // Ancestral totems (3.19) have no imported rows; their actor level
  // is the gem level's character requirement, same rule as native gems.
  return ancestorTotemLevel(definitionId, level)?.levelRequirement
    ?? clampedRow(definitionId, level)?.levelRequirement ?? 1;
}

export function totemMaxLife({definitionId, level = 20, quality = 0, supportId = null,
  supportLevel = null, fullLife, playerLevel = 1, increasedPct = 0}) {
  const actorLevel = totemActorLevel({definitionId, level, supportId, supportLevel});
  const rowLifePct = (clampedRow(definitionId, level)?.statValues?.['totem_life_+%'] ?? 0) / 100;
  const qualityMorePct = (GEM_LEVEL_DATA[definitionId]?.qualityStats?.['totem_life_+%_final'] ?? 0)
    * quality / 100;
  const life = fullLife * 0.3 * actorLife(actorLevel) / actorLife(playerLevel) *
    (1 + rowLifePct + increasedPct) * (1 + qualityMorePct);
  return Math.max(1, Math.round(life));
}
