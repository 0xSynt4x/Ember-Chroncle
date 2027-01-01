import {DAMAGE_BASE, DAMAGE_INCREMENT, GEM_LEVEL_DATA} from '../data/gem-level-data.mjs';
import {POB_SUPPORT_GEMS} from '../data/pob-support-gem-catalog.mjs';
import {POB_SUPPORT_EFFECT_PROFILES} from './pob-support-effect-rules.mjs';
import {POB_SUPPORT_STAT_RULES, POB_SUPPORT_FIELD_BOUNDARIES} from './pob-support-stat-rules.mjs';
import {POB_SUPPORT_SECONDARY} from './pob-support-link-rules.mjs';
import {gemSupportManaMultiplier, gemRequirements, gemRequirementReason} from './gem-levels.mjs';
import {resolvePobSupportGroup} from './pob-support-eligibility.mjs';
import {pobSupportCostInfo, pobSupportReservation} from './pob-support-cost.mjs';
import {pobSupportCooldown} from './pob-support-actions.mjs';
import {pobSupportContext} from './pob-support-events.mjs';

const profiles = new Map(POB_SUPPORT_EFFECT_PROFILES.map(profile => [profile.sourceEffectId, profile]));
const catalog = new Map(POB_SUPPORT_GEMS.map(row => [row.effectId, row]));

/** CalcTools.lua buildSkillInstanceStats. Interpolation is per stat, including
 * mixed flat and effectiveness-based rows such as Trauma and Ice Bite. */
export function pobSupportRuntimeEffect(id, level = 1, quality = 0, actorLevel = null, role = 'primary') {
  const data = GEM_LEVEL_DATA[id];
  if (!data?.sourceSkillDefinition?.support || !data.sourceLevelRows?.length) return null;
  const profile = profiles.get(data.effect);
  if (profile?.phaseStatus !== 'in-scope' || !profile.runtimeSupportId
      || !Number.isFinite(level) || !Number.isFinite(quality)) return null;
  const secondary = role === 'secondary' ? POB_SUPPORT_SECONDARY[data.effect] : null;
  if (role !== 'primary' && !secondary) return null;
  const index = Math.max(0, Math.min(data.sourceLevelRows.length - 1, Math.trunc(level) - 1));
  const row = data.sourceLevelRows[index];
  const definition = data.sourceSkillDefinition;
  const values = {};
  if (secondary) {
    if (secondary.stat) values[secondary.stat] = secondary.values[index];
  } else {
    const sourceLevel = Number.isFinite(actorLevel) ? actorLevel : row.levelRequirement;
    const steps = Math.max(1, Math.min(100, Math.trunc(sourceLevel))) - 1;
    const scale = (DAMAGE_BASE + DAMAGE_INCREMENT * steps) * (definition.baseEffectiveness.value ?? 1)
      * (1 + (definition.incrementalEffectiveness.value ?? 0)) ** steps;
    for (const [stat, raw] of Object.entries(row.statValues)) {
      const interpolation = row.statInterpolation?.[definition.stats.indexOf(stat)];
      values[stat] = interpolation === 3 ? Math.round(raw * scale) : raw;
    }
  }
  const qualityValues = secondary ? secondary.qualityStats : definition.qualityStats.value;
  const constantValues = secondary ? secondary.constantStats : definition.constantStats.value;
  const flags = secondary ? secondary.flags : [...new Set([
    ...definition.stats.filter(stat => !Object.hasOwn(row.statValues, stat)),
    ...definition.baseFlags, ...(data.constantFlags ?? []),
  ])];
  const fields = secondary ?? row.sourceFields;
  const manaMultiplier = fields.manaMultiplier ?? null;
  return {
    id, role, effectId: secondary?.effectId ?? data.effect, primaryEffectId: data.effect,
    grantedEffectId: !secondary && !POB_SUPPORT_SECONDARY[data.effect]
      ? catalog.get(data.effect).sourceFields.secondaryEffectId : null,
    level: row.level, levelRequirement: row.levelRequirement, quality: Math.max(0, Math.trunc(quality)),
    requirements: gemRequirements(id, row.level),
    attributeColors: [...(data.sourceGem.attributeColors ?? [])],
    manaMultiplierStatus: manaMultiplier === null ? 'notApplicable' : 'present',
    manaMultiplier, costMultiplier: secondary ? 1 + (manaMultiplier ?? 0) / 100 : gemSupportManaMultiplier(id, row.level),
    cooldown: fields.cooldown, storedUses: fields.storedUses, manaReservationPercent: fields.manaReservationPercent,
    values, qualityValues: {...qualityValues}, constantValues: {...constantValues}, flags: [...flags],
    sourceProfile: profile, sourcePath: data.source,
  };
}

