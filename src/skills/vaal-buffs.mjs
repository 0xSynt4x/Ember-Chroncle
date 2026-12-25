// Timed Vaal buffs: aura/guard Vaal gems cast a short-lived buff instead of
// dealing damage. Soul payment and prevention live in gem-runtime and the
// engine action loop; this module owns definitions, casting and stat
// application. Effect values come from the imported PoB level rows and
// constant stats, never hand-written numbers.
import {GEM_LEVEL_DATA} from '../data/gem-level-data.mjs';

// effect: [sourceStat, source, targetStatsField, scale]
// source 'row' reads levelRows[level-1].statValues, 'const' constantStats.
const pct = (stat, field, source = 'row') => [stat, source, field, 0.01];

export const VAAL_BUFF_DEFINITIONS = {
  'pob-vaal-haste': {
    aura: true,
    name: '瓦尔·迅捷',
    effects: [
      pct('attack_speed_+%_granted_from_skill', 'attackSpeed'),
      pct('cast_speed_+%_granted_from_skill', 'castSpeed'),
      pct('base_movement_velocity_+%','movementSpeed'),
    ],
    unsupported: ['active_skill_base_radius_+ 只影响光环范围，单遭遇不建模距离'],
  },
  'pob-vaal-grace': {
    aura: true,
    name: '瓦尔·优雅',
    effects: [pct('chance_to_evade_attacks_%', 'evasion', 'const')],
    unsupported: ['active_skill_base_radius_+ 只影响光环范围，单遭遇不建模距离'],
  },
  'pob-vaal-discipline': {
    aura: true,
    name: '瓦尔·纪律',
    effects: [],
    flags: ['vaalEsRechargeNotDelayed'],
    flagStats: [['energy_shield_recharge_not_delayed_by_damage', 'vaalEsRechargeNotDelayed']],
    unsupported: ['active_skill_base_radius_+ 只影响光环范围，单遭遇不建模距离'],
  },
  'pob-vaal-clarity': {
    aura: true,
    name: '瓦尔·清晰',
    effects: [],
    flags: ['vaalNoManaCost'],
    flagStats: [['no_mana_cost', 'vaalNoManaCost']],
    unsupported: ['active_skill_base_radius_+ 只影响光环范围，单遭遇不建模距离'],
  },
  'pob-vaal-arctic-armour': {
    name: '瓦尔·极地装甲',
    durationStat: 'base_skill_effect_duration',
    effects: [
      ['base_energy_shield_regeneration_rate_per_minute', 'row', 'energyShieldRegenPerSecond', 1 / 6000],
      ['base_mana_regeneration_rate_per_minute', 'row', 'bonusManaRegen', 1 / 6000],
    ],
    hitAbsorb: {
      damageTakenStat: 'vaal_arctic_armour_damage_taken_+%_final_from_hits',
      hitsStat: 'vaal_arctic_armour_number_of_hits_absorbed',
    },
    unsupported: [],
  },
  'pob-vaal-impurity-of-fire': {
    aura: true,
    name: '瓦尔·火焰净化',
    effects: [pct('base_maximum_fire_damage_resistance_%', 'maxFireResistance', 'const')],
    flags: ['ignoreFireResistance'],
    flagStats: [['aura_effect_%', 'ignoreFireResistance']],
    unsupported: ['active_skill_base_radius_+ 只影响光环范围，单遭遇不建模距离'],
  },
  'pob-vaal-impurity-of-ice': {
    aura: true,
    name: '瓦尔·冰霜净化',
    effects: [pct('base_maximum_cold_damage_resistance_%', 'maxColdResistance', 'const')],
    flags: ['ignoreColdResistance'],
    flagStats: [['aura_effect_%', 'ignoreColdResistance']],
    unsupported: ['active_skill_base_radius_+ 只影响光环范围，单遭遇不建模距离'],
  },
  'pob-vaal-impurity-of-lightning': {
    aura: true,
    name: '瓦尔·闪电净化',
    effects: [pct('base_maximum_lightning_damage_resistance_%', 'maxLightningResistance', 'const')],
    flags: ['ignoreLightningResistance'],
    flagStats: [['aura_effect_%', 'ignoreLightningResistance']],
    unsupported: ['active_skill_base_radius_+ 只影响光环范围，单遭遇不建模距离'],
  },
  'pob-vaal-immortal-call': {
    name: '瓦尔·不朽怒嚎',
    effects: [],
    flags: ['vaalPreventAllDamage'],
    flagStats: [['immortal_call_prevent_all_damage', 'vaalPreventAllDamage']],
    enduranceDurationStat: 'buff_effect_duration_+%_per_removable_endurance_charge',
    unsupported: [],
  },
};

export const isVaalBuffGem = id => Object.hasOwn(VAAL_BUFF_DEFINITIONS, id);

function sourceValue(id, stat, source, level) {
  const data = GEM_LEVEL_DATA[id];
  if (!data) return null;
  const value = source === 'const'
    ? data.constantStats?.[stat]
    : data.levelRows?.[level - 1]?.statValues?.[stat];
  return Number.isFinite(value) ? value : null;
}

