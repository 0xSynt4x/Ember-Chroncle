import {pobUniqueDefinition, mirroredEquipment} from '../items/pob-uniques.mjs';
import {buildHit, resolvedHit} from '../skills/pob-active-hit.mjs';
import {attackWeaponParts, attackAddedParts} from '../skills/pob-active-combat.mjs';
import {hitConversionModifiers} from './conversion.mjs';

// Elder/Shaper unique mechanics (3.2 six, user decision 2026-12-26,
// modern values): Voidforge, Disintegrator, Voidfletcher, Indigon,
// Mark of the Elder, Mark of the Shaper. Detection is by unique line
// text on requirement-met equipped items (the equipment object during
// calculateStats only holds active gear), so the shared
// "Your Elemental Damage can Shock" line also works on Yoke of
// Suffering. Definition line text carries roll ranges, so patterns
// match the range form. The text-only channel in unique-effects.mjs returns
// {cut:true} for every line below; this module is the only consumer.
//
// Trigger skill values are the level-20 values from PoB vendor data
// (PathOfBuilding-v2.67.2 src/Data/Skills/other.lua), effectiveness
// interpolation resolved by Modules/CalcTools.lua:
//   eff = (3.885209 + 0.360246*(actorLevel-1)) * baseEffectiveness
//         * (1+incrementalEffectiveness)^(actorLevel-1), rounded.
// Void Shot: attack, baseMultiplier 0.65, added effectiveness 0.65,
//   50% of physical converted to cold, 100% more area damage.
// Tentacle Whip: attack, baseMultiplier 2.5, added effectiveness 1
//   (CalcOffence default), cooldown 2s, 20% on kill. Three tentacles
//   strike around you; the single-target model takes one hit, as PoB
//   does for its DPS figure.
// Summon Volatile Anomaly: cold spell, baseEffectiveness 3.4818,
//   incremental 0.0356, actorLevel 70, raw 0.8-1.2
//   -> 895-1342 cold, added effectiveness 1 (default), cooldown 2s,
//   20% on kill; the Vortex leaves 83.333/min raw -> 93195/min
//   (1553.25/s) cold DoT for 4s on 10% chilled ground.
export const VOID_SHOT = Object.freeze({
  level: 20, baseMultiplier: .65, addedEffectiveness: .65,
  physicalToCold: .5, areaMore: 1,
});
export const TENTACLE_WHIP = Object.freeze({
  level: 20, chance: .2, baseMultiplier: 2.5, addedEffectiveness: 1,
  cooldown: 2,
});
export const VOLATILE_ANOMALY = Object.freeze({
  level: 20, chance: .2, min: 895, max: 1342, addedEffectiveness: 1,
  dotPerSecond: 93195 / 60, dotDuration: 4, chill: .1, cooldown: 2,
});

const LINES = {
  elementalCanShock: /^Your Elemental Damage can Shock$/,
  voidforgeGain: /^Gain 700% of Weapon Physical Damage as Extra Damage of a random Element$/,
  dealNoNonElemental: /^Deal no Non-Elemental Damage$/,
  siphoningCap: /^\+1 to Maximum Siphoning Charges per Elder or Shaper Item Equipped$/,
  siphoningGain: /^25% chance to gain a Siphoning Charge when you use a Skill$/,
  siphoningFlat: /^Adds \([\d.-]+\) to \([\d.-]+\) Physical Damage to Attacks and Spells per Siphoning Charge$/,
  siphoningChaos: /^Gain 4% of Non-Chaos Damage as extra Chaos Damage per Siphoning Charge$/,
  siphoningReduction: /^2% additional Physical Damage Reduction from Hits per Siphoning Charge$/,
  siphoningLeech: /^0\.2% of Damage Leeched as Life per Siphoning Charge$/,
  siphoningSelfDamage: /^Take 150 Physical Damage per Second per Siphoning Charge if you've used a Skill Recently$/,
  voidShot: /^Consumes a Void Charge to Trigger Level 20 Void Shot when you fire Arrows with a Non-Triggered Skill$/,
  voidCap: /^5 Maximum Void Charges$/,
  voidGain: /^Gain a Void Charge every second$/,
  indigonFlaskLife: /^Recover \([\d.-]+\)% of Life when you use a Mana Flask$/,
  indigonRecoveryAsLife: /^Non-instant Mana Recovery from Flasks is also Recovered as Life$/,
  indigonCost: /^\([\d.-]+\)% increased Cost of Skills for each 200 total Mana Spent Recently$/,
  indigonSpell: /^\([\d.-]+\)% increased Spell Damage for each 200 total Mana you have Spent Recently, up to 2000%$/,
  tentacleWhip: /^20% chance to Trigger Level 20 Tentacle Whip on Kill$/,
  stunAttack: /^Cannot be Stunned by Attacks if your opposite Ring is an Elder Item$/,
  volatileAnomaly: /^20% chance to Trigger Level 20 Summon Volatile Anomaly on Kill$/,
  stunSpell: /^Cannot be Stunned by Spells if your opposite Ring is a Shaper Item$/,
};