function conditionScale(condition, context, value) {
  if (!condition) return 1;
  switch (condition) {
    case 'nonInstant': return context.instant ? 0 : 1;
    case 'onlyMinion': return Number(context.minionCount === 1);
    case 'unpoisoned': return Number((context.poisonStacks ?? 0) === 0);
    case 'tenRage': return Number(context.rage >= 10);
    case 'rageSteps': return Math.floor((context.rage ?? 0) / 10);
    case 'wardHundreds': return Math.floor((context.ward ?? 0) / 100);
    case 'fortificationGroups': return Math.floor((context.fortificationConsumed ?? 0) / 3);
    case 'exerted': return Number(context.exertingWarcries > 0);
    case 'lowLifePool': return context.lowLife ? context.maxLife ?? 0 : 0;
    case 'unreservedMana': return context.unreservedMana ?? Math.max(0, (context.maxMana ?? 0) - (context.reservedMana ?? 0));
    case 'resonant': return Number(context.lowestResonance >= 25);
    case 'unholyResonant': return Number(context.lowestUnholyResonance >= 25);
    case 'resonanceSteps': return Math.floor((context.lowestResonance ?? 0) / 5);
    case 'unholySteps': return Math.floor((context.lowestUnholyResonance ?? 0) / 10);
    case 'elusiveScale': return context.elusive ? (context.elusiveScale ?? 1) : 0;
    case 'closeCombatScale': return context.closeCombatScale ?? 1;
    case 'placedSeconds100': return Math.min(Math.floor((context.placedMs ?? 0) / 1000), 100 / value);
    case 'recentCrits200': return Math.min(context.recentAttackCrits ?? 0, 200 / value);
    case 'recentCrits100': return Math.min(context.recentAttackCrits ?? 0, 100 / value);
    case 'channelSeconds60': return Math.min(Math.floor((context.channelMs ?? 0) / 1000), 60 / value);
    case 'channelSeconds100': return Math.min(Math.floor((context.channelMs ?? 0) / 1000), 100 / value);
    default: return Number(context[condition] ?? 0);
  }
}

function applyValue(target, path, mode, value) {
  const parts = path.split('.');
  const key = parts.pop();
  for (const part of parts) target = target[part] ??= {};
  switch (mode) {
    case 'flag': target[key] = typeof target[key] === 'boolean' ? true : 1; break;
    case 'set': target[key] = value; break;
    case 'more': target[key] = (target[key] ?? 1) * (value < 0 ? (100 + value) / 100 : 1 + value / 100); break;
    // 3.19 base_mana_cost_-%: level rows store the reduction as a positive
    // percent, quality stores it negative; both mean less mana cost.
    case 'costLess': target[key] = (target[key] ?? 1) * (100 - Math.abs(value)) / 100; break;
    case 'speed': target[key] = (target[key] ?? 1) + value / 100; break;
    case 'bitmask': target[key] = (target[key] ?? 0) | value; break;
    default: target[key] = (target[key] ?? 0) + value;
  }
}