export function resolveVaalBuff(id, level = 20, quality = 0) {
  const definition = VAAL_BUFF_DEFINITIONS[id];
  const data = GEM_LEVEL_DATA[id];
  if (!definition || !data) return null;
  const clampedLevel = Math.max(1, Math.min(level, data.levelRows?.length || level));
  const durationMs = definition.durationStat
    ? sourceValue(id, definition.durationStat, 'row', clampedLevel)
    : sourceValue(id, 'base_skill_effect_duration', 'const', clampedLevel);
  if (!Number.isFinite(durationMs)) return null;
  const qualityDurationPct = (data.qualityStats?.['skill_effect_duration_%'] ?? 0) * quality;
  const stats = {};
  const fields = [];
  for (const [stat, source, field, scale] of definition.effects) {
    const raw = sourceValue(id, stat, source, clampedLevel);
    if (raw === null) return null;
    stats[field] = (stats[field] ?? 0) + raw * scale;
    fields.push({stat, source, field, value: raw * scale});
  }
  for (const [stat, flag] of definition.flagStats ?? []) {
    fields.push({stat, source: 'definition', field: flag, value: true});
  }
  let hitAbsorb = null;
  if (definition.hitAbsorb) {
    const taken = sourceValue(id, definition.hitAbsorb.damageTakenStat, 'const', clampedLevel);
    const hits = sourceValue(id, definition.hitAbsorb.hitsStat, 'const', clampedLevel);
    if (taken === null || hits === null) return null;
    hitAbsorb = {damageTakenPct: taken / 100, hits};
    fields.push({stat: definition.hitAbsorb.damageTakenStat, source: 'const', field: 'vaalHitDamageTakenPct', value: taken / 100});
    fields.push({stat: definition.hitAbsorb.hitsStat, source: 'const', field: 'vaalHitAbsorbHits', value: hits});
  }
  return {
    id,
    name: definition.name,
    level: clampedLevel,
    quality,
    duration: durationMs / 1000 * (1 + qualityDurationPct / 100),
    stats,
    flags: definition.flags ?? [],
    fields,
    hitAbsorb,
    enduranceDurationPct: definition.enduranceDurationStat
      ? sourceValue(id, definition.enduranceDurationStat, 'row', clampedLevel)
      : null,
    unsupported: definition.unsupported,
  };
}

export function newVaalBuffs() {
  return [];
}

export function castVaalBuff(state, instance, level, quality, enduranceCharges = 0, stats = {}) {
  const resolved = resolveVaalBuff(instance.definitionId, level, quality);
  if (!resolved) return null;
  let duration = resolved.duration;
  // Non-curse aura duration extends Vaal aura buffs (not guard buffs).
  if (VAAL_BUFF_DEFINITIONS[instance.definitionId]?.aura)
    duration *= 1 + (stats.nonCurseAuraDurationPct || 0);
  if (resolved.enduranceDurationPct !== null && enduranceCharges > 0) {
    duration *= 1 + resolved.enduranceDurationPct / 100 * enduranceCharges;
  }
  state.vaalBuffs = (state.vaalBuffs ?? []).filter(buff => buff.definitionId !== instance.definitionId);
  const buff = {
    instanceId: instance.id,
    definitionId: instance.definitionId,
    level: resolved.level,
    quality,
    at: state.elapsed,
    until: state.elapsed + duration,
    ...(resolved.hitAbsorb ? {hitsLeft: resolved.hitAbsorb.hits} : {}),
  };
  state.vaalBuffs.push(buff);
  return buff;
}

export function activeVaalBuffs(state) {
  return (state.vaalBuffs ?? []).filter(buff => buff.until > state.elapsed
    && (buff.hitsLeft === undefined || buff.hitsLeft > 0));
}

export function vaalBuffSignature(state) {
  return activeVaalBuffs(state)
    .map(buff => buff.definitionId + ':' + buff.level + ':' + (buff.hitsLeft ?? ''))
    .join(',');
}

export function applyVaalBuffStats(state, stats) {
  stats.vaalBuffSignature = vaalBuffSignature(state);
  for (const buff of activeVaalBuffs(state)) {
    const resolved = resolveVaalBuff(buff.definitionId, buff.level, buff.quality);
    if (!resolved) continue;
    for (const [field, value] of Object.entries(resolved.stats)) {
      stats[field] = (stats[field] ?? 0) + value;
    }
    for (const flag of resolved.flags) stats[flag] = true;
    if (resolved.hitAbsorb) stats.vaalHitDamageTakenPct = resolved.hitAbsorb.damageTakenPct;
  }
  if (stats.vaalNoManaCost) stats.manaCost = 0;
  return stats;
}

// Consume one absorbed hit; returns the damage multiplier for this hit.
export function vaalHitMultiplier(state) {
  const buff = activeVaalBuffs(state).find(entry => entry.hitsLeft > 0);
  if (!buff) return 1;
  const resolved = resolveVaalBuff(buff.definitionId, buff.level, buff.quality);
  if (!resolved?.hitAbsorb) return 1;
  buff.hitsLeft -= 1;
  return 1 + resolved.hitAbsorb.damageTakenPct;
}

export function validateVaalBuffs(state) {
  if (!Array.isArray(state.vaalBuffs)) throw Error('瓦尔增益状态无效。');
  for (const buff of state.vaalBuffs) {
    if (!buff || !isVaalBuffGem(buff.definitionId)
      || typeof buff.instanceId !== 'string'
      || state.gemInstances?.[buff.instanceId]?.definitionId !== buff.definitionId
      || !Number.isInteger(buff.level) || buff.level < 1 || buff.level > 40
      || !Number.isFinite(buff.quality) || buff.quality < 0 || buff.quality > 30
      || !Number.isFinite(buff.at) || buff.at < 0 || buff.at > state.elapsed
      || !Number.isFinite(buff.until) || buff.until <= state.elapsed
      || (buff.hitsLeft !== undefined && (!Number.isInteger(buff.hitsLeft) || buff.hitsLeft < 0))) {
      throw Error('瓦尔增益状态无效。');
    }
  }
}