function lineIndex(item, pattern) {
  const def = pobUniqueDefinition(item);
  if (!def) return -1;
  return def.lines.findIndex(line => pattern.test(line.text));
}
export function hasElderShaperLine(item, pattern) {
  return lineIndex(item, pattern) >= 0;
}
// Rolled values of the matching line, e.g. [21, 28] for a flat range.
function lineValues(item, pattern) {
  const index = lineIndex(item, pattern);
  if (index < 0) return undefined;
  return item.uniqueValues?.[index];
}

export function itemInfluence(item) {
  const def = pobUniqueDefinition(item);
  const flags = def?.flags ?? [];
  // Venarius' Astrolabe: Elder/Shaper/all Conqueror influences as a line.
  const allInfluences = def?.lines.some(line =>
    line.text === 'Has Elder, Shaper and all Conqueror Influences');
  return {
    elder: Boolean(item?.influences?.includes('elder') || allInfluences ||
      flags.includes('Elder Item')),
    shaper: Boolean(item?.influences?.includes('shaper') || allInfluences ||
      flags.includes('Shaper Item')),
  };
}
function oppositeRing(s, item) {
  const equipment = s?.equipment ?? {};
  if (item === equipment.ring1) return equipment.ring2;
  if (item === equipment.ring2) return equipment.ring1;
  return null;
}

// ---------------------------------------------------------------------------
// Charge / ledger state. Lazily created, save-validated in
// validateElderShaperState (called from deserializeGame). Siphoning and
// Void Charges do not expire in the original; they clamp to their cap.
// ---------------------------------------------------------------------------
export function siphoningChargeState(s) {
  s.siphoningCharges ??= {count: 0};
  return s.siphoningCharges;
}
export function voidChargeState(s) {
  s.voidCharges ??= {count: 0, secondAcc: 0};
  return s.voidCharges;
}
function gainCharge(state, cap, amount = 1) {
  const before = state.count;
  state.count = Math.max(0, Math.min(Math.max(0, cap), state.count + amount));
  return state.count - before;
}
export function gainSiphoningCharge(s, cap) {
  return gainCharge(siphoningChargeState(s), cap);
}
export function gainVoidCharge(s, cap) {
  return gainCharge(voidChargeState(s), cap);
}
export function consumeVoidCharge(s) {
  const state = voidChargeState(s);
  if (state.count <= 0) return false;
  state.count -= 1;
  return true;
}
function clampCharge(state, cap) {
  if (state.count > cap) state.count = Math.max(0, cap);
  return state.count;
}

// "Recently" is the past 4 seconds, as everywhere else in the engine.
export const RECENT_SECONDS = 4;
export function noteManaSpent(s, amount) {
  if (!(amount > 0) || !Number.isFinite(s?.elapsed)) return;
  s.manaSpentLog = (s.manaSpentLog ?? [])
    .filter(entry => s.elapsed - entry.at < RECENT_SECONDS);
  s.manaSpentLog.push({at: s.elapsed, amount});
  if (s.manaSpentLog.length > 512) s.manaSpentLog.splice(0, s.manaSpentLog.length - 512);
}
export function manaSpentRecently(s) {
  return (s?.manaSpentLog ?? [])
    .filter(entry => s.elapsed - entry.at >= 0 && s.elapsed - entry.at < RECENT_SECONDS)
    .reduce((sum, entry) => sum + entry.amount, 0);
}
export function noteSkillUsed(s) {
  s.lastSkillUsedAt = s.elapsed;
}
export function usedSkillRecently(s) {
  const age = s.elapsed - (s.lastSkillUsedAt ?? -Infinity);
  return age >= 0 && age < RECENT_SECONDS;
}