// Area of effect settles as (1 + increased) * more - 1 in the single
// areaOfEffectPct channel stats/packMultiplier read. Increased sources
// accumulate in areaOfEffectIncreasedPct so socket order cannot change
// the result; Spell Cascade's extra areas fold into the same increased
// pool (each extra area = +40% increased, i.e. +0.2 pack share at the
// 0.5 area weight, matching the chain/fork pack weight). Raw
// areaOfEffectMore / cascade fields stay for audit and planning.
function foldAreaChannels(target) {
  // Withered base duration (2s) as the stats duration channel.
  if (target.wither?.durationMs)
    target.witherDurationPct = target.wither.durationMs / 2000 - 1;
  const cascadeInc = (target.cascade?.perSide ?? 0)
    * (target.cascade?.sideways ? 4 : 2) * 0.4;
  if (target.areaOfEffectIncreasedPct === undefined) {
    if (target.areaOfEffectMore === undefined && !cascadeInc
      && target.areaOfEffectPct === undefined) return;
    // Before the first fold, areaOfEffectPct is still the raw increased
    // pool (caller default/preset), never a more-scaled total.
    target.areaOfEffectIncreasedPct = target.areaOfEffectPct ?? 0;
  }
  target.cascadePackAreaPct = cascadeInc;
  target.areaOfEffectPct = (1 + target.areaOfEffectIncreasedPct + cascadeInc)
    * (target.areaOfEffectMore ?? 1) - 1;
}

function applyStat(target, stat, raw, context) {
  const rule = POB_SUPPORT_STAT_RULES[stat];
  if (!rule) return {status: 'retained', reason: POB_SUPPORT_FIELD_BOUNDARIES[stat] ?? 'unmapped'};
  const factor = conditionScale(rule.condition, context, raw);
  if (!Number.isFinite(factor) || factor === 0) return {status: 'conditional', condition: rule.condition};
  const scaled = raw * factor;
  let value = scaled * rule.scale;
  if (rule.mode === 'more' || rule.mode === 'speed' || rule.mode === 'costLess') value = scaled;
  if (rule.mode === 'fraction') value = scaled / 100;
  if (rule.mode === 'permyriad') value = scaled / 10000;
  if (rule.mode === 'permille') value = scaled / 1000;
  if (rule.mode === 'perSecond') value = scaled / 60;
  if (rule.mode === 'lifePerSecond') value = scaled / 6000;
  for (const path of rule.targets) {
    if (path === 'areaOfEffectPct' && rule.mode === 'fraction') {
      foldAreaChannels(target);
      target.areaOfEffectIncreasedPct =
        (target.areaOfEffectIncreasedPct ?? target.areaOfEffectPct ?? 0) + value;
    } else applyValue(target, path, rule.mode, value);
  }
  foldAreaChannels(target);
  return {status: 'applied', target: rule.targets[0]};
}

