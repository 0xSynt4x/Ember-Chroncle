import {MINION_SCALING_CONSTANTS} from './minion-action-data.mjs';

export const MINION_ACTION_DOT_SOURCES = [
  {stat:'base_physical_damage_to_deal_per_minute', damageType:'physical', kind:'native-dot'},
  {stat:'base_fire_damage_to_deal_per_minute', damageType:'fire', kind:'native-dot'},
  {stat:'base_cold_damage_to_deal_per_minute', damageType:'cold', kind:'native-dot'},
  {stat:'base_lightning_damage_to_deal_per_minute', damageType:'lightning', kind:'native-dot'},
  {stat:'base_chaos_damage_to_deal_per_minute', damageType:'chaos', kind:'native-dot'},
  {stat:'whirling_blades_base_ground_fire_damage_to_deal_per_minute', damageType:'fire', kind:'native-dot'},
  {stat:'cyclone_places_ground_fire_damage_per_minute', damageType:'fire', kind:'native-dot'},
  {stat:'cyclone_places_ground_desecration_chaos_damage_per_minute', damageType:'chaos', kind:'native-dot'},
];

export function minionActionSourceStatsAtLevel(action, actorLevel) {
  const sourceStats = action.sourceStats || {};
  if (!action.sourceLevelRows) return sourceStats;
  const level = Math.max(1, Math.trunc(actorLevel || 1));
  const rows = action.sourceLevelRows;
  const row = rows.filter(candidate => candidate.levelRequirement <= level).at(-1) || rows[0];
  return {...sourceStats, ...row.statValues};
}

/**
 * Builds a damage-over-time payload from the PoB action's per-minute base stat.
 * `rate` uses the same `triggerBase * 0.22 * unit.damageScale` normalization as
 * direct minion hits. The source stat includes PoB's skill effectiveness and
 * actor-level scaling. Remove the shared actor-level factor when normalizing
 * it to the minion's direct-hit baseline, then preserve the action's base
 * effectiveness. `damageScale` carries the game's actor-level scaling. The
 * caller applies minion support modifiers once before enemy mitigation.
 *
 * Repeated areas use strongest-instance behavior. This matches the game's
 * non-stacking Burning Ground and the current one-instance-per-type DoT model.
 */
export function minionActionDotPayload(unit, action, r, sourceDefinition) {
  if (!unit || !action || !r || !Number.isFinite(r.triggerBase) ||
      !Number.isFinite(unit.damageScale) || unit.damageScale <= 0) return null;

  const sourceStats = minionActionSourceStatsAtLevel(action, unit.actorLevel);
  const definition = sourceDefinition || MINION_ACTION_DOT_SOURCES.find(source =>
    Number.isFinite(sourceStats[source.stat]) && sourceStats[source.stat] > 0,
  );
  if (!definition || !Number.isFinite(sourceStats[definition.stat]) || sourceStats[definition.stat] <= 0) return null;

  const durationMs = sourceStats.base_skill_effect_duration || action.durationMs || 0;
  const duration = durationMs / 1000 * (r.minionActionSupport?.duration ?? 1);
  if (!Number.isFinite(duration) || duration <= 0) return null;

  const normalizedMinionBase = Math.max(0, r.triggerBase * 0.22 * unit.damageScale);
  const actorLevel = Math.max(1, Math.trunc(unit.actorLevel || 1));
  const sourceIncrementalEffectiveness = action.sourceIncrementalEffectiveness ?? action.incrementalEffectiveness ?? 0;
  const sourceLevelScale = (MINION_SCALING_CONSTANTS.SkillDamageBaseEffectiveness +
    MINION_SCALING_CONSTANTS.SkillDamageIncrementalEffectiveness * (actorLevel - 1)) *
    (1 + sourceIncrementalEffectiveness) ** (actorLevel - 1);
  const actorLevelSourceStat = action.sourceStatsActorLevelScaled === false
    ? Math.round(sourceStats[definition.stat] * sourceLevelScale *
      (action.sourceBaseEffectiveness ?? action.baseEffectiveness ?? 1))
    : sourceStats[definition.stat];
  const rate = actorLevelSourceStat / sourceLevelScale / 60 * normalizedMinionBase;
  if (!Number.isFinite(rate) || rate <= 0) return null;

  return {
    kind:definition.kind, damageType:definition.damageType,
    damageParts:{[definition.damageType]:1}, rate, duration,
    repeatPolicy:'strongest', sourceActionId:action.id,
    skipDirectHit:action.skipDirectHit ?? !action.leavesBurningGround,
  };
}

export function minionActionDotPayloads(unit, action, r) {
  return MINION_ACTION_DOT_SOURCES.flatMap(definition => {
    const payload = minionActionDotPayload(unit, action, r, definition);
    return payload ? [payload] : [];
  });
}