// Signature for needsRefresh: charge counts, Indigon steps and the
// recently-used gate all feed panel stats or per-second effects.
export function elderShaperSignature(s, stats = {}) {
  // Only the channels the worn items actually feed: an unrelated
  // build must not refresh stats (and shift combat timing) because
  // a mana-spent ledger aged out.
  return [
    stats.siphoningChargeCap !== undefined ? s.siphoningCharges?.count ?? 0 : 0,
    stats.voidChargeCap !== undefined ? s.voidCharges?.count ?? 0 : 0,
    stats.indigonSteps !== undefined
      ? Math.floor(manaSpentRecently(s) / 200) : 0,
    stats.siphoningSelfDamagePerCharge && usedSkillRecently(s) ? 1 : 0,
  ].join(',');
}

// ---------------------------------------------------------------------------
// Panel stats. Called from calculateStats right after equipmentStats, so
// `result.weaponHands` exists and every fold below lands before the
// damage/cost aggregation that consumes it. `s.equipment` holds only
// requirement-met gear at this point.
// ---------------------------------------------------------------------------
export function elderShaperStats(s, skill, result) {
  const items = Object.values(mirroredEquipment(s)).filter(Boolean);
  if (!items.length) return;
  const isAttack = skill?.tags?.includes('攻击');
  const isMinion = skill?.tags?.includes('召唤') && !skill.effects?.automaticUse;
  const elderShaperItems = items.filter(item => {
    const influence = itemInfluence(item);
    return influence.elder || influence.shaper;
  }).length;

  for (const item of items) {
    if (hasElderShaperLine(item, LINES.elementalCanShock))
      result.elementalDamageCanShock = 1;
    if (hasElderShaperLine(item, LINES.dealNoNonElemental))
      result.dealNoNonElemental = 1;
    if (isAttack && !isMinion && hasElderShaperLine(item, LINES.voidforgeGain)) {
      // Weapon physical damage only: the weapon's own mean (base +
      // local flat, quality and local % physical applied), not added
      // physical from other gear.
      result.voidforgeWeaponPhysical = result.weaponHands?.[0]?.damage || 0;
    }

    // Disintegrator: cap from Elder/Shaper items worn (itself counts
    // once), per-charge folds against the current charge count.
    if (hasElderShaperLine(item, LINES.siphoningCap)) {
      const cap = elderShaperItems;
      // No state mutation here: requirement resolution may call this
      // with a subset of the equipment. tickElderShaper clamps for real.
      const charges = Math.min(s.siphoningCharges?.count ?? 0, cap);
      result.siphoningChargeCap = cap;
      result.siphoningCharges = charges;
      if (hasElderShaperLine(item, LINES.siphoningGain))
        result.siphoningGainChance = .25;
      if (charges > 0) {
        const flat = lineValues(item, LINES.siphoningFlat);
        if (flat) {
          result.attackMin = (result.attackMin || 0) + flat[0] * charges;
          result.attackMax = (result.attackMax || 0) + flat[1] * charges;
          result.spellMin = (result.spellMin || 0) + flat[0] * charges;
          result.spellMax = (result.spellMax || 0) + flat[1] * charges;
        }
        if (hasElderShaperLine(item, LINES.siphoningChaos))
          result.extraNonChaosChaos = (result.extraNonChaosChaos || 0) + .04 * charges;
        if (hasElderShaperLine(item, LINES.siphoningReduction))
          result.physicalReduction = (result.physicalReduction || 0) + .02 * charges;
        if (hasElderShaperLine(item, LINES.siphoningLeech))
          result.lifeLeech = (result.lifeLeech || 0) + .002 * charges;
      }
      if (hasElderShaperLine(item, LINES.siphoningSelfDamage))
        result.siphoningSelfDamagePerCharge = 150;
    }

    // Voidfletcher.
    if (hasElderShaperLine(item, LINES.voidCap)) {
      result.voidChargeCap = (result.voidChargeCap || 0) + 5;
      result.voidCharges = Math.min(s.voidCharges?.count ?? 0,
        result.voidChargeCap);
    }
    if (hasElderShaperLine(item, LINES.voidGain))
      result.voidChargePerSecond = 1;
    if (hasElderShaperLine(item, LINES.voidShot))
      result.voidShotTrigger = 1;

    // Indigon.
    const flaskLife = lineValues(item, LINES.indigonFlaskLife);
    if (flaskLife)
      result.indigonManaFlaskLifeRecoverPct =
        (result.indigonManaFlaskLifeRecoverPct || 0) + flaskLife[0] / 100;
    if (hasElderShaperLine(item, LINES.indigonRecoveryAsLife))
      result.indigonManaRecoveryAsLife = 1;
    const costRoll = lineValues(item, LINES.indigonCost);
    const spellRoll = lineValues(item, LINES.indigonSpell);
    if (costRoll || spellRoll) {
      const spent = manaSpentRecently(s);
      const steps = Math.floor(spent / 200);
      result.manaSpentRecently = spent;
      result.indigonSteps = steps;
      if (costRoll)
        result.indigonCostIncrease = (result.indigonCostIncrease || 0)
          + costRoll[0] / 100 * steps;
      if (spellRoll)
        result.spellDamagePct = (result.spellDamagePct || 0)
          + Math.min(20, spellRoll[0] / 100 * steps);
    }

    // Mark of the Elder / Mark of the Shaper.
    if (hasElderShaperLine(item, LINES.tentacleWhip))
      result.tentacleWhipTrigger = 1;
    if (hasElderShaperLine(item, LINES.volatileAnomaly))
      result.volatileAnomalyTrigger = 1;
    if (hasElderShaperLine(item, LINES.stunAttack)
      && itemInfluence(oppositeRing(s, item)).elder)
      result.cannotBeStunnedByAttacks = 1;
    if (hasElderShaperLine(item, LINES.stunSpell)
      && itemInfluence(oppositeRing(s, item)).shaper)
      result.cannotBeStunnedBySpells = 1;
  }
  result.elderShaperSignature = elderShaperSignature(s, result);
}