function specialEffects(target, runtime, context) {
  switch (runtime.effectId) {
    case 'SupportMeleePhysicalDamage':
      target.meleePhysicalMore = (target.meleePhysicalMore ?? 1) * (1 + runtime.values['support_melee_physical_damage_+%_final'] / 100);
      break;
    case 'SupportVoidManipulation': target.voidManip = 1; break;
    // 3.19 Rage: gain 1 Rage on Melee Hit (cooldown is a constant stat).
    case 'SupportRage': if (runtime.constantValues.support_rage_gain_rage_on_melee_hit_cooldown_ms) target.rageOnHit = (target.rageOnHit ?? 0) + 1; break;
    case 'SupportFeedingFrenzy':
      Object.assign(target.minionSupport.feedingFrenzy, {movementSpeed: 0.1, attackSpeed: 0.1, castSpeed: 0.1, damageMore: 1.1});
      break;
    case 'SupportFreshMeat':
      Object.assign(target.minionSupport.freshMeat, {adrenalineDamage: 1, adrenalineSpeed: 0.25, adrenalinePhysicalDamageReduction: 0.1});
      break;
    case 'SupportDivineSentinel':
      target.minionSupport.divineSentinel.auraPool = GEM_LEVEL_DATA[runtime.sourceProfile.runtimeSupportId].divineSentinelAuras;
      break;
    case 'SupportControlledBlaze': {
      const stacks = context.recentIgnites ?? 0;
      target.igniteMore = (target.igniteMore ?? 1) * (1 + Math.min(target.blaze.maximum, stacks * target.blaze.ignitePerStack));
      target.damage = (target.damage ?? 1) * (1 + Math.max(target.blaze.minimum, stacks * target.blaze.damagePerStack));
      break;
    }
    case 'SupportNightblade':
      if (context.elusive && context.elusiveScale === undefined) {
        target.multi += runtime.values['nightblade_elusive_grants_critical_strike_multiplier_+_to_supported_skills'] / 100 * target.elusive.effectPct;
      }
      break;
    case 'SupportSpellblade':
      for (const [type, range] of Object.entries(context.oneHandMeleeDamage ?? {})) {
        if (!['physical', 'fire', 'cold', 'lightning', 'chaos'].includes(type)) continue;
        const key = 'added' + type[0].toUpperCase() + type.slice(1);
        for (const bound of ['min', 'max']) applyValue(target, key + '.' + bound, 'add', Math.floor(range[bound] * target.spellblade));
      }
      break;
    case 'SupportIronWill': applyValue(target, 'increased.spell', 'add', Math.floor((context.strength ?? 0) / 5) / 100); break;
    case 'SupportIronGrip': applyValue(target, 'increased.physical', 'add', Math.floor((context.strength ?? 0) / 5) / 100); break;
    case 'SupportPointBlank':
      // Distance ramp supplied by the caller from the real enemy
      // distance; without one the neutral point applies, never the
      // close-range maximum by default.
      target.projectileMore = (target.projectileMore ?? 1) * (context.pointBlankMore ?? 1);
      break;
  }
  if (runtime.grantedEffectId) {
    target.grantedEffects ??= [];
    target.grantedEffects.push({supportEffectId: runtime.effectId, effectId: runtime.grantedEffectId, level: runtime.level, quality: runtime.quality});
  }
  if (target.repeats?.count) {
    const repeat = target.repeats;
    const bonuses = [0, repeat.first, repeat.second, repeat.third];
    target.repeat = 1 + repeat.count;
    target.repeatMultipliers = Array.from({length: target.repeat}, (_, index) =>
      (repeat.damageMore ?? 1) * (1 + (bonuses[index] ?? 0)) * (1 + (repeat.spellDamagePerRepeat ?? 0) * index));
  }
}

/** Apply one eligible support once. Keep the original numeric field trace
 * separate from marker flags and timing for the inspection UI. */
export function applyPobSupportSourceEffects(target, runtime, context = {}) {
  if (!runtime) return target;
  const totals = new Map();
  const fields = [];
  for (const [sourceKind, table] of [['level', runtime.values], ['quality', runtime.qualityValues], ['constant', runtime.constantValues]]) {
    for (const [stat, raw] of Object.entries(table)) {
      const value = sourceKind === 'quality' ? Math.trunc(raw * runtime.quality) : raw;
      totals.set(stat, (totals.get(stat) ?? 0) + value);
      fields.push({stat, value, sourceKind});
    }
  }
  const results = new Map();
  for (const [stat, value] of totals) results.set(stat, applyStat(target, stat, value, context));
  for (const field of fields) Object.assign(field, results.get(field.stat));
  for (const stat of runtime.flags) if (!totals.has(stat)) applyStat(target, stat, 1, context);
  target.cost ??= {};
  target.cost.multiplier = (target.cost.multiplier ?? 1) * runtime.costMultiplier;
  if (runtime.manaReservationPercent !== undefined) target.cost.manaReservationPercent = runtime.manaReservationPercent;
  if (runtime.cooldown !== undefined) target.cooldownSeconds = Math.max(target.cooldownSeconds ?? 0, runtime.cooldown);
  if (runtime.storedUses !== undefined) target.storedUses = runtime.storedUses;
  specialEffects(target, runtime, context);
  target.sourceEffects ??= [];
  target.sourceEffects.push({id: runtime.id, effectId: runtime.effectId, level: runtime.level, quality: runtime.quality,
    sourcePath: runtime.sourcePath, fields, flags: [...runtime.flags]});
  return target;
}