// Per-second effects, called from the combat tick. Returns the
// Disintegrator self-damage dealt this tick (physical damage over
// time: armour and "reduction from Hits" do not apply; it can kill,
// as in the original).
export function tickElderShaper(s, stats, dt) {
  if (stats.voidChargePerSecond) {
    const state = voidChargeState(s);
    state.secondAcc += dt;
    while (state.secondAcc >= 1) {
      state.secondAcc -= 1;
      gainVoidCharge(s, stats.voidChargeCap || 0);
    }
  } else if (s.voidCharges) {
    clampCharge(s.voidCharges, stats.voidChargeCap || 0);
  }
  if (s.siphoningCharges)
    clampCharge(s.siphoningCharges, stats.siphoningChargeCap || 0);
  const charges = Math.min(s.siphoningCharges?.count ?? 0,
    stats.siphoningChargeCap || 0);
  if (stats.siphoningSelfDamagePerCharge && charges > 0 && usedSkillRecently(s)
    && s.playerHp > 0) {
    const amount = stats.siphoningSelfDamagePerCharge * charges * dt;
    s.playerHp = Math.max(0, s.playerHp - amount);
    return amount;
  }
  return 0;
}

// ---------------------------------------------------------------------------
// Trigger hit calculation. Base packets are weapon/added means; the
// caller applies enemy mitigation through outgoing() with the returned
// part proportions, exactly like the Spirit Burst hook.
// ---------------------------------------------------------------------------
const mean = (stats, minKey, maxKey) =>
  ((stats[minKey] || 0) + (stats[maxKey] || 0)) / 2;

function scaleParts(parts, stats, {attack = false, spell = false,
  projectile = false, area = false} = {}) {
  const scaled = {};
  let total = 0;
  for (const [type, base] of Object.entries(parts)) {
    if (!(base > 0)) { scaled[type] = 0; continue; }
    if (stats.dealNoNonElemental && !['fire', 'cold', 'lightning'].includes(type)) {
      scaled[type] = 0;
      continue;
    }
    let increase = 1 + (stats.damagePct || 0) + (stats[`${type}Pct`] || 0);
    if (attack) increase += (stats.attackPct || 0)
      + (type === 'physical' ? stats.physicalAttackPct || 0 : 0);
    if (spell) increase += stats.spellDamagePct || 0;
    if (projectile) increase += stats.projectilePct || 0;
    if (area) increase += stats.areaPct || 0;
    if (['fire', 'cold', 'lightning'].includes(type)) {
      increase += stats.elementalDamagePct || 0;
      if (attack) increase += stats.elementalAttackPct || 0;
    }
    if (attack && type === 'physical') increase += stats.strengthPhysicalPct || 0;
    scaled[type] = base * Math.max(0, increase) * (1 + (stats.moreDamagePct || 0))
      * (1 + (stats[`${type}MorePct`] || 0))
      * (['fire', 'cold', 'lightning'].includes(type) ? 1 + (stats.elementalMorePct || 0) : 1)
      * (attack && type === 'chaos' ? 1 + (stats.chaosAttackMorePct || 0) : 1);
    total += scaled[type];
  }
  return {parts: scaled, total};
}

function rollCrit(stats, baseCrit, rng) {
  const chance = Math.min(1, baseCrit * (1 + (stats.critChancePct || 0)));
  return rng() < chance ? (stats.critMulti || 1.5) : 1;
}

// Elder/Shaper triggered attacks share the socketed-skill CalcOffence
// packet builder: weapon-local damage (physical and elemental) takes
// baseMultiplier, global added damage takes addedEffectiveness, and
// skill/global conversion and gain-as-extra resolve in one packet pass.
function elderAttackParts(stats, {id, baseMultiplier, addedEffectiveness,
  sourceStats = {}}) {
  const bow = stats.activeEquipment?.weapon?.weaponType === 'bow';
  const hit = buildHit({
    id, effectId: id, origin: 'weapon', stats: sourceStats, flags: [],
    ranges: [], fields: {baseMultiplier, damageEffectiveness: addedEffectiveness},
    increasedDamage: {},
  }, {
    weapon: attackWeaponParts(stats.weaponHands?.[0]),
    offHand: attackWeaponParts(stats.weaponHands?.[1]), hand: 'main',
    added: attackAddedParts(stats, {}, true, bow),
    ...hitConversionModifiers({}, stats, true),
    extraElementChaos: stats.extraElementChaos || 0,
    extraNonChaosChaos: stats.extraNonChaosChaos || 0,
    maxLife: stats.fullLife, maxMana: stats.maxMana,
    maxEnergyShield: stats.barrierMax,
  });
  return resolvedHit(hit).hitParts;
}

// Void Shot: 65% of weapon damage, half the physical converted to
// cold, 100% more area damage; added damage also takes 65% effectiveness.
export function voidShotHit(stats, rng = Math.random) {
  const base = elderAttackParts(stats, {
    id: 'VoidShot', baseMultiplier: VOID_SHOT.baseMultiplier,
    addedEffectiveness: VOID_SHOT.addedEffectiveness,
    sourceStats: {
      'skill_physical_damage_%_to_convert_to_cold': VOID_SHOT.physicalToCold * 100,
    },
  });
  const {parts, total} = scaleParts(base, stats,
    {attack: true, projectile: true, area: true});
  const crit = rollCrit(stats, stats.baseCritChance ?? stats.critChance ?? .05, rng);
  return {amount: total * (1 + VOID_SHOT.areaMore) * crit, parts};
}

// Tentacle Whip: 250% of weapon damage as an area attack. Weapon-local
// elemental damage takes the 250% multiplier too; global added flat
// damage takes the default 100% effectiveness.
export function tentacleWhipHit(stats, rng = Math.random) {
  const base = elderAttackParts(stats, {
    id: 'TentacleWhip', baseMultiplier: TENTACLE_WHIP.baseMultiplier,
    addedEffectiveness: TENTACLE_WHIP.addedEffectiveness,
  });
  const {parts, total} = scaleParts(base, stats, {attack: true, area: true});
  const crit = rollCrit(stats, stats.baseCritChance ?? stats.critChance ?? .05, rng);
  return {amount: total * crit, parts};
}

// Summon Volatile Anomaly: cold spell hit plus the Vortex DoT. The
// DoT is spell damage over time (spell damage modifiers apply per
// PoB baseMods), scaled by cold/elemental/DoT increases.
export function volatileAnomalyHit(stats, rng = Math.random) {
  const roll = VOLATILE_ANOMALY.min + rng() * (VOLATILE_ANOMALY.max - VOLATILE_ANOMALY.min);
  const addedCold = mean(stats, 'coldMin', 'coldMax')
    + mean(stats, 'spellColdMin', 'spellColdMax');
  const {parts, total} = scaleParts(
    {physical: 0, fire: 0, cold: roll + addedCold, lightning: 0, chaos: 0},
    stats, {spell: true, area: true});
  const crit = rollCrit(stats, .05, rng);
  const dotIncrease = 1 + (stats.damagePct || 0) + (stats.spellDamagePct || 0)
    + (stats.coldPct || 0) + (stats.elementalDamagePct || 0)
    + (stats.dotPct || 0) + (stats.areaPct || 0);
  return {
    amount: total * crit,
    parts,
    dotRate: VOLATILE_ANOMALY.dotPerSecond * Math.max(0, dotIncrease)
      * (1 + (stats.moreDamagePct || 0)),
    dotDuration: VOLATILE_ANOMALY.dotDuration,
    chill: VOLATILE_ANOMALY.chill,
  };
}