/** Accept links returned by resolvePobSupportLinks/Group or plain candidates.
 * Pass the engine's fresh supportBonuses accumulator to use its defaults. */
export function finalizeSupportDuration(target) {
  foldAreaChannels(target);
  target.duration = (target.durationMore ?? 1) * (1 + (target.durationIncreased || 0));
  target.ailmentDuration = (target.ailmentDurationMore ?? 1)
    * (1 + (target.ailmentDurationIncreased || 0));
  return target;
}

export function pobLinkedSupportBonuses(links, context = {}, target = {}) {
  for (const link of links) {
    const candidate = link.candidate ?? link;
    const level = candidate.effectiveLevel ?? candidate.level ?? candidate.grant?.level ?? candidate.member?.instance?.level ?? 1;
    const quality = candidate.grant ? 0 : link.quality ?? candidate.quality ?? 0;
    const runtime = pobSupportRuntimeEffect(candidate.definitionId ?? candidate.id, level, quality, context.actorLevel, link.role);
    applyPobSupportSourceEffects(target, runtime, context);
    if (link.partnerIds?.length && runtime) {
      target.partners ??= {};
      target.partners[runtime.primaryEffectId] = [...link.partnerIds];
    }
  }
  return finalizeSupportDuration(target);
}

/** Prepare each instance against its own current resources and simulation
 * state. This is a read-only preview. Commit events only after payment.
 * A caller providing a custom active effect can supply active.sourceFields. */
export function resolvePobSupportLoadout(actives, candidates, context = {}) {
  const checked = candidates.map(candidate => {
    if (!Number.isFinite(context.playerLevel) || candidate.grant || candidate.reason) return candidate;
    const level = candidate.member?.instance?.level ?? candidate.level ?? candidate.effectiveLevel ?? 1;
    const reason = gemRequirementReason({level: context.playerLevel}, candidate.definitionId, context.attributes, level);
    return reason ? {...candidate, reason} : candidate;
  });
  const group = resolvePobSupportGroup(actives, checked);
  return group.map(({active, links, rejected, skillTypes}) => {
    const data = GEM_LEVEL_DATA[active.definitionId];
    const local = {...context, instant: skillTypes.includes('Instant'), ...active.context};
    local.strength ??= local.attributes?.strength;
    if (active.supportState) Object.assign(local, pobSupportContext(active.supportState, local.now ?? 0));
    let bonuses = pobLinkedSupportBonuses(links, local);
    const cap = active.cap ?? data?.cap ?? active.level ?? 1;
    const level = Math.min(cap, (active.level ?? 1) + (bonuses.activeGemLevel ?? 0));
    const quality = (active.quality ?? 0) + (bonuses.activeGemQuality ?? 0);
    const source = active.sourceFieldsByLevel?.[level - 1] ?? active.sourceFields ?? data?.sourceLevelRows[level - 1]?.sourceFields;
    if (!source) throw new RangeError('Missing source level row for ' + active.definitionId);
    const cost = pobSupportCostInfo(source, bonuses, local);
    if (bonuses.trigger?.manaforged) bonuses = pobLinkedSupportBonuses(links, {...local, manaCost: cost.manaCost});
    if (cost.addedChaos) {
      applyValue(bonuses, 'addedChaos.min', 'add', cost.addedChaos);
      applyValue(bonuses, 'addedChaos.max', 'add', cost.addedChaos);
    }
    const reservation = pobSupportReservation(source, bonuses, local);
    const cooldown = pobSupportCooldown(bonuses, {...source, instant: local.instant || bonuses.instant,
      trap: skillTypes.includes('Trapped'), recoveryPct: local.cooldownRecoveryPct});
    const triggered = Boolean(bonuses.trigger?.only || bonuses.trigger?.onRareAttackHit || bonuses.trigger?.manaforged);
    return {instanceId: active.instanceId, level, quality, links, rejected, skillTypes, bonuses, cost, reservation, cooldown, triggered};
  });
}