// Voidforge hit-time element roll. Panel damageParts carry the
// expected split (one third of the extra in each element, each scaled
// by that element's increases); a real hit rolls one element and
// takes its full scaled value. `extraParts` holds the full values.
export function voidforgeHitParts(stats, rng = Math.random, scale = 1) {
  // PoB-active segment hits carry their own damageParts total; the
  // panel extra values scale by the segment/panel ratio there.
  const extra = stats.voidforgeExtraParts && Object.fromEntries(
    Object.entries(stats.voidforgeExtraParts).map(([k, v]) => [k, v * scale]));
  if (!extra) return null;
  const elements = ['fire', 'cold', 'lightning'];
  const rolled = elements[Math.min(2, Math.floor(rng() * 3))];
  const parts = {...stats.damageParts};
  let average = 0;
  const finalTypes = stats.voidforgeFinalTypes || {};
  for (const element of elements) {
    average += (extra[element] || 0) / 3;
    const type = finalTypes[element] || element;
    parts[type] = Math.max(0, (parts[type] || 0) - (extra[element] || 0) / 3);
  }
  const rolledType = finalTypes[rolled] || rolled;
  parts[rolledType] = (parts[rolledType] || 0) + (extra[rolled] || 0);
  const panelTotal = Object.values(stats.damageParts).reduce((a, v) => a + v, 0);
  const hitTotal = Object.values(parts).reduce((a, v) => a + v, 0);
  return {rolled, parts, factor: panelTotal > 0 ? hitTotal / panelTotal : 1,
    average};
}

export function validateElderShaperState(s) {
  const elapsed = s.elapsed ?? 0;
  if (s.siphoningCharges !== undefined) {
    const state = s.siphoningCharges;
    if (!state || typeof state !== 'object' || Array.isArray(state)
      || !Number.isInteger(state.count) || state.count < 0 || state.count > 64)
      throw Error('虹吸充能数据无效。');
  }
  if (s.voidCharges !== undefined) {
    const state = s.voidCharges;
    if (!state || typeof state !== 'object' || Array.isArray(state)
      || !Number.isInteger(state.count) || state.count < 0 || state.count > 64
      || !Number.isFinite(state.secondAcc) || state.secondAcc < 0 || state.secondAcc >= 1)
      throw Error('虚空充能数据无效。');
  }
  if (s.manaSpentLog !== undefined) {
    if (!Array.isArray(s.manaSpentLog) || s.manaSpentLog.length > 512
      || s.manaSpentLog.some(entry => !entry
        || !Number.isFinite(entry.at) || entry.at < 0 || entry.at > elapsed
        || !Number.isFinite(entry.amount) || entry.amount <= 0 || entry.amount > 1e9))
      throw Error('魔力消耗记录无效。');
  }
  if (s.lastSkillUsedAt !== undefined
    && (!Number.isFinite(s.lastSkillUsedAt) || s.lastSkillUsedAt < 0
      || s.lastSkillUsedAt > elapsed))
    throw Error('技能使用记录无效。');
  for (const key of ['tentacleWhipReadyAt', 'volatileAnomalyReadyAt']) {
    if (s[key] !== undefined
      && (!Number.isFinite(s[key]) || s[key] < 0 || s[key] > elapsed + 120))
      throw Error('戒指触发冷却无效。');
  }
  if (s.pendingMarkHits !== undefined) {
    if (!Array.isArray(s.pendingMarkHits) || s.pendingMarkHits.length > 8
      || s.pendingMarkHits.some(hit => !hit
        || !Number.isFinite(hit.amount) || hit.amount < 0 || hit.amount > 1e12
        || !hit.parts || typeof hit.parts !== 'object'
        || Object.values(hit.parts).some(value => !Number.isFinite(value) || value < 0)
        || (hit.dotRate !== undefined
          && (!Number.isFinite(hit.dotRate) || hit.dotRate < 0 || hit.dotRate > 1e12))))
      throw Error('待结算触发伤害无效。');
  }
}
